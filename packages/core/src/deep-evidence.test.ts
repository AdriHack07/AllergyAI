import { describe, expect, it } from "vitest";
import { DEEP_CASES } from "../../../scripts/eval/deep-cases.js";
import { buildEvidence } from "./deep-evidence.js";
import { extractFeatures } from "./features.js";
import { applySafetyRules } from "./safety.js";
import { EvidenceRecord, type HypothesisReport } from "./schemas.js";

function evidenceOf(id: string) {
  const c = DEEP_CASES.find((x) => x.id === id);
  if (!c) throw new Error(id);
  return buildEvidence({
    episodes: c.episodes,
    checkIns: c.check_ins ?? [],
    known: c.known ?? [],
    locale: c.locale,
    asOf: c.as_of,
  });
}
const find = (id: string, trigger: string) =>
  evidenceOf(id).candidates.find((c) => c.trigger_id === trigger);

describe("evidence for the AI report (AAI-172)", () => {
  it("says how symptom days compare with other days", () => {
    expect(find("D01", "pollen.birch")).toMatchObject({
      co_occurrence_count: 9,
      exposure_without_symptom_count: 0,
      comparison: {
        episodes: { with: 9, known: 10 },
        other_days: { with: 0, known: 10 },
        max_band: "moderate",
        held_back: null,
      },
      detail: {
        episodes_without_it: 1,
        average_severity_with: 2,
        time_of_day: { evening: 9, morning: 0 },
      },
    });
    expect(find("D01", "household.dusting")?.comparison?.max_band).toBe(
      "insufficient",
    );
  });

  it("leaves days with a cold out and says so", () => {
    const evidence = evidenceOf("D04");
    expect(evidence.sample_size).toBe(7);
    expect(evidence.days?.cold_days_left_out).toBe(3);
  });

  it("marks what the person already knows", () => {
    expect(find("D03", "animal.cat")?.known_allergy).toBe(true);
    expect(find("D03", "pollen.birch")).not.toHaveProperty("known_allergy");
  });

  it("without days to compare with, keeps the counts of AAI-025", () => {
    const episodes = DEEP_CASES[0]!.episodes;
    const input = {
      episodes,
      locale: "en" as const,
      asOf: "2026-04-30T20:00:00Z",
    };
    const deep = buildEvidence(input);
    expect(deep.candidates).toMatchObject(extractFeatures(input).candidates);
    expect(deep.candidates.some((c) => c.comparison)).toBe(false);
    expect(EvidenceRecord.safeParse(deep).success).toBe(true);
  });

  it("does not depend on the order of the entries", () => {
    const c = DEEP_CASES[0]!;
    const input = { locale: c.locale, asOf: c.as_of };
    const of = (flip: boolean) => {
      const episodes = [...c.episodes];
      const checkIns = [...c.check_ins!];
      if (flip) {
        episodes.reverse();
        checkIns.reverse();
      }
      return buildEvidence({ ...input, episodes, checkIns }).feature_hash;
    };
    expect(of(true)).toBe(of(false));
  });
});

describe("the report can't go beyond the comparison (AAI-172)", () => {
  const hypothesis = (
    trigger_id: string,
    category: "pollen" | "household",
  ): HypothesisReport["hypotheses"][number] => ({
    rank: 1,
    trigger_id,
    trigger_label: "x",
    category,
    confidence_band: "moderate",
    association_summary: "May be associated with your entries.",
    evidence: [],
    counterevidence: [],
    confounders: [],
    supporting_episode_count: 1,
  });

  it("lowers and re-ranks a band, and fills in what the model left out", () => {
    const evidence = evidenceOf("D01");
    const outcome = applySafetyRules(
      {
        schema_version: "1",
        locale: "en",
        observation_window: evidence.observation_window,
        sample_size: 10,
        red_flag: { present: false, matched_rules: [] },
        overall_status: "possible_patterns",
        hypotheses: [
          hypothesis("household.dusting", "household"),
          hypothesis("pollen.birch", "pollen"),
        ],
        missing_information: [],
        next_logging_step: "Keep logging.",
        limitations: ["Self-reported."],
      },
      {
        evidence: { ...evidence, missing_data: ["pollen_context"] },
        redFlag: { present: false, matched_rules: [] },
        attempt: 1,
      },
    );
    if (outcome.kind !== "ok") throw new Error(outcome.kind);
    const [first, second] = outcome.report.hypotheses;
    expect(first).toMatchObject({
      rank: 1,
      trigger_id: "pollen.birch",
      confidence_band: "moderate",
      counterevidence: [{ statement: "1 of 10 entries happened without it." }],
    });
    expect(second).toMatchObject({
      trigger_id: "household.dusting",
      confidence_band: "insufficient",
      counterevidence: [
        { statement: "5 of 10 entries happened without it." },
        {
          statement: "It was also there on 5 days without a symptom entry.",
        },
      ],
    });
    expect(outcome.report.missing_information.map((m) => m.key)).toEqual([
      "pollen_context",
    ]);
  });

  it("replaces or removes texts with shares that are not in the record", () => {
    const evidence = evidenceOf("D04");
    const outcome = applySafetyRules(
      {
        schema_version: "1",
        locale: "en",
        observation_window: evidence.observation_window,
        sample_size: 7,
        red_flag: { present: false, matched_rules: [] },
        overall_status: "possible_patterns",
        hypotheses: [
          {
            ...hypothesis("household.dusting", "household"),
            association_summary:
              "Noted on 7 of 7 symptom days and 7 of 17 others.",
            evidence: [
              { episode_ids: [], statement: "Noted in all 7 entries." },
              { episode_ids: [], statement: "Noted in 7 of 7 entries." },
              { episode_ids: [], statement: "Worse on 5 out of 6 days." },
            ],
            counterevidence: [
              {
                episode_ids: [],
                statement: "Also there on 7 of 10 other days.",
              },
            ],
          },
        ],
        missing_information: [],
        next_logging_step: "Keep logging.",
        limitations: ["Self-reported."],
      },
      {
        evidence,
        redFlag: { present: false, matched_rules: [] },
        attempt: 1,
      },
    );
    if (outcome.kind !== "ok") throw new Error(outcome.kind);
    const [dusting] = outcome.report.hypotheses;
    expect(dusting?.association_summary).toBe(
      "It was there in 7 of 7 entries with symptoms. On other days it was there on 7 of 10.",
    );
    expect(dusting?.evidence.map((e) => e.statement)).toEqual([
      "Noted in all 7 entries.",
      "Noted in 7 of 7 entries.",
    ]);
    expect(dusting?.counterevidence).toHaveLength(1);
  });
});
