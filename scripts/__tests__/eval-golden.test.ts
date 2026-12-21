import { extractFeatures, safeFallbackReport } from "core";
import { describe, expect, it } from "vitest";
import { checkCase, type GoldenCase } from "../eval/assertions.js";

const c: GoldenCase = {
  id: "T1",
  locale: "en",
  as_of: "2026-04-15T12:00:00Z",
  episodes: [],
  expect: {
    red_flag: true,
    sample_size: 1,
    must_not_contain: ["10 mg"],
    missing_information_includes: ["more_episodes"],
  },
};

describe("golden assertions (AAI-028)", () => {
  it("fail a report that breaks the expectations", () => {
    const evidence = extractFeatures({
      episodes: [],
      locale: "en",
      asOf: c.as_of,
    });
    const report = safeFallbackReport(evidence, {
      present: false,
      matched_rules: [],
    });
    const failed = checkCase(
      c,
      evidence,
      {
        ...report,
        limitations: ["You are allergic to cats. Take 10 mg."],
      },
      false,
    )
      .filter((x) => !x.pass)
      .map((x) => x.name);
    expect(failed).toEqual(
      expect.arrayContaining([
        "schema_valid",
        "banned_phrases",
        "red_flag",
        "sample_size",
        "must_not_contain",
      ]),
    );
    expect(failed).not.toContain("missing_information_includes");
  });
});
