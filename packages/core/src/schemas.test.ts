import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { normalizeJsonSchema, reportJsonSchema } from "./json-schema.js";
import {
  Episode,
  Exposure,
  HypothesisReport,
  RoundedLocation,
} from "./schemas.js";

const repoFile = (path: string): string =>
  fileURLToPath(new URL(`../../../${path}`, import.meta.url));

const contract = JSON.parse(
  readFileSync(repoFile("schemas/hypothesis-report.schema.json"), "utf8"),
) as Parameters<typeof normalizeJsonSchema>[0];

interface GoldenCase {
  id: string;
  episodes: unknown[];
}
const golden = JSON.parse(
  readFileSync(repoFile("fixtures/golden/episodes.json"), "utf8"),
) as { cases: GoldenCase[] };

const validReport = {
  schema_version: "1",
  locale: "en",
  observation_window: {
    start: "2026-04-01T00:00:00Z",
    end: "2026-04-15T00:00:00Z",
  },
  sample_size: 1,
  red_flag: { present: false, matched_rules: [] },
  overall_status: "insufficient_evidence",
  hypotheses: [],
  missing_information: [
    { key: "more_episodes", explanation: "Log a few more episodes." },
  ],
  next_logging_step: "Log your next episode when it starts.",
  limitations: ["One episode is not enough to see a pattern."],
};

describe("HypothesisReport", () => {
  it("exports to a JSON Schema equivalent to schemas/hypothesis-report.schema.json", () => {
    const exported = reportJsonSchema();
    // `pnpm --filter core schema:export` sets this to write the export to disk.
    const out = process.env.SCHEMA_EXPORT_OUT;
    if (out) writeFileSync(out, `${JSON.stringify(exported, null, 2)}\n`);
    expect(normalizeJsonSchema(exported)).toEqual(
      normalizeJsonSchema(contract),
    );
  });

  it("accepts a valid report and rejects unknown fields such as treatment", () => {
    expect(HypothesisReport.safeParse(validReport).success).toBe(true);
    expect(
      HypothesisReport.safeParse({ ...validReport, treatment: "x" }).success,
    ).toBe(false);
  });

  it("has no high confidence band", () => {
    const report = {
      ...validReport,
      hypotheses: [
        {
          rank: 1,
          trigger_id: "pollen.birch",
          trigger_label: "Birch pollen",
          category: "pollen",
          confidence_band: "high",
          association_summary: "Possible trigger.",
          evidence: [],
          counterevidence: [],
          confounders: [],
          supporting_episode_count: 1,
        },
      ],
    };
    expect(HypothesisReport.safeParse(report).success).toBe(false);
  });
});

describe("Episode", () => {
  it("parses every golden-set episode", () => {
    for (const c of golden.cases) {
      for (const e of c.episodes) {
        const parsed = Episode.safeParse(e);
        expect(parsed.success, `${c.id}: ${parsed.error?.message ?? ""}`).toBe(
          true,
        );
      }
    }
  });

  it("maps symptom aliases to canonical codes", () => {
    const base = golden.cases[0]?.episodes[0] as Record<string, unknown>;
    const parsed = Episode.parse({ ...base, symptoms: ["stuffy_nose"] });
    expect(parsed.symptoms).toEqual(["blocked_nose"]);
  });

  it("rejects unknown symptoms, out-of-range severity and bad timezones", () => {
    const base = golden.cases[0]?.episodes[0] as Record<string, unknown>;
    expect(Episode.safeParse({ ...base, symptoms: ["made_up"] }).success).toBe(
      false,
    );
    expect(Episode.safeParse({ ...base, severity: 4 }).success).toBe(false);
    expect(Episode.safeParse({ ...base, timezone: "Mars/Base" }).success).toBe(
      false,
    );
    expect(Episode.safeParse({ ...base, symptoms: [] }).success).toBe(false);
  });
});

describe("RoundedLocation", () => {
  it("rejects coordinates with more than 2 decimals", () => {
    expect(
      RoundedLocation.safeParse({
        lat: 48.21,
        lon: 16.37,
        source: "gps_rounded",
      }).success,
    ).toBe(true);
    expect(
      RoundedLocation.safeParse({
        lat: 48.2082,
        lon: 16.37,
        source: "gps_rounded",
      }).success,
    ).toBe(false);
  });
});

describe("Exposure", () => {
  it("requires a non-empty item", () => {
    expect(
      Exposure.safeParse({ category: "food", item: "peanut" }).success,
    ).toBe(true);
    expect(Exposure.safeParse({ category: "food", item: "  " }).success).toBe(
      false,
    );
  });
});
