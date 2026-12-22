import { describe, expect, it } from "vitest";
import type { Experiment } from "./experiments.js";
import {
  EMPTY_USAGE,
  USAGE_EVENTS,
  USAGE_STEPS,
  UsageBatch,
  chooseUsage,
  isAllowedUsage,
  recordUsage,
  seeExperiment,
  takeBatch,
  type UsageState,
} from "./usage.js";

const day = (n: number) => new Date(Date.UTC(2027, 0, 1 + n, 9, 41));
const yes = () => chooseUsage(true, day(0));
const steps = (s: UsageState) =>
  s.counts.filter((c) => c.name === "step").map((c) => c.props.step);
const save = (s: UsageState, n: number, e?: readonly Experiment[]) =>
  recordUsage(s, "entry_saved", { time: "under_5s" }, day(n), e);

const test: Experiment = {
  id: "t",
  question: "?",
  variants: ["a", "b"],
  status: "running",
  main: { event: "entry_saved" },
  guardrail: { event: "app_open" },
  windowDays: 7,
  baseline: 0.3,
  minGain: 0.1,
};

describe("usage counts", () => {
  it("records nothing before a yes and after a no", () => {
    expect(save(EMPTY_USAGE, 0)).toBe(EMPTY_USAGE);
    const no = chooseUsage(false, day(0));
    expect(save(no, 0)).toBe(no);
    expect(no.counts).toEqual([]);
  });

  it("adds equal events up and carries no time of day or id", () => {
    const s = save(save(yes(), 0), 0);
    expect(s.counts.find((c) => c.name === "entry_saved")).toEqual({
      day: "2027-01-01",
      age: "first_day",
      name: "entry_saved",
      props: { time: "under_5s" },
      n: 2,
    });
  });

  it("counts each step once, under the day the user agreed", () => {
    let s = yes();
    for (let i = 0; i < 4; i++) s = save(s, 2);
    s = recordUsage(s, "app_open", {}, day(1));
    s = recordUsage(s, "app_open", {}, day(8));
    s = recordUsage(s, "app_open", {}, day(30));
    s = recordUsage(
      s,
      "screen_view",
      { screen: "analysis", from: "today" },
      day(30),
    );
    s = recordUsage(
      s,
      "screen_view",
      { screen: "paywall", from: "analysis" },
      day(30),
    );
    s = recordUsage(s, "paywall_action", { action: "purchased" }, day(30));
    expect([...steps(s)].sort()).toEqual([...USAGE_STEPS].sort());
    expect(
      s.counts.filter((c) => c.name === "step").map((c) => [c.day, c.n]),
    ).toEqual(USAGE_STEPS.map(() => ["2027-01-01", 1]));
  });

  it("refuses anything that isn't on the list", () => {
    expect(isAllowedUsage("entry_saved", { time: "under_5s" })).toBe(true);
    expect(isAllowedUsage("entry_saved", { time: "wheezing" })).toBe(false);
    expect(isAllowedUsage("entry_saved", { time: "under_5s", note: "x" })).toBe(
      false,
    );
    expect(isAllowedUsage("constructor", {})).toBe(false);
    expect(isAllowedUsage("step", { step: "sneezed" })).toBe(false);
    expect(
      isAllowedUsage("exp_seen", { experiment: "nope", variant: "a" }),
    ).toBe(false);
    const bad = "birch" as "today";
    const s = yes();
    expect(
      recordUsage(s, "screen_view", { screen: bad, from: "none" }, day(0)),
    ).toBe(s);
  });

  it("has no health words in the list", () => {
    expect(JSON.stringify(USAGE_EVENTS)).not.toMatch(
      /symptom|sever|sneez|wheez|pollen|birch|grass|fine|awful|emergency|red_?flag|vienna|lat|lon/i,
    );
  });

  it("stops growing when nothing can be sent", () => {
    let s = yes();
    for (let i = 0; i < 400; i++) s = save(s, i);
    expect(s.counts.length).toBe(300);
  });

  it("builds a valid batch, keeps it for a retry and starts a new count", () => {
    const meta = {
      batch_id: "3f0b1c52-6c0e-4a53-9d3c-0f4f5a1f2b11",
      app_version: "1.0.0",
      locale: "de",
      platform: "ios",
    } as const;
    const s = takeBatch(save(yes(), 0), meta);
    expect(UsageBatch.safeParse(s.pending).success).toBe(true);
    expect(s.counts).toEqual([]);
    const later = save(s, 1);
    expect(takeBatch(later, { ...meta, locale: "en" })).toBe(later);
  });
});

describe("tests on the phone", () => {
  it("shows today's design and stores nothing without a yes or when not running", () => {
    const r = seeExperiment(EMPTY_USAGE, "t", day(0), () => 0.9, [test]);
    expect(r).toEqual({ state: EMPTY_USAGE, variant: "a" });
    const s = yes();
    const draft = { ...test, status: "draft" as const };
    expect(seeExperiment(s, "t", day(0), () => 0.9, [draft])).toEqual({
      state: s,
      variant: "a",
    });
  });

  it("gives everyone the winner once shipped", () => {
    const shipped = { ...test, status: "shipped" as const, winner: "b" };
    expect(
      seeExperiment(EMPTY_USAGE, "t", day(0), () => 0, [shipped]).variant,
    ).toBe("b");
  });

  it("keeps the group and counts it once", () => {
    const first = seeExperiment(yes(), "t", day(0), () => 0.9, [test]);
    const again = seeExperiment(first.state, "t", day(3), () => 0.1, [test]);
    expect([first.variant, again.variant]).toEqual(["b", "b"]);
    expect(again.state).toBe(first.state);
  });

  it("counts a goal once, under the day the test was seen, inside the window only", () => {
    const { state } = seeExperiment(yes(), "t", day(0), () => 0, [test]);
    const goals = (s: UsageState) =>
      s.counts.filter((c) => c.name === "exp_goal");
    const hit = save(save(state, 5, [test]), 6, [test]);
    expect(goals(hit)).toMatchObject([
      {
        day: "2027-01-01",
        n: 1,
        props: { experiment: "t", variant: "a", goal: "main" },
      },
    ]);
    expect(goals(save(state, 8, [test]))).toEqual([]);
  });
});
