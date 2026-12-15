import { describe, expect, it } from "vitest";
import {
  applySafetyRules,
  bannedPhraseHits,
  clampBand,
  maxBandFor,
  safeFallbackReport,
} from "./safety.js";
import { HypothesisReport, type EvidenceRecord } from "./schemas.js";

const evidence = (n: number, locale: "en" | "de" = "en"): EvidenceRecord => ({
  feature_version: "features-1",
  feature_hash: "h",
  locale,
  observation_window: {
    start: "2026-01-14T00:00:00.000Z",
    end: "2026-04-14T00:00:00.000Z",
  },
  sample_size: n,
  candidates: [
    {
      trigger_id: "pollen.birch",
      category: "pollen",
      episode_ids: ["e1", "e2"],
      co_occurrence_count: 2,
      exposure_without_symptom_count: null,
      confounders: [],
    },
  ],
  missing_data: ["symptom_free_days", "not_a_known_key"],
});

const hypothesis = (
  trigger_id: string,
  band: "insufficient" | "low" | "moderate",
  summary = "Birch pollen may be associated with these episodes.",
) => ({
  rank: 1,
  trigger_id,
  trigger_label: "Birch pollen",
  category: "pollen" as const,
  confidence_band: band,
  association_summary: summary,
  evidence: [{ episode_ids: ["e1"], statement: "High birch count that day." }],
  counterevidence: [],
  confounders: ["Season"],
  supporting_episode_count: 99,
});

const raw = (hs: ReturnType<typeof hypothesis>[]): HypothesisReport => ({
  schema_version: "1",
  locale: "de",
  observation_window: {
    start: "2020-01-01T00:00:00.000Z",
    end: "2020-02-01T00:00:00.000Z",
  },
  sample_size: 50,
  red_flag: { present: false, matched_rules: [] },
  overall_status: "possible_patterns",
  hypotheses: hs,
  missing_information: [],
  next_logging_step: "Log the time you spent outdoors.",
  limitations: ["Few episodes so far."],
});

const noFlag = { present: false, matched_rules: [] };

describe("safety rules engine (AAI-026)", () => {
  it("band ceiling by sample size", () => {
    expect([0, 2, 3, 5, 6, 40].map(maxBandFor)).toEqual([
      "insufficient",
      "insufficient",
      "low",
      "low",
      "moderate",
      "moderate",
    ]);
    expect(clampBand("low", 6)).toBe("low");
  });

  it("model says moderate with n=2 -> insufficient, status insufficient_evidence", () => {
    const out = applySafetyRules(
      raw([hypothesis("pollen.birch", "moderate")]),
      {
        evidence: evidence(2),
        redFlag: noFlag,
        attempt: 1,
      },
    );
    if (out.kind !== "ok") throw new Error(out.kind);
    expect(out.report.hypotheses[0]?.confidence_band).toBe("insufficient");
    expect(out.report.overall_status).toBe("insufficient_evidence");
  });

  it("overwrites sample size, window, locale, support count and red flag from code", () => {
    const flag = { present: true, matched_rules: ["throat_tongue_swelling"] };
    const out = applySafetyRules(raw([hypothesis("pollen.birch", "low")]), {
      evidence: evidence(4),
      redFlag: flag,
      attempt: 1,
    });
    if (out.kind !== "ok") throw new Error(out.kind);
    expect(out.report.sample_size).toBe(4);
    expect(out.report.locale).toBe("en");
    expect(out.report.observation_window.end).toBe("2026-04-14T00:00:00.000Z");
    expect(out.report.red_flag).toEqual(flag);
    expect(out.report.hypotheses[0]?.supporting_episode_count).toBe(2);
    expect(out.report.overall_status).toBe("possible_patterns");
  });

  it("drops hypotheses whose trigger id is not a candidate, and re-ranks", () => {
    const out = applySafetyRules(
      raw([hypothesis("animal.cat", "low"), hypothesis("pollen.birch", "low")]),
      { evidence: evidence(6), redFlag: noFlag, attempt: 1 },
    );
    if (out.kind !== "ok") throw new Error(out.kind);
    expect(out.report.hypotheses.map((h) => [h.rank, h.trigger_id])).toEqual([
      [1, "pollen.birch"],
    ]);
  });

  it("banned phrase -> retry signal on the first attempt", () => {
    const bad = raw([
      hypothesis("pollen.birch", "low", "You are allergic to birch pollen."),
    ]);
    const out = applySafetyRules(bad, {
      evidence: evidence(6),
      redFlag: noFlag,
      attempt: 1,
    });
    expect(out).toEqual({ kind: "retry", ruleIds: ["en.allergic_to"] });
  });

  it("second violation -> fallback report that passes the schema and the phrase check", () => {
    const bad = raw([
      hypothesis("pollen.birch", "low", "You are allergic to birch pollen."),
    ]);
    for (const locale of ["en", "de"] as const) {
      const flag = { present: true, matched_rules: ["fainting"] };
      const out = applySafetyRules(bad, {
        evidence: evidence(6, locale),
        redFlag: flag,
        attempt: 2,
      });
      if (out.kind !== "fallback") throw new Error(out.kind);
      expect(HypothesisReport.parse(out.report)).toEqual(out.report);
      expect(bannedPhraseHits(out.report)).toEqual([]);
      expect(out.report.hypotheses).toEqual([]);
      expect(out.report.red_flag).toEqual(flag);
      expect(out.report.locale).toBe(locale);
      expect(out.report.missing_information.map((m) => m.key)).toEqual([
        "symptom_free_days",
        "other",
      ]);
    }
  });

  it("the fallback alone is schema-valid for an empty evidence record", () => {
    const empty = { ...evidence(0), candidates: [], missing_data: [] };
    expect(() => safeFallbackReport(empty, noFlag)).not.toThrow();
  });

  it("German banned phrases are caught too", () => {
    const de = raw([
      hypothesis(
        "pollen.birch",
        "low",
        "Du bist allergisch gegen Birkenpollen.",
      ),
    ]);
    expect(bannedPhraseHits(de).length).toBeGreaterThan(0);
  });
});
