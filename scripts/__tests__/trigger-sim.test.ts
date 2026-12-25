import { describe, expect, it } from "vitest";
import { average, entriesOnly, scoreAll } from "../trigger-sim/measure.js";
import { LOGGERS, SCENARIOS } from "../trigger-sim/scenarios.js";
import { simulate } from "../trigger-sim/world.js";

/**
 * AAI-150 guard: the analysis must keep finding triggers we planted, and must rarely name
 * ones that aren't there. Limits leave room for small changes; never loosen one to get green.
 */
const scores = scoreAll("typical", 8, 40);
/** Hundreds of diaries are real work; a busy CI machine needs more than the usual 5 s. */
const TIME_MS = 30_000;

describe("trigger analysis on simulated diaries", () => {
  it("rarely names something that isn't behind the symptoms", () => {
    expect(average(scores).wrong).toBeLessThanOrEqual(0.12);
    expect(average(scores).wrongModerate).toBeLessThanOrEqual(0.02);
    for (const s of scores)
      expect(s.wrong, s.scenario).toBeLessThanOrEqual(0.3);
  });

  it("finds birch within eight weeks of ordinary logging", () => {
    const birch = scores.find((s) => s.scenario === "birch, spring");
    expect(birch?.found).toBeGreaterThanOrEqual(0.6);
    expect(birch?.topRight).toBeGreaterThanOrEqual(0.9);
  });

  it(
    "helps people who only log bad days, once the air at home is known",
    () => {
      const found = (run?: typeof entriesOnly) =>
        average(scoreAll("badDaysOnly", 8, 40, run)).found;
      expect(found()).toBeGreaterThan(2 * found(entriesOnly));
    },
    TIME_MS,
  );

  it("gives the same diary for the same seed", () => {
    const [scenario] = SCENARIOS;
    if (!scenario) throw new Error("no scenario");
    const make = () =>
      simulate(
        7,
        { ...scenario.person, ...LOGGERS.keen },
        scenario.startDay,
        28,
      );
    expect(make()).toEqual(make());
  });
});
