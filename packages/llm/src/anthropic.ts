import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { err, HypothesisReport, type EvidenceRecord, type Result } from "core";
import { FALLBACK_BETA, ANTHROPIC_CONFIG, type LlmConfig } from "./config.js";
import { parseReportResponse } from "./parse.js";
import { renderDataBlock, SYSTEM_PROMPT } from "./prompt.js";
import type {
  LlmClient,
  LlmError,
  RawLlmResponse,
  ReportResult,
} from "./types.js";

/** JSON Schema sent as the structured-output format (derived from the core zod contract). */
const REPORT_FORMAT = zodOutputFormat(HypothesisReport);

/** Builds the Messages API request body for one report. Exported for tests. */
export function buildRequest(
  evidence: EvidenceRecord,
  config: LlmConfig = ANTHROPIC_CONFIG,
) {
  return {
    model: config.model,
    max_tokens: config.maxTokens,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user" as const, content: renderDataBlock(evidence) }],
    output_config: {
      effort: config.effort,
      format: { type: "json_schema" as const, schema: REPORT_FORMAT.schema },
    },
    ...(config.serverSideFallbacks
      ? { betas: [FALLBACK_BETA], fallbacks: "default" as const }
      : {}),
  };
}

export type CreateMessage = (
  body: ReturnType<typeof buildRequest>,
) => Promise<RawLlmResponse>;

export function mapSdkError(error: unknown): LlmError {
  if (error instanceof Anthropic.APIConnectionTimeoutError)
    return { kind: "timeout" };
  if (error instanceof Anthropic.APIError) {
    return {
      kind: "api_error",
      status: typeof error.status === "number" ? error.status : null,
    };
  }
  throw error; // programmer error, not an expected failure
}

/**
 * Server-side client. The API key is read only from process.env.ANTHROPIC_API_KEY, which exists
 * only in the edge function environment. `createMessage` is injectable for tests.
 */
export function createAnthropicClient(
  options: { config?: LlmConfig; createMessage?: CreateMessage } = {},
): LlmClient {
  const config = options.config ?? ANTHROPIC_CONFIG;
  const createMessage =
    options.createMessage ??
    (() => {
      const sdk = new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY,
        timeout: config.timeoutMs,
        maxRetries: config.maxRetries,
      });
      return (body: ReturnType<typeof buildRequest>) =>
        sdk.beta.messages.create(body);
    })();

  return {
    async generateReport(evidence): Promise<Result<ReportResult, LlmError>> {
      let response: RawLlmResponse;
      try {
        response = await createMessage(buildRequest(evidence, config));
      } catch (error) {
        return err(mapSdkError(error));
      }
      return parseReportResponse(response, config);
    },
  };
}
