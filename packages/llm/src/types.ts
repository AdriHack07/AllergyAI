import type { EvidenceRecord, HypothesisReport, Result } from "core";

/** Token usage and estimated cost of one call. Never contains prompt or output text. */
export interface LlmUsage {
  readonly model: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadInputTokens: number;
  readonly estimatedCostUsd: number;
}

export type LlmError =
  | { readonly kind: "invalid_json" }
  | { readonly kind: "schema_mismatch"; readonly issues: readonly string[] }
  | { readonly kind: "refusal"; readonly category: string | null }
  | { readonly kind: "max_tokens" }
  | { readonly kind: "timeout" }
  | { readonly kind: "api_error"; readonly status: number | null }
  | { readonly kind: "no_recording"; readonly featureHash: string };

export interface ReportResult {
  readonly report: HypothesisReport;
  readonly usage: LlmUsage;
  /** Model that actually answered (differs from the requested one after a fallback). */
  readonly answeredBy: string;
}

export interface LlmClient {
  generateReport(
    evidence: EvidenceRecord,
  ): Promise<Result<ReportResult, LlmError>>;
}

/**
 * The subset of an Anthropic Messages API response that the gateway reads.
 * Recorded fixtures in fixtures/llm use the same shape.
 */
export interface RawLlmResponse {
  readonly model: string;
  readonly stop_reason: string | null;
  readonly stop_details?: { readonly category?: string | null } | null;
  readonly content: readonly {
    readonly type: string;
    readonly text?: string;
  }[];
  readonly usage: {
    readonly input_tokens: number;
    readonly output_tokens: number;
    readonly cache_read_input_tokens?: number | null;
  };
}
