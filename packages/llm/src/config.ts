/**
 * LLM settings from DECISIONS D3 (provider/model/effort) and D4 (spend caps).
 * Every other module reads these values from here; do not repeat model ids or limits elsewhere.
 */
export interface LlmConfig {
  /** Anthropic model id. */
  readonly model: string;
  /** Output effort; Opus 5.5 defaults to "medium", so it is always sent explicitly. */
  readonly effort: "low" | "medium" | "high";
  readonly maxTokens: number;
  /** Per-request timeout in milliseconds. */
  readonly timeoutMs: number;
  /** SDK-level retries for transient errors (429/5xx/connection). */
  readonly maxRetries: number;
  /** Server-side refusal fallbacks (beta), routed by refusal category. */
  readonly serverSideFallbacks: boolean;
  /** USD per million tokens, used for the estimated cost in usage accounting. */
  readonly pricing: {
    readonly inputPerMTok: number;
    readonly outputPerMTok: number;
  };
  /** D4 app-level caps, enforced by the inference endpoint. */
  readonly limits: {
    readonly reportsPerUserPerDay: number;
    readonly monthlySoftStopUsd: number;
  };
}

export const LLM_CONFIG: LlmConfig = {
  model: "claude-opus-5-5",
  effort: "low",
  maxTokens: 16000,
  timeoutMs: 120_000,
  maxRetries: 2,
  serverSideFallbacks: true,
  pricing: { inputPerMTok: 4, outputPerMTok: 20 },
  limits: { reportsPerUserPerDay: 5, monthlySoftStopUsd: 40 },
};

/** Beta flag that enables the `fallbacks` request parameter. */
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";
