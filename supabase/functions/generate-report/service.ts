/**
 * AAI-027 inference endpoint logic. Plain TypeScript with no Deno or React Native APIs, so a
 * thin edge-function wrapper and the Node tests run the same code.
 * Order: AI consent → episodes → daily limit and spend guard → evidence → LLM → safety
 * engine → store report and audit row. Logs and audit rows never carry user or report text.
 */
import {
  extractFeatures,
  err,
  ok,
  type CheckIn,
  type Episode,
  type HypothesisReport,
  type Result,
} from "core";
import {
  LLM_CONFIG,
  PROMPT_VERSION,
  redFlagsInWindow,
  runReport,
  type LlmClient,
} from "llm";

/** Cost booked for a call whose real usage is unknown, so the spend guard never undercounts. */
export const RESERVED_COST_USD = 0.1;

export type ReportError =
  | "consent_required"
  | "no_episodes"
  | "rate_limited"
  | "budget_exhausted"
  | "model_unavailable"
  | "storage_unavailable";

export interface AuditEntry {
  readonly model: string;
  readonly prompt_version: string;
  readonly schema_version: string;
  readonly feature_hash: string;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly est_cost_usd: number;
  readonly latency_ms: number;
  readonly outcome: "ok" | "fallback" | "error";
}

/** Storage as seen by one signed-in user. Every method may fail only as "unavailable". */
export interface ReportRepo {
  hasConsent(): Promise<Result<boolean, "storage_unavailable">>;
  loadDiary(): Promise<
    Result<{ episodes: Episode[]; checkIns: CheckIn[] }, "storage_unavailable">
  >;
  /** Atomically checks both caps and books one call. */
  reserve(limits: {
    perDay: number;
    monthlyUsd: number;
    reservedUsd: number;
  }): Promise<
    Result<string, "rate_limited" | "budget_exhausted" | "storage_unavailable">
  >;
  /** Writes the audit row and, when there is one, the report. Returns the report id. */
  finish(
    auditId: string,
    audit: AuditEntry,
    report: HypothesisReport | null,
  ): Promise<Result<string | null, "storage_unavailable">>;
}

export interface GenerateDeps {
  readonly repo: ReportRepo;
  readonly llm: LlmClient;
  readonly now?: () => Date;
  /** Receives ids, codes and counts only. */
  readonly log?: (event: Record<string, string | number>) => void;
}

export async function generateReport(
  deps: GenerateDeps,
  locale: "en" | "de",
): Promise<Result<{ id: string; report: HypothesisReport }, ReportError>> {
  const now = deps.now ?? (() => new Date());
  const { repo } = deps;

  const consent = await repo.hasConsent();
  if (!consent.ok) return err(consent.error);
  if (!consent.value) return err("consent_required");

  const diary = await repo.loadDiary();
  if (!diary.ok) return err(diary.error);
  const started = now();
  const evidence = extractFeatures({
    episodes: diary.value.episodes,
    checkIns: diary.value.checkIns,
    locale,
    asOf: started.toISOString(),
  });
  // Nothing to analyse: don't spend a call on it.
  if (evidence.sample_size === 0) return err("no_episodes");

  const reserved = await repo.reserve({
    perDay: LLM_CONFIG.limits.reportsPerUserPerDay,
    monthlyUsd: LLM_CONFIG.limits.monthlySoftStopUsd,
    reservedUsd: RESERVED_COST_USD,
  });
  if (!reserved.ok) return err(reserved.error);

  const result = await runReport(
    deps.llm,
    evidence,
    redFlagsInWindow(diary.value.episodes, evidence.observation_window),
  );
  const audit: AuditEntry = {
    model: result.usage?.model ?? LLM_CONFIG.model,
    prompt_version: PROMPT_VERSION,
    schema_version: "1",
    feature_hash: evidence.feature_hash,
    input_tokens: result.usage?.inputTokens ?? 0,
    output_tokens: result.usage?.outputTokens ?? 0,
    // A failed call after a billed one, or unknown usage, books the reservation.
    est_cost_usd:
      result.usage && result.error === null
        ? result.usage.estimatedCostUsd
        : Math.max(RESERVED_COST_USD, result.usage?.estimatedCostUsd ?? 0),
    latency_ms: Math.max(0, now().getTime() - started.getTime()),
    outcome: result.outcome,
  };
  const stored = await repo.finish(reserved.value, audit, result.report);
  deps.log?.({
    audit_id: reserved.value,
    outcome: result.outcome,
    error: result.error ?? "none",
    latency_ms: audit.latency_ms,
  });
  if (!stored.ok) return err(stored.error);
  if (!result.report || stored.value === null) return err("model_unavailable");
  return ok({ id: stored.value, report: result.report });
}
