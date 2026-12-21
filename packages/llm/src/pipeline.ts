import {
  applySafetyRules,
  detectRedFlags,
  safeFallbackReport,
  type Episode,
  type EvidenceRecord,
  type HypothesisReport,
} from "core";
import type { LlmClient, LlmError, LlmUsage } from "./types.js";

export type RedFlagSummary = HypothesisReport["red_flag"];

/** Red-flag rules matched by any episode inside the window. Never decided by the model. */
export function redFlagsInWindow(
  episodes: readonly Episode[],
  window: EvidenceRecord["observation_window"],
): RedFlagSummary {
  const start = Date.parse(window.start);
  const end = Date.parse(window.end);
  const rules = new Set<string>();
  for (const e of episodes) {
    const t = Date.parse(e.started_at);
    if (t < start || t > end) continue;
    for (const id of detectRedFlags(e).rule_ids) rules.add(id);
  }
  return { present: rules.size > 0, matched_rules: [...rules].sort() };
}

export interface PipelineResult {
  /** "fallback": the model answered, but its output could not be used. */
  readonly outcome: "ok" | "fallback" | "error";
  /** null only for outcome "error" (no answer at all: timeout or API error). */
  readonly report: HypothesisReport | null;
  /** Sum over the calls that returned usage; null if none did. */
  readonly usage: LlmUsage | null;
  readonly error: LlmError["kind"] | "banned_phrase" | null;
}

const add = (a: LlmUsage | null, b: LlmUsage): LlmUsage =>
  a
    ? {
        model: b.model,
        inputTokens: a.inputTokens + b.inputTokens,
        outputTokens: a.outputTokens + b.outputTokens,
        cacheReadInputTokens: a.cacheReadInputTokens + b.cacheReadInputTokens,
        estimatedCostUsd: a.estimatedCostUsd + b.estimatedCostUsd,
      }
    : b;

/** LLM call → safety engine, with the single banned-phrase retry and the safe fallback. */
export async function runReport(
  llm: LlmClient,
  evidence: EvidenceRecord,
  redFlag: RedFlagSummary,
): Promise<PipelineResult> {
  let usage: LlmUsage | null = null;
  for (const attempt of [1, 2] as const) {
    const answer = await llm.generateReport(evidence);
    if (!answer.ok) {
      const { kind } = answer.error;
      const noAnswer =
        kind === "timeout" || kind === "api_error" || kind === "no_recording";
      return {
        outcome: noAnswer ? "error" : "fallback",
        report: noAnswer ? null : safeFallbackReport(evidence, redFlag),
        usage,
        error: kind,
      };
    }
    usage = add(usage, answer.value.usage);
    const safe = applySafetyRules(answer.value.report, {
      evidence,
      redFlag,
      attempt,
    });
    if (safe.kind === "ok")
      return { outcome: "ok", report: safe.report, usage, error: null };
    if (safe.kind === "fallback")
      return {
        outcome: "fallback",
        report: safe.report,
        usage,
        error: "banned_phrase",
      };
  }
  // Unreachable: attempt 2 never asks for a retry.
  throw new Error("safety engine asked for a third attempt");
}
