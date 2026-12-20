import { err, HypothesisReport, ok, type Result } from "core";
import type { LlmConfig } from "./config.js";
import type {
  LlmError,
  LlmUsage,
  RawLlmResponse,
  ReportResult,
} from "./types.js";

export function usageOf(response: RawLlmResponse, config: LlmConfig): LlmUsage {
  const inputTokens = response.usage.input_tokens;
  const outputTokens = response.usage.output_tokens;
  const cost =
    (inputTokens * config.pricing.inputPerMTok +
      outputTokens * config.pricing.outputPerMTok) /
    1_000_000;
  return {
    model: response.model,
    inputTokens,
    outputTokens,
    cacheReadInputTokens: response.usage.cache_read_input_tokens ?? 0,
    estimatedCostUsd: Math.round(cost * 1_000_000) / 1_000_000,
  };
}

/**
 * Turns a raw response into a validated report. Shared by the Anthropic client and the mock,
 * so recorded fixtures go through exactly the production path.
 * Checks stop_reason before reading content, then parses JSON, then re-validates with zod.
 */
export function parseReportResponse(
  response: RawLlmResponse,
  config: LlmConfig,
): Result<ReportResult, LlmError> {
  if (response.stop_reason === "refusal") {
    return err({
      kind: "refusal",
      category: response.stop_details?.category ?? null,
    });
  }
  if (response.stop_reason === "max_tokens") return err({ kind: "max_tokens" });

  const text = response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("");

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return err({ kind: "invalid_json" });
  }

  const parsed = HypothesisReport.safeParse(json);
  if (!parsed.success) {
    // Issue paths and codes only: never echo model text into errors or logs.
    const issues = parsed.error.issues.map(
      (i) => `${i.path.join(".")}:${i.code}`,
    );
    return err({ kind: "schema_mismatch", issues });
  }
  return ok({
    report: parsed.data,
    usage: usageOf(response, config),
    answeredBy: response.model,
  });
}
