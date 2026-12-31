/** Which model the deployed function asks: the real one, a local stand-in, or none. */
import { safeFallbackReport } from "core";
import { createLiveClient, type LlmClient } from "llm";
import { mockProviderAllowed } from "../context-snapshot/provider";

/**
 * Stand-in for local stacks and CI: no network, no key, no claims. It answers every diary
 * with the safe "no reliable analysis" report (recordings only match known fixtures).
 */
export const standInLlm: LlmClient = {
  generateReport: (evidence) =>
    Promise.resolve({
      ok: true,
      value: {
        report: safeFallbackReport(evidence, {
          present: false,
          matched_rules: [],
        }),
        usage: {
          model: "stand-in",
          inputTokens: 0,
          outputTokens: 0,
          cacheReadInputTokens: 0,
          estimatedCostUsd: 0,
        },
        answeredBy: "stand-in",
      },
    }),
};

/** Null without a key: the endpoint then answers "unavailable" and books nothing. */
export function chooseLlm(settings: {
  flag: string | null;
  supabaseUrl: string;
  apiKey: string | null;
}): LlmClient | null {
  if (mockProviderAllowed(settings.flag, settings.supabaseUrl))
    return standInLlm;
  return settings.apiKey ? createLiveClient() : null;
}
