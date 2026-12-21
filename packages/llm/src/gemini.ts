/**
 * Google Gemini client (DECISIONS D25), plain REST `generateContent` with a JSON Schema.
 * Server-side only: the key is read from process.env.GEMINI_API_KEY. The answer is turned
 * into RawLlmResponse, so it goes through the same parser and zod check as every provider.
 */
import { err, HypothesisReport, type EvidenceRecord, type Result } from "core";
import { z } from "zod";
import { GEMINI_CONFIG, type LlmConfig } from "./config.js";
import { parseReportResponse } from "./parse.js";
import { renderDataBlock, SYSTEM_PROMPT } from "./prompt.js";
import type {
  LlmClient,
  LlmError,
  RawLlmResponse,
  ReportResult,
} from "./types.js";

export const GEMINI_URL =
  "https://generativelanguage.googleapis.com/v1beta/models";

/** JSON Schema keywords Gemini supports; zod re-checks everything it ignores. */
const SUPPORTED = new Set([
  "type",
  "format",
  "enum",
  "items",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "anyOf",
  "properties",
  "additionalProperties",
  "required",
]);

export function toGeminiSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toGeminiSchema);
  if (typeof node !== "object" || node === null) return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "const") out.enum = [value];
    else if (key === "properties")
      // Property names are data, not keywords: keep them all.
      out[key] = Object.fromEntries(
        Object.entries(value as object).map(([k, v]) => [k, toGeminiSchema(v)]),
      );
    else if (SUPPORTED.has(key)) out[key] = toGeminiSchema(value);
  }
  return out;
}

const RESPONSE_SCHEMA = toGeminiSchema(z.toJSONSchema(HypothesisReport));

export function buildGeminiRequest(
  evidence: EvidenceRecord,
  config: LlmConfig = GEMINI_CONFIG,
) {
  return {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ text: renderDataBlock(evidence) }] }],
    generationConfig: {
      maxOutputTokens: config.maxTokens,
      thinkingConfig: { thinkingLevel: config.effort.toUpperCase() },
      responseFormat: {
        text: { mimeType: "APPLICATION_JSON", schema: RESPONSE_SCHEMA },
      },
    },
  };
}

const GeminiResponse = z.object({
  modelVersion: z.string().optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  candidates: z
    .array(
      z.object({
        finishReason: z.string().optional(),
        content: z
          .object({
            parts: z
              .array(
                z.object({
                  text: z.string().optional(),
                  thought: z.boolean().optional(),
                }),
              )
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
  usageMetadata: z
    .object({
      promptTokenCount: z.number().optional(),
      candidatesTokenCount: z.number().optional(),
      thoughtsTokenCount: z.number().optional(),
      cachedContentTokenCount: z.number().optional(),
    })
    .optional(),
});

export function fromGemini(
  raw: z.infer<typeof GeminiResponse>,
  config: LlmConfig,
): RawLlmResponse {
  const candidate = raw.candidates?.[0];
  const reason = candidate?.finishReason;
  const blocked =
    raw.promptFeedback?.blockReason ??
    (reason === "STOP" || reason === "MAX_TOKENS" ? undefined : reason);
  const usage = raw.usageMetadata;
  return {
    model: raw.modelVersion ?? config.model,
    stop_reason:
      blocked !== undefined || !candidate
        ? "refusal"
        : reason === "MAX_TOKENS"
          ? "max_tokens"
          : "end_turn",
    stop_details: { category: blocked ?? null },
    content: (candidate?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => ({ type: "text", text: p.text ?? "" })),
    usage: {
      input_tokens: usage?.promptTokenCount ?? 0,
      // Thinking tokens are billed as output.
      output_tokens:
        (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
      cache_read_input_tokens: usage?.cachedContentTokenCount ?? 0,
    },
  };
}

export function createGeminiClient(
  options: {
    config?: LlmConfig;
    fetch?: typeof fetch;
    sleep?: (ms: number) => Promise<void>;
  } = {},
): LlmClient {
  const config = options.config ?? GEMINI_CONFIG;
  const send = options.fetch ?? fetch;
  const sleep =
    options.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));

  const call = async (
    evidence: EvidenceRecord,
  ): Promise<Result<RawLlmResponse, LlmError>> => {
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      let body: unknown;
      try {
        response = await send(`${GEMINI_URL}/${config.model}:generateContent`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            // A header, not ?key=, so the key never ends up in a URL log.
            "x-goog-api-key": process.env.GEMINI_API_KEY ?? "",
          },
          body: JSON.stringify(buildGeminiRequest(evidence, config)),
          signal: AbortSignal.timeout(config.timeoutMs),
        });
        body = response.ok ? await response.json() : null;
      } catch (error) {
        const timedOut =
          error instanceof Error && error.name === "TimeoutError";
        return err(
          timedOut ? { kind: "timeout" } : { kind: "api_error", status: null },
        );
      }
      if (!response.ok) {
        const transient = response.status === 429 || response.status >= 500;
        if (transient && attempt < config.maxRetries) {
          await sleep(2000 * 2 ** attempt);
          continue;
        }
        return err({ kind: "api_error", status: response.status });
      }
      const parsed = GeminiResponse.safeParse(body);
      return parsed.success
        ? { ok: true, value: fromGemini(parsed.data, config) }
        : err({ kind: "api_error", status: response.status });
    }
  };

  return {
    async generateReport(evidence): Promise<Result<ReportResult, LlmError>> {
      const raw = await call(evidence);
      return raw.ok ? parseReportResponse(raw.value, config) : raw;
    },
  };
}
