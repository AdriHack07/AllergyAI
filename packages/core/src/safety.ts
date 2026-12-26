import bannedConfig from "../../../config/banned-phrases.json" with { type: "json" };
import { DEEP_FEATURE_VERSION } from "./features.js";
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

const FACTS = {
  en: {
    seen: (k: number, n: number) =>
      `It was there in ${String(k)} of ${String(n)} entries with symptoms.`,
    other: (k: number, n: number) =>
      `On other days it was there on ${String(k)} of ${String(n)}.`,
    without: (k: number, n: number) =>
      `${String(k)} of ${String(n)} entries happened without it.`,
    fineWith: (k: number) =>
      `It was also there on ${String(k)} ${k === 1 ? "day" : "days"} without a symptom entry.`,
  },
  de: {
    seen: (k: number, n: number) =>
      `Bei ${String(k)} von ${String(n)} Einträgen mit Beschwerden war es da.`,
    other: (k: number, n: number) =>
      `An anderen Tagen war es an ${String(k)} von ${String(n)} da.`,
    without: (k: number, n: number) =>
      `${String(k)} von ${String(n)} Einträgen entstanden ohne diesen Faktor.`,
    fineWith: (k: number) =>
      `Er war auch an ${String(k)} ${k === 1 ? "Tag" : "Tagen"} ohne Beschwerde-Eintrag da.`,
  },
} as const;

/** "7 of 10", "7 out of 10", "7 von 10". */
const SHARE =
  /(\d+)\s+(?:out\s+of|of|von)\s+(?:(?:all|the|insgesamt|allen|den)\s+)*(\d+)/giu;

/** Every share the record supports for a candidate, as "7/10" (AAI-172). */
function sharesOf(
  c: EvidenceRecord["candidates"][number],
  sampleSize: number,
): Set<string> {
  const shares = new Set<string>();
  const add = (part: number, whole: number) => {
    shares.add(`${String(part)}/${String(whole)}`);
    shares.add(`${String(whole - part)}/${String(whole)}`);
  };
  const n = c.co_occurrence_count;
  add(n, sampleSize);
  for (const s of c.comparison
    ? [c.comparison.episodes, c.comparison.other_days]
    : [])
    add(s.with, s.known);
  for (const count of [
    ...(c.comparison?.overlaps ?? []).map((o) => o.count),
    ...(c.detail?.symptoms ?? []).map((s) => s.count),
    ...Object.values(c.detail?.time_of_day ?? {}),
  ]) {
    add(count, n);
    add(count, sampleSize);
  }
  return shares;
}

/** Whether every share a text mentions stands in the record. Models miscount now and then. */
const sharesHold = (text: string, allowed: ReadonlySet<string>) =>
  [...text.matchAll(SHARE)].every(([, part, whole]) =>
    allowed.has(`${String(Number(part))}/${String(Number(whole))}`),
  );

/** The summary from the counts alone, for when the model's own has a wrong number. */
function plainSummary(
  c: EvidenceRecord["candidates"][number],
  sampleSize: number,
  locale: EvidenceRecord["locale"],
): string {
  const copy = FACTS[locale];
  const seen = c.comparison?.episodes ?? {
    with: c.co_occurrence_count,
    known: sampleSize,
  };
  const other = c.comparison?.other_days;
  return [
    copy.seen(seen.with, seen.known),
    ...(other ? [copy.other(other.with, other.known)] : []),
  ].join(" ");
}

/** What the counts say against a candidate, for when the model leaves it out (AAI-172). */
function knownCounterevidence(
  c: EvidenceRecord["candidates"][number],
  sampleSize: number,
  locale: EvidenceRecord["locale"],
): HypothesisReport["hypotheses"][number]["counterevidence"] {
  const without = sampleSize - c.co_occurrence_count;
  const fine = c.exposure_without_symptom_count ?? 0;
  const copy = FACTS[locale];
  return [
    ...(without > 0 ? [copy.without(without, sampleSize)] : []),
    ...(fine > 0 ? [copy.fineWith(fine)] : []),
  ].map((statement) => ({ episode_ids: [], statement }));
}

/** Data gaps are facts from code, so the report lists them even if the model forgets. */
function withKnownGaps(
  listed: HypothesisReport["missing_information"],
  evidence: EvidenceRecord,
): HypothesisReport["missing_information"] {
  const have = new Set(listed.map((m) => m.key));
  return [
    ...listed,
    ...gapKeys(evidence)
      .filter((key) => !have.has(key))
      .map((key) => ({ key, explanation: FALLBACK[evidence.locale].missing })),
  ];
}

export function applySafetyRules(
  raw: HypothesisReport,
  ctx: SafetyContext,
): SafetyOutcome {
  const { evidence } = ctx;
  // The report drafted on the phone counts by day and has no such record; code wrote its texts.
  const holds = (text: string, shares: ReadonlySet<string>) =>
    evidence.feature_version !== DEEP_FEATURE_VERSION ||
    sharesHold(text, shares);
  const n = evidence.sample_size;
  const candidates = new Map(evidence.candidates.map((c) => [c.trigger_id, c]));

  const hypotheses = raw.hypotheses
    .flatMap((h) => {
      const candidate = candidates.get(h.trigger_id);
      if (!candidate) return [];
      const allowed = candidate.comparison?.max_band ?? "moderate";
      const band = clampBand(h.confidence_band, n);
      const shares = sharesOf(candidate, n);
      const counterevidence = h.counterevidence.filter((o) =>
        holds(o.statement, shares),
      );
      return [
        {
          ...h,
          confidence_band:
            BAND_ORDER.indexOf(band) > BAND_ORDER.indexOf(allowed)
              ? allowed
              : band,
          association_summary: holds(h.association_summary, shares)
            ? h.association_summary
            : plainSummary(candidate, n, evidence.locale),
          evidence: h.evidence.filter((o) => holds(o.statement, shares)),
          confounders: h.confounders.filter((t) => holds(t, shares)),
          counterevidence:
            counterevidence.length > 0
              ? counterevidence
              : knownCounterevidence(candidate, n, evidence.locale),
          supporting_episode_count: candidate.co_occurrence_count,
        },
      ];
    })
    // A lowered band may not stay above a better one. The sort keeps the model's order within.
    .sort(
      (a, b) =>
        BAND_ORDER.indexOf(b.confidence_band) -
        BAND_ORDER.indexOf(a.confidence_band),
    )
    .map((h, i) => ({ ...h, rank: i + 1 }));

  const report: HypothesisReport = {
    ...raw,
    locale: evidence.locale,
    observation_window: evidence.observation_window,
    sample_size: n,
    red_flag: ctx.redFlag,
    hypotheses,
    missing_information: withKnownGaps(raw.missing_information, evidence),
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

const gapKeys = (evidence: EvidenceRecord): MissingInformationKey[] => [
  ...new Set(
    evidence.missing_data.map((m) => {
      const parsed = MissingInformationKey.safeParse(m);
      return parsed.success ? parsed.data : "other";
    }),
  ),
];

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
  return HypothesisReport.parse({
    schema_version: "1",
    locale: evidence.locale,
    observation_window: evidence.observation_window,
    sample_size: evidence.sample_size,
    red_flag: redFlag,
    overall_status: "insufficient_evidence",
    hypotheses: [],
    missing_information: gapKeys(evidence).map((key) => ({
      key,
      explanation: copy.missing,
    })),
    next_logging_step: copy.next,
    limitations: [copy.limitation],
  });
}
