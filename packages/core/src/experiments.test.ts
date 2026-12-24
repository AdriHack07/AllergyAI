import { describe, expect, it } from "vitest";
import { EXPERIMENTS, judge, peoplePerGroup } from "./experiments.js";
import { USAGE_EVENTS, isAllowedUsage } from "./usage.js";

const plan = { baseline: 0.3, minGain: 0.1 };
const g = (seen: number, main: number, guardrail = seen / 2) => ({
  seen,
  main,
  guardrail,
});

describe("experiment list", () => {
  it("has unique ids, two different variants, real goals and a reachable plan", () => {
    expect(new Set(EXPERIMENTS.map((e) => e.id)).size).toBe(EXPERIMENTS.length);
    for (const e of EXPERIMENTS) {
      expect(e.id).toMatch(/^[a-z0-9_]{1,40}$/);
      expect(e.variants[0]).not.toBe(e.variants[1]);
      for (const goal of [e.main, e.guardrail]) {
        expect(Object.hasOwn(USAGE_EVENTS, goal.event)).toBe(true);
        for (const [k, v] of Object.entries(goal.props ?? {}))
          expect(
            (USAGE_EVENTS as Record<string, Record<string, readonly string[]>>)[
              goal.event
            ]?.[k],
          ).toContain(v);
      }
      expect(peoplePerGroup(e.baseline, e.minGain)).toBeGreaterThan(0);
      if (e.status === "running") expect(e.startedOn).toBeDefined();
      if (e.status === "shipped") expect(e.variants).toContain(e.winner);
      expect(
        isAllowedUsage("exp_seen", {
          experiment: e.id,
          variant: e.variants[1],
        }),
      ).toBe(true);
    }
  });
  it("runs one test at a time", () => {
    expect(
      EXPERIMENTS.filter((e) => e.status === "running").length,
    ).toBeLessThanOrEqual(1);
  });
});

describe("judging a test", () => {
  it("matches the textbook group size", () => {
    expect(peoplePerGroup(0.3, 0.1)).toBe(356);
    expect(() => peoplePerGroup(0.95, 0.1)).toThrow(RangeError);
  });
  it("never names a winner early", () => {
    expect(judge(plan, g(89, 10), g(89, 80), 10)).toEqual({
      kind: "collecting",
      progress: 0.25,
    });
  });
  it("gives up at the planned end", () => {
    expect(judge(plan, g(89, 10), g(89, 80), 56).kind).toBe("too_few");
  });
  it("flags uneven groups", () => {
    expect(judge(plan, g(700, 200), g(500, 200), 10).kind).toBe("broken");
  });
  it("switches on a clear gain and reports its range", () => {
    const v = judge(plan, g(400, 120), g(400, 170), 20);
    expect(v).toMatchObject({ kind: "switch", reason: "better" });
    if (v.kind === "switch") {
      expect(v.gain).toBeCloseTo(0.125);
      expect(v.low).toBeGreaterThan(0);
    }
  });
  it("keeps today's design when unclear, worse, or harmful elsewhere", () => {
    expect(judge(plan, g(400, 120), g(400, 125), 20)).toMatchObject({
      kind: "keep",
      reason: "no_difference",
    });
    expect(judge(plan, g(400, 170), g(400, 120), 20)).toMatchObject({
      kind: "keep",
      reason: "worse",
    });
    expect(judge(plan, g(400, 120, 200), g(400, 170, 150), 20)).toMatchObject({
      kind: "keep",
      reason: "guardrail",
    });
  });
});
