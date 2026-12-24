/**
 * A/B tests (AAI-111). Two variants, one main goal, one guardrail, a planned size and a planned
 * end. Rules and how to add one: docs/iteration/README.md.
 *
 * Never test: emergency or red-flag screens, consent, privacy or limitation texts, confidence
 * wording, prices, or anything that makes cancelling, declining or deleting harder.
 */
export interface Goal {
  event: string;
  props?: Readonly<Record<string, string>>;
}

export interface Experiment {
  id: string;
  question: string;
  /** Today's design first. */
  variants: readonly [string, string];
  status: "draft" | "running" | "shipped";
  /** Set when shipped: everyone gets it until the losing code is removed. */
  winner?: string;
  /** First day of the release that started it. */
  startedOn?: string;
  main: Goal;
  guardrail: Goal;
  /** Days after first seeing the test in which a goal counts. */
  windowDays: number;
  /** Expected share reaching the main goal today, and the smallest gain worth shipping. */
  baseline: number;
  minGain: number;
}

export const EXPERIMENTS: readonly Experiment[] = [
  {
    id: "paywall_layout",
    question:
      "Do more people buy when the paywall opens with an example instead of a list of benefits?",
    variants: ["benefits", "example"],
    status: "draft",
    main: { event: "paywall_action", props: { action: "purchased" } },
    guardrail: { event: "entry_saved" },
    windowDays: 7,
    baseline: 0.05,
    minGain: 0.05,
  },
];

export function matchesGoal(
  goal: Goal,
  event: string,
  props: Readonly<Record<string, string>>,
): boolean {
  return (
    goal.event === event &&
    Object.entries(goal.props ?? {}).every(([k, v]) => props[k] === v)
  );
}

const Z_95 = 1.96;
const Z_POWER_80 = 0.8416;
export const MAX_TEST_DAYS = 56;

/** People needed in each group to notice `minGain` 4 times out of 5, at 5 % false alarms. */
export function peoplePerGroup(baseline: number, minGain: number): number {
  const a = baseline;
  const b = baseline + minGain;
  if (a <= 0 || b >= 1 || minGain <= 0)
    throw new RangeError(
      "baseline and minGain must leave room between 0 and 1",
    );
  const mean = (a + b) / 2;
  const root =
    Z_95 * Math.sqrt(2 * mean * (1 - mean)) +
    Z_POWER_80 * Math.sqrt(a * (1 - a) + b * (1 - b));
  return Math.ceil((root / minGain) ** 2);
}

export interface GroupResult {
  seen: number;
  main: number;
  guardrail: number;
}

export type Verdict =
  /** Not enough people yet. No interim winner is ever reported. */
  | { kind: "collecting"; progress: number }
  /** Groups aren't close to 50:50, so the numbers can't be trusted. */
  | { kind: "broken" }
  /** Time is up without enough people. Keep today's design. */
  | { kind: "too_few" }
  | {
      kind: "keep" | "switch";
      /** Why today's design stays, when it does. */
      reason: "better" | "worse" | "no_difference" | "guardrail";
      gain: number;
      low: number;
      high: number;
    };

function difference(a: number, nA: number, b: number, nB: number) {
  const pA = a / nA;
  const pB = b / nB;
  const pooled = (a + b) / (nA + nB);
  const testError = Math.sqrt(pooled * (1 - pooled) * (1 / nA + 1 / nB));
  const error = Math.sqrt((pA * (1 - pA)) / nA + (pB * (1 - pB)) / nB);
  const gain = pB - pA;
  return {
    gain,
    z: testError === 0 ? 0 : gain / testError,
    low: gain - Z_95 * error,
    high: gain + Z_95 * error,
  };
}

/** Judges a test once, at its planned size or planned end. */
export function judge(
  exp: Pick<Experiment, "baseline" | "minGain">,
  current: GroupResult,
  other: GroupResult,
  daysRunning: number,
): Verdict {
  const total = current.seen + other.seen;
  // A split this uneven happens by chance less than once in 1,000 tests.
  if (
    total > 0 &&
    Math.abs(current.seen - other.seen) / Math.sqrt(total) > 3.29
  )
    return { kind: "broken" };
  const needed = peoplePerGroup(exp.baseline, exp.minGain);
  const smallest = Math.min(current.seen, other.seen);
  if (smallest < needed)
    return daysRunning >= MAX_TEST_DAYS
      ? { kind: "too_few" }
      : { kind: "collecting", progress: smallest / needed };

  const main = difference(current.main, current.seen, other.main, other.seen);
  const guard = difference(
    current.guardrail,
    current.seen,
    other.guardrail,
    other.seen,
  );
  const { gain, low, high } = main;
  if (main.z <= -Z_95)
    return { kind: "keep", reason: "worse", gain, low, high };
  if (main.z < Z_95)
    return { kind: "keep", reason: "no_difference", gain, low, high };
  if (guard.z <= -Z_95)
    return { kind: "keep", reason: "guardrail", gain, low, high };
  return { kind: "switch", reason: "better", gain, low, high };
}
