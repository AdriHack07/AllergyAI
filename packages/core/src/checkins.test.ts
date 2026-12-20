import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { extractFeatures, MIN_CHECK_INS } from "./features.js";
import { CheckIn, type Episode } from "./schemas.js";

interface GoldenCase {
  id: string;
  locale: "en" | "de";
  as_of: string;
  episodes: Episode[];
}
const golden = JSON.parse(
  readFileSync(
    new URL("../../../fixtures/golden/episodes.json", import.meta.url),
    "utf8",
  ),
) as { cases: GoldenCase[] };
const g03 = golden.cases.find((c) => c.id === "G03");
if (!g03) throw new Error("G03 missing");

/** A check-in copying an episode's context (same day, same place), minus symptoms. */
const fineLike = (e: Episode, i: number, dayShift = -1): CheckIn =>
  CheckIn.parse({
    id: `c${String(i)}`,
    checked_at: new Date(
      Date.parse(e.started_at) + dayShift * 86_400_000,
    ).toISOString(),
    timezone: e.timezone,
    exposures: e.exposures,
    location: e.location,
    context: e.context,
  });

const run = (checkIns?: CheckIn[]) =>
  extractFeatures({
    episodes: g03.episodes,
    locale: g03.locale,
    asOf: g03.as_of,
    checkIns,
  });

describe("symptom-free check-ins (AAI-044)", () => {
  it("without check-ins the output is unchanged", () => {
    expect(run([])).toEqual(run());
    expect(
      run().candidates.every((c) => c.exposure_without_symptom_count === null),
    ).toBe(true);
    expect(run().missing_data).toContain("symptom_free_days");
  });

  it("counts candidates present on symptom-free check-ins", () => {
    const first = g03.episodes[0];
    if (!first) throw new Error("no episode");
    const checkIns = [0, 1, 2].map((i) => fineLike(first, i, -(i + 1)));
    const birch = run(checkIns).candidates.find(
      (c) => c.trigger_id === "pollen.birch",
    );
    expect(birch?.exposure_without_symptom_count).toBe(3);
    // Check-ins never add candidates or change episode counts.
    expect(run(checkIns).candidates.map((c) => c.trigger_id)).toEqual(
      run().candidates.map((c) => c.trigger_id),
    );
    expect(run(checkIns).sample_size).toBe(run().sample_size);
  });

  it(`drops "symptom_free_days" from missing data at ${String(MIN_CHECK_INS)} check-ins`, () => {
    const first = g03.episodes[0];
    if (!first) throw new Error("no episode");
    const few = [0, 1].map((i) => fineLike(first, i, -(i + 1)));
    expect(run(few).missing_data).toContain("symptom_free_days");
    const enough = [0, 1, 2].map((i) => fineLike(first, i, -(i + 1)));
    expect(run(enough).missing_data).not.toContain("symptom_free_days");
  });

  it("ignores check-ins outside the observation window", () => {
    const first = g03.episodes[0];
    if (!first) throw new Error("no episode");
    const old = [0, 1, 2].map((i) => fineLike(first, i, -400 - i));
    expect(run(old)).toEqual(run());
  });

  it("same check-ins in any order -> same feature_hash (property)", () => {
    const first = g03.episodes[0];
    if (!first) throw new Error("no episode");
    const checkIns = [0, 1, 2, 3].map((i) => fineLike(first, i, -(i + 1)));
    const expected = run(checkIns).feature_hash;
    fc.assert(
      fc.property(
        fc.shuffledSubarray(checkIns, { minLength: checkIns.length }),
        (shuffled) => {
          expect(run(shuffled).feature_hash).toBe(expected);
        },
      ),
    );
  });
});
