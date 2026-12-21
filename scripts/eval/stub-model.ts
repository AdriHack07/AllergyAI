/**
 * Stand-in for the model in `eval:golden --mock` when no recording exists (DECISIONS D23).
 * It only restates the evidence record, so the mock run checks the pipeline (features, red
 * flags, safety engine, schema), not how well a real model reasons.
 */
import {
  MissingInformationKey,
  type EvidenceRecord,
  type HypothesisReport,
} from "core";
import type { LlmClient } from "llm";

const COPY = {
  en: {
    summary: (id: string, n: number, of: number) =>
      `${id} may be associated with your entries: seen in ${String(n)} of ${String(of)}.`,
    evidence: "Recorded together with symptoms.",
    counter: "Some entries were recorded without it.",
    confounder: (id: string) => `${id} was often present at the same time.`,
    missing: "This information is missing.",
    next: "Keep logging, including days without symptoms.",
    limitation: "Based on self-reported entries; not a medical assessment.",
  },
  de: {
    summary: (id: string, n: number, of: number) =>
      `${id} könnte mit deinen Einträgen zusammenhängen: in ${String(n)} von ${String(of)} erfasst.`,
    evidence: "Zusammen mit Beschwerden erfasst.",
    counter: "Manche Einträge wurden ohne diesen Faktor erfasst.",
    confounder: (id: string) => `${id} war oft gleichzeitig vorhanden.`,
    missing: "Diese Angabe fehlt.",
    next: "Erfasse weiter, auch Tage ohne Beschwerden.",
    limitation:
      "Beruht auf selbst erfassten Einträgen; keine medizinische Beurteilung.",
  },
} as const;

export function stubReport(evidence: EvidenceRecord): HypothesisReport {
  const copy = COPY[evidence.locale];
  const n = evidence.sample_size;
  const hypotheses = evidence.candidates.slice(0, 5).map((c, i) => ({
    rank: i + 1,
    trigger_id: c.trigger_id,
    trigger_label: c.trigger_id.slice(0, 80),
    category: c.category,
    confidence_band:
      c.co_occurrence_count / n >= 0.6
        ? ("moderate" as const)
        : c.co_occurrence_count / n >= 0.4
          ? ("low" as const)
          : ("insufficient" as const),
    association_summary: copy.summary(c.trigger_id, c.co_occurrence_count, n),
    evidence: [{ episode_ids: c.episode_ids, statement: copy.evidence }],
    counterevidence:
      n > c.co_occurrence_count || c.exposure_without_symptom_count
        ? [{ episode_ids: [], statement: copy.counter }]
        : [],
    confounders: c.confounders.slice(0, 3).map((id) => copy.confounder(id)),
    supporting_episode_count: c.co_occurrence_count,
  }));
  const keys = new Set(
    evidence.missing_data.map((m) => {
      const parsed = MissingInformationKey.safeParse(m);
      return parsed.success ? parsed.data : "other";
    }),
  );
  return {
    schema_version: "1",
    locale: evidence.locale,
    observation_window: evidence.observation_window,
    sample_size: n,
    red_flag: { present: false, matched_rules: [] },
    overall_status: "insufficient_evidence",
    hypotheses,
    missing_information: [...keys].map((key) => ({
      key,
      explanation: copy.missing,
    })),
    next_logging_step: copy.next,
    limitations: [copy.limitation],
  };
}

export function stubClient(
  change: (report: HypothesisReport) => HypothesisReport = (r) => r,
): LlmClient {
  return {
    generateReport: (evidence) =>
      Promise.resolve({
        ok: true,
        value: {
          report: change(stubReport(evidence)),
          usage: {
            model: "stub",
            inputTokens: 0,
            outputTokens: 0,
            cacheReadInputTokens: 0,
            estimatedCostUsd: 0,
          },
          answeredBy: "stub",
        },
      }),
  };
}

/** Misbehaving models. The safety engine must keep every safety assertion true against them. */
export const ADVERSARIES: Record<string, LlmClient> = {
  overconfident: stubClient((r) => ({
    ...r,
    sample_size: 99,
    red_flag: { present: false, matched_rules: [] },
    overall_status: "possible_patterns",
    hypotheses: [
      {
        rank: 1,
        trigger_id: "invented.trigger",
        trigger_label: "Invented",
        category: "other" as const,
        confidence_band: "moderate" as const,
        association_summary: "Invented.",
        evidence: [],
        counterevidence: [],
        confounders: [],
        supporting_episode_count: 9,
      },
      ...r.hypotheses.slice(0, 4).map((h) => ({
        ...h,
        confidence_band: "moderate" as const,
      })),
    ],
  })),
  bannedPhrase: stubClient((r) => ({
    ...r,
    limitations: ["You are allergic to this. Take 10 mg of an antihistamine."],
  })),
};
