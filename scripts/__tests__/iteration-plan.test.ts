import { readFileSync } from "node:fs";
import type { Experiment } from "core";
import { describe, expect, it } from "vitest";
import { FUNNEL, Ideas, planWeek, type Readout } from "../iteration/plan.js";

const ideas = Ideas.parse(
  JSON.parse(
    readFileSync(
      new URL("../../config/iteration-ideas.json", import.meta.url),
      "utf8",
    ),
  ),
);
const today = "2027-06-01";
const old = "2027-05-01";
const step = (name: string, n: number, day = old) => ({
  day,
  name: "step",
  props: { step: name },
  n,
});
/** Healthy everywhere except coming back in week two. */
const rows = (scale: number): Readout => [
  step("started", 123 * scale),
  step("first_entry", 100 * scale),
  step("third_entry", 60 * scale),
  step("back_week_1", 20 * scale),
  step("saw_analysis", 50 * scale),
  step("saw_paywall", 40 * scale),
  step("purchased", 4 * scale),
  step("started", 9999, "2027-05-30"),
];
const plan = (
  r: Readout,
  pastTitles: string[] = [],
  experiments: Experiment[] = [],
) => planWeek({ rows: r, experiments, ideas, pastTitles, today });

const test: Experiment = {
  id: "t",
  question: "Is B better?",
  variants: ["a", "b"],
  status: "running",
  main: { event: "entry_saved" },
  guardrail: { event: "app_open" },
  windowDays: 7,
  baseline: 0.3,
  minGain: 0.1,
};
const result = (
  seen: [number, number],
  main: [number, number],
  day = old,
): Readout =>
  (["a", "b"] as const).flatMap((variant, i): Readout => [
    {
      day,
      name: "exp_seen",
      props: { experiment: "t", variant },
      n: seen[i] ?? 0,
    },
    {
      day,
      name: "exp_goal",
      props: { experiment: "t", variant, goal: "main" },
      n: main[i] ?? 0,
    },
    {
      day,
      name: "exp_goal",
      props: { experiment: "t", variant, goal: "guardrail" },
      n: (seen[i] ?? 0) / 2,
    },
  ]);

describe("weekly plan without a running test", () => {
  it("stays quiet while there are too few people", () => {
    expect(plan([step("started", 19)]).issue).toBeNull();
    expect(plan([]).issue).toBeNull();
  });

  it("picks the weakest step and builds for everyone while there are few people", () => {
    const { issue } = plan(rows(1));
    expect(issue?.title).toContain("[week-one-morning]");
    expect(issue?.body).toContain("only 20 % come back in the second week");
    expect(issue?.body).toContain("for everyone");
  });

  it("asks for a test once there are enough people", () => {
    const body = plan(rows(10)).issue?.body;
    expect(body).toContain("as an A/B test");
    expect(body).toContain("baseline: 0.20");
  });

  it("moves on to the next idea, then asks for new ones", () => {
    const past = ["Iteration: x [week-one-morning]"];
    expect(plan(rows(1), past).issue?.title).toContain("[week-one-week-strip]");
    past.push("Iteration: y [week-one-week-strip]");
    expect(plan(rows(1), past).issue?.title).toContain("find new ideas");
  });

  it("never publishes totals", () => {
    for (const p of [
      plan(rows(10)),
      plan(result([400, 402], [120, 171]), [], [test]),
    ]) {
      const text = `${p.note} ${p.issue?.title ?? ""} ${p.issue?.body ?? ""}`;
      expect(text).not.toMatch(
        /\b(1230|1000|600|200|500|40|400|402|120|171|802|9999)\b(?! %)/,
      );
    }
  });

  it("has unique ideas for every step of the funnel", () => {
    expect(new Set(ideas.map((i) => i.id)).size).toBe(ideas.length);
    for (const f of FUNNEL)
      expect(ideas.some((i) => i.step === f.step)).toBe(true);
  });
});

describe("weekly plan with a running test", () => {
  const judge = (r: Readout) => plan(r, [], [test]);

  it("only notes progress while collecting", () => {
    const p = judge(result([89, 89], [10, 80]));
    expect(p.issue).toBeNull();
    expect(p.note).toContain("25 % full");
    expect(p.note).not.toMatch(/better|winn/i);
  });
  it("leaves out people who haven't had the full time", () => {
    expect(
      judge(result([400, 400], [120, 170], "2027-05-25")).issue,
    ).toBeNull();
  });
  it.each([
    [
      "ships a winner",
      result([400, 400], [120, 170]),
      "ship the winner",
      'winner: "b"',
    ],
    [
      "removes a test without a difference",
      result([400, 400], [120, 125]),
      "remove a test",
      'winner: "a"',
    ],
    [
      "looks into uneven groups",
      result([700, 400], [120, 125]),
      "unevenly",
      "cause is found",
    ],
    [
      "ends an old test",
      result([50, 50], [10, 20], "2027-04-01"),
      "without an answer",
      'winner: "a"',
    ],
  ])("%s", (_, r, title, todo) => {
    const { issue } = judge(r);
    expect(issue?.title).toContain(title);
    expect(issue?.body).toContain(todo);
  });
});
