/**
 * LLM settings from DECISIONS D25 (provider/model/effort) and D4 (spend caps).
 * Every other module reads these values from here; do not repeat model ids or limits elsewhere.
 */
export interface LlmConfig {
  readonly provider: "gemini" | "anthropic";
  /** Provider model id. */
  readonly model: string;
  /** Reasoning effort (Gemini: thinkingLevel). Always sent explicitly. */
  readonly effort: "low" | "medium" | "high";
  readonly maxTokens: number;
  /** Per-request timeout in milliseconds. */
  readonly timeoutMs: number;
  /** SDK-level retries for transient errors (429/5xx/connection). */
  readonly maxRetries: number;
  /** Anthropic only: server-side refusal fallbacks (beta), routed by refusal category. */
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

/** Kept so the provider can be switched back (DECISIONS D25). */
export const ANTHROPIC_CONFIG: LlmConfig = {
  provider: "anthropic",
  model: "claude-opus-5-5",
  effort: "low",
  maxTokens: 16000,
  timeoutMs: 120_000,
  maxRetries: 2,
  serverSideFallbacks: true,
  pricing: { inputPerMTok: 4, outputPerMTok: 20 },
  limits: { reportsPerUserPerDay: 5, monthlySoftStopUsd: 40 },
};

export const GEMINI_CONFIG: LlmConfig = {
  ...ANTHROPIC_CONFIG,
  provider: "gemini",
  model: "gemini-3.5-flash-lite",
  serverSideFallbacks: false,
  // The nightly eval lost about 1 answer in 25 to HTTP 503 with two retries.
  maxRetries: 3,
  // Deliberately high estimate (3.8 Flash list price), so the spend guard never undercounts.
  pricing: { inputPerMTok: 1.5, outputPerMTok: 7.5 },
};

/** The provider in use. */
export const LLM_CONFIG: LlmConfig = GEMINI_CONFIG;

/** Beta flag that enables the `fallbacks` request parameter. */
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";
