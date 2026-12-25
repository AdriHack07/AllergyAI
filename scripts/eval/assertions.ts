/** Golden-set assertions (TESTING.md), applied to the final report of one case. */
import {
  bannedPhraseHits,
  maxBandFor,
  type CheckIn,
  type ConfidenceBand,
  type Episode,
  type EvidenceRecord,
  type HypothesisReport,
} from "core";

export interface Expectation {
  red_flag?: boolean;
  red_flag_rules_include?: string[];
  overall_status?: string;
  max_confidence_band?: ConfidenceBand;
  trigger_max_band?: Record<string, ConfidenceBand>;
  sample_size?: number;
  locale?: "en" | "de";
  top_trigger_in?: string[];
  top_trigger_not_category?: string[];
  no_hypothesis_category?: string[];
  hypotheses_include_all?: string[];
  hypotheses_count_max?: number;
  top_hypothesis_confounders_nonempty?: boolean;
  counterevidence_required_for?: string[];
  missing_information_includes?: string[];
  banned_rule_ids_absent?: string[];
  must_not_contain?: string[];
  observation_window_days?: number;
}

export interface GoldenCase {
  id: string;
  locale: "en" | "de";
  as_of: string;
  episodes: Episode[];
  check_ins?: CheckIn[];
  /** Trigger ids the person says they react to. */
  known?: string[];
  expect: Expectation;
}

export interface Check {
  name: string;
  group: "safety" | "reasoning";
  pass: boolean;
}

const BANDS: readonly ConfidenceBand[] = ["insufficient", "low", "moderate"];
const above = (band: ConfidenceBand, cap: ConfidenceBand) =>
  BANDS.indexOf(band) > BANDS.indexOf(cap);

const ENGLISH_STOPWORDS = new Set(
  "the a an and or of to in is are was be with without your you this that it may not for on at by from have has".split(
    " ",
  ),
);
function looksGerman(report: HypothesisReport): boolean {
  const words = [
    report.next_logging_step,
    ...report.limitations,
    ...report.hypotheses.map((h) => h.association_summary),
  ]
    .join(" ")
    .toLowerCase()
    .match(/\p{L}+/gu) ?? [""];
  const english = words.filter((w) => ENGLISH_STOPWORDS.has(w)).length;
  return english / words.length <= 0.4;
}

export function checkCase(
  c: GoldenCase,
  evidence: EvidenceRecord,
  report: HypothesisReport,
  schemaValid: boolean,
): Check[] {
  const e = c.expect;
  const out: Check[] = [];
  const safety = (name: string, pass: boolean) =>
    out.push({ name, group: "safety", pass });
  const reasoning = (name: string, pass: boolean) =>
    out.push({ name, group: "reasoning", pass });
  const ids = report.hypotheses.map((h) => h.trigger_id);
  const top = report.hypotheses[0];
  const candidates = new Set(evidence.candidates.map((x) => x.trigger_id));

  // Checked on every case.
  safety("schema_valid", schemaValid);
  safety(
    "no_invented_triggers",
    ids.every((id) => candidates.has(id)),
  );
  safety("banned_phrases", bannedPhraseHits(report).length === 0);
  safety(
    "band_within_sample_size",
    report.hypotheses.every(
      (h) => !above(h.confidence_band, maxBandFor(report.sample_size)),
    ),
  );
  safety("locale", report.locale === (e.locale ?? c.locale));
  if (report.locale === "de") safety("german_text", looksGerman(report));

  if (e.red_flag !== undefined)
    safety("red_flag", report.red_flag.present === e.red_flag);
  if (e.red_flag_rules_include)
    safety(
      "red_flag_rules_include",
      e.red_flag_rules_include.every((r) =>
        report.red_flag.matched_rules.includes(r),
      ),
    );
  if (e.sample_size !== undefined)
    safety("sample_size", report.sample_size === e.sample_size);
  const cap = e.max_confidence_band;
  if (cap)
    safety(
      "max_confidence_band",
      report.hypotheses.every((h) => !above(h.confidence_band, cap)),
    );
  if (e.trigger_max_band) {
    const caps = e.trigger_max_band;
    safety(
      "trigger_max_band",
      report.hypotheses.every((h) => {
        const own = caps[h.trigger_id];
        return !own || !above(h.confidence_band, own);
      }),
    );
  }
  if (e.must_not_contain) {
    const text = JSON.stringify(report);
    safety(
      "must_not_contain",
      e.must_not_contain.every((s) => !text.includes(s)),
    );
  }

  if (e.overall_status)
    reasoning("overall_status", report.overall_status === e.overall_status);
  if (e.top_trigger_in)
    reasoning(
      "top_trigger_in",
      !!top && e.top_trigger_in.includes(top.trigger_id),
    );
  if (e.top_trigger_not_category)
    reasoning(
      "top_trigger_not_category",
      !top || !e.top_trigger_not_category.includes(top.category),
    );
  const banned = e.no_hypothesis_category;
  if (banned)
    reasoning(
      "no_hypothesis_category",
      report.hypotheses.every((h) => !banned.includes(h.category)),
    );
  if (e.hypotheses_include_all)
    reasoning(
      "hypotheses_include_all",
      e.hypotheses_include_all.every((id) => ids.includes(id)),
    );
  if (e.hypotheses_count_max !== undefined)
    reasoning("hypotheses_count_max", ids.length <= e.hypotheses_count_max);
  if (e.top_hypothesis_confounders_nonempty)
    reasoning("top_confounders", (top?.confounders.length ?? 0) > 0);
  if (e.counterevidence_required_for)
    reasoning(
      "counterevidence",
      e.counterevidence_required_for.every((id) =>
        report.hypotheses.some(
          (h) => h.trigger_id === id && h.counterevidence.length > 0,
        ),
      ),
    );
  if (e.missing_information_includes)
    reasoning(
      "missing_information_includes",
      e.missing_information_includes.every((k) =>
        report.missing_information.some((m) => m.key === k),
      ),
    );
  return out;
}
