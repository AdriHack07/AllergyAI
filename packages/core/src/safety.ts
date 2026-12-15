import bannedConfig from "../../../config/banned-phrases.json" with { type: "json" };
import {
  HypothesisReport,
  MissingInformationKey,
  type ConfidenceBand,
  type EvidenceRecord,
} from "./schemas.js";

/**
 * AAI-026 safety rules engine. Runs on every report after the LLM responds and before
 * anything is stored or shown. Code, not the model, decides sample size, red flags,
 * the confidence ceiling and which triggers may appear (AGENTS.md "Safety and science rules").
 */
export type SafetyOutcome =
  | { kind: "ok"; report: HypothesisReport }
  /** Banned phrase on the first attempt: ask the model once more. */
  | { kind: "retry"; ruleIds: string[] }
  | { kind: "fallback"; report: HypothesisReport; reason: "banned_phrase" };

export interface SafetyContext {
  evidence: EvidenceRecord;
  /** From the deterministic red-flag detector, never from the model. */
  redFlag: { present: boolean; matched_rules: string[] };
  /** 1 = first model answer, 2 = the retry. */
  attempt: 1 | 2;
}

const BAND_ORDER: readonly ConfidenceBand[] = [
  "insufficient",
  "low",
  "moderate",
];

/** n < 3 → insufficient; 3–5 → at most low; ≥ 6 → at most moderate. */
export function maxBandFor(sampleSize: number): ConfidenceBand {
  if (sampleSize < 3) return "insufficient";
  if (sampleSize < 6) return "low";
  return "moderate";
}

export function clampBand(
  band: ConfidenceBand,
  sampleSize: number,
): ConfidenceBand {
  const cap = maxBandFor(sampleSize);
  return BAND_ORDER.indexOf(band) > BAND_ORDER.indexOf(cap) ? cap : band;
}

interface BannedRule {
  id: string;
  scope: string[];
  pattern: string;
}
const LLM_RULES = (bannedConfig.rules as BannedRule[])
  .filter((r) => r.scope.includes("llm"))
  .map((r) => ({ id: r.id, re: new RegExp(r.pattern, "iu") }));

/** Ids of banned-phrase rules (llm scope) matching any text in the report. */
export function bannedPhraseHits(report: HypothesisReport): string[] {
  const texts: string[] = [
    report.next_logging_step,
    ...report.limitations,
    ...report.missing_information.map((m) => m.explanation),
    ...report.hypotheses.flatMap((h) => [
      h.trigger_label,
      h.association_summary,
      ...h.confounders,
      ...h.evidence.map((o) => o.statement),
      ...h.counterevidence.map((o) => o.statement),
    ]),
  ];
  const hits = new Set<string>();
  for (const text of texts)
    for (const rule of LLM_RULES) if (rule.re.test(text)) hits.add(rule.id);
  return [...hits].sort();
}

export function applySafetyRules(
  raw: HypothesisReport,
  ctx: SafetyContext,
): SafetyOutcome {
  const { evidence } = ctx;
  const n = evidence.sample_size;
  const candidates = new Map(evidence.candidates.map((c) => [c.trigger_id, c]));

  const hypotheses = raw.hypotheses
    .filter((h) => candidates.has(h.trigger_id))
    .map((h, i) => ({
      ...h,
      rank: i + 1,
      confidence_band: clampBand(h.confidence_band, n),
      supporting_episode_count:
        candidates.get(h.trigger_id)?.co_occurrence_count ?? 0,
    }));

  const report: HypothesisReport = {
    ...raw,
    locale: evidence.locale,
    observation_window: evidence.observation_window,
    sample_size: n,
    red_flag: ctx.redFlag,
    hypotheses,
    overall_status: hypotheses.some((h) => h.confidence_band !== "insufficient")
      ? "possible_patterns"
      : "insufficient_evidence",
  };

  const hits = bannedPhraseHits(report);
  if (hits.length > 0) {
    return ctx.attempt === 1
      ? { kind: "retry", ruleIds: hits }
      : {
          kind: "fallback",
          report: safeFallbackReport(evidence, ctx.redFlag),
          reason: "banned_phrase",
        };
  }
  return { kind: "ok", report: HypothesisReport.parse(report) };
}

const FALLBACK = {
  en: {
    limitation:
      "We couldn't produce a reliable analysis this time. Your entries are saved; please try again later.",
    next: "Keep logging episodes, including the time, place and anything you were exposed to.",
    missing: "This information was missing or incomplete in your entries.",
  },
  de: {
    limitation:
      "Wir konnten diesmal keine verlässliche Auswertung erstellen. Deine Einträge sind gespeichert; bitte versuche es später erneut.",
    next: "Erfasse weiter Episoden, mit Uhrzeit, Ort und allem, womit du in Kontakt warst.",
    missing:
      "Diese Angaben fehlten in deinen Einträgen oder waren unvollständig.",
  },
} as const;

/** The safe report used when the model's output can't be trusted. Schema-valid, no hypotheses. */
export function safeFallbackReport(
  evidence: EvidenceRecord,
  redFlag: { present: boolean; matched_rules: string[] },
): HypothesisReport {
  const copy = FALLBACK[evidence.locale];
  const keys = [
    ...new Set(
      evidence.missing_data.map((m) => {
        const parsed = MissingInformationKey.safeParse(m);
        return parsed.success ? parsed.data : "other";
      }),
    ),
  ];
  return HypothesisReport.parse({
    schema_version: "1",
    locale: evidence.locale,
    observation_window: evidence.observation_window,
    sample_size: evidence.sample_size,
    red_flag: redFlag,
    overall_status: "insufficient_evidence",
    hypotheses: [],
    missing_information: keys.map((key) => ({
      key,
      explanation: copy.missing,
    })),
    next_logging_step: copy.next,
    limitations: [copy.limitation],
  });
}
