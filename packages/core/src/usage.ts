import { z } from "zod";
import { EXPERIMENTS, matchesGoal, type Experiment } from "./experiments.js";

/**
 * Usage counts (AAI-110, DECISIONS D32, docs/iteration/README.md). The phone turns taps into
 * counts, and only after the user agreed. There is no user, device or install id, no time of
 * day and no free text. Every value is on the fixed lists below; anything else is refused on
 * the phone and again on the server.
 *
 * Never add: symptoms, severity, "fine" versus "not fine", notes, places, pollen or weather
 * values, trigger names, red flags or the emergency screen.
 */
const SCREENS = [
  "today",
  "history",
  "analysis",
  "trigger_detail",
  "report",
  "paywall",
  "profile",
  "about_analysis",
  "other",
] as const;

/** Funnel steps, each counted once per phone and filed under the day the user agreed. */
export const USAGE_STEPS = [
  "started",
  "first_entry",
  "third_entry",
  "saw_analysis",
  "saw_paywall",
  "purchased",
  "back_day_1",
  "back_week_1",
  "back_week_4",
] as const;
export type UsageStep = (typeof USAGE_STEPS)[number];

export const USAGE_EVENTS = {
  app_open: {},
  screen_view: { screen: SCREENS, from: ["none", ...SCREENS] },
  screen_time: {
    screen: SCREENS,
    time: ["under_5s", "5_to_30s", "30s_to_2m", "over_2m"],
  },
  /**
   * Any new entry. It carries nothing else, and there is no event for the logging popup:
   * "Fine" never opens it, so its use, its fields or a duration would say someone feels ill.
   */
  entry_saved: {},
  feature_used: {
    feature: [
      "history_calendar",
      "analysis_filter",
      "export",
      "language",
      "widget_open",
    ],
  },
  paywall_action: {
    action: [
      "start_purchase",
      "purchased",
      "cancelled",
      "failed",
      "restored",
      "dismissed",
    ],
  },
  error_shown: { where: ["save", "weather", "export", "purchase", "other"] },
  /** One-tap answer to a fixed question. No text field. */
  poll_answer: {
    question: ["logging_easy", "analysis_useful", "would_miss_it"],
    answer: ["yes", "partly", "no"],
  },
} as const satisfies Record<string, Record<string, readonly string[]>>;

export type UsageEventName = keyof typeof USAGE_EVENTS;
export type UsageProps<N extends UsageEventName> = {
  [
    K in keyof (typeof USAGE_EVENTS)[N]
  ]: (typeof USAGE_EVENTS)[N][K] extends readonly (infer V)[] ? V : never;
};

const AGES = ["first_day", "first_week", "first_month", "later"] as const;
const Day = z.iso.date();

/** What may leave the phone. `step`, `exp_seen` and `exp_goal` are written only by code below. */
export function isAllowedUsage(
  name: string,
  props: Readonly<Record<string, string>>,
  experiments: readonly Experiment[] = EXPERIMENTS,
): boolean {
  const keys = Object.keys(props);
  if (name === "step")
    return (
      keys.length === 1 &&
      (USAGE_STEPS as readonly string[]).includes(props.step ?? "")
    );
  if (name === "exp_seen" || name === "exp_goal") {
    const exp = experiments.find((e) => e.id === props.experiment);
    const goalOk =
      name === "exp_seen"
        ? keys.length === 2
        : keys.length === 3 &&
          (props.goal === "main" || props.goal === "guardrail");
    return goalOk && !!exp?.variants.some((v) => v === props.variant);
  }
  if (!Object.hasOwn(USAGE_EVENTS, name)) return false;
  const allowed: Record<string, readonly string[]> =
    USAGE_EVENTS[name as UsageEventName];
  return (
    keys.length === Object.keys(allowed).length &&
    keys.every(
      (k) => Object.hasOwn(allowed, k) && allowed[k]?.includes(props[k] ?? ""),
    )
  );
}

export const UsageCount = z
  .strictObject({
    day: Day,
    age: z.enum(AGES),
    name: z.string().max(40),
    props: z.record(z.string().max(40), z.string().max(40)),
    n: z.int().min(1).max(1000),
  })
  .refine((c) => isAllowedUsage(c.name, c.props), "not on the usage list")
  .refine(
    (c) => c.n === 1 || Object.hasOwn(USAGE_EVENTS, c.name),
    "steps and tests count once per phone",
  );
export type UsageCount = z.infer<typeof UsageCount>;

export const MAX_COUNTS = 300;
export const UsageBatch = z.strictObject({
  /** Random per batch, so a retry isn't counted twice. Not linked to other batches. */
  batch_id: z.uuid(),
  app_version: z.string().regex(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/),
  locale: z.enum(["en", "de"]),
  platform: z.enum(["ios", "android", "web"]),
  counts: z.array(UsageCount).min(1).max(MAX_COUNTS),
});
export type UsageBatch = z.infer<typeof UsageBatch>;

/** Bump when the question's text changes in meaning; everyone is then asked again. */
export const USAGE_CONSENT_VERSION = 1;

/** Kept on the phone only. */
export const UsageState = z.object({
  choice: z.enum(["unset", "yes", "no"]),
  choiceVersion: z.int(),
  started: Day.nullable(),
  entries: z.int().min(0),
  steps: z.array(z.enum(USAGE_STEPS)),
  experiments: z.record(
    z.string(),
    z.object({
      variant: z.string(),
      day: Day,
      main: z.boolean(),
      guardrail: z.boolean(),
    }),
  ),
  counts: z.array(UsageCount),
  pending: UsageBatch.nullable(),
});
export type UsageState = z.infer<typeof UsageState>;

export const EMPTY_USAGE: UsageState = {
  choice: "unset",
  choiceVersion: USAGE_CONSENT_VERSION,
  started: null,
  entries: 0,
  steps: [],
  experiments: {},
  counts: [],
  pending: null,
};

const dayOf = (now: Date) => now.toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

function add(
  state: UsageState,
  today: string,
  name: string,
  props: Record<string, string>,
  day = today,
): UsageState {
  const since = daysBetween(state.started ?? today, today);
  const age =
    since < 1
      ? "first_day"
      : since < 7
        ? "first_week"
        : since < 28
          ? "first_month"
          : "later";
  const at = state.counts.findIndex(
    (c) =>
      c.day === day &&
      c.age === age &&
      c.name === name &&
      Object.keys(props).every((k) => c.props[k] === props[k]),
  );
  const old = state.counts[at];
  if (old) {
    const counts = [...state.counts];
    counts[at] = { ...old, n: Math.min(old.n + 1, 1000) };
    return { ...state, counts };
  }
  // A phone that never gets through keeps the oldest counts and stops adding.
  if (state.counts.length >= MAX_COUNTS) return state;
  return {
    ...state,
    counts: [...state.counts, { day, age, name, props, n: 1 }],
  };
}

function addStep(state: UsageState, today: string, step: UsageStep) {
  if (state.steps.includes(step)) return state;
  const next = { ...state, steps: [...state.steps, step] };
  return add(next, today, "step", { step }, state.started ?? today);
}

/** Saying no also drops everything not sent yet, including test groups. */
export function chooseUsage(yes: boolean, now: Date): UsageState {
  if (!yes) return { ...EMPTY_USAGE, choice: "no" };
  const today = dayOf(now);
  return addStep(
    { ...EMPTY_USAGE, choice: "yes", started: today },
    today,
    "started",
  );
}

/** Adds one event, the funnel steps it completes and the test goals it reaches. */
export function recordUsage<N extends UsageEventName>(
  state: UsageState,
  name: N,
  props: UsageProps<N>,
  now: Date,
  experiments: readonly Experiment[] = EXPERIMENTS,
): UsageState {
  const p = props as Record<string, string>;
  if (state.choice !== "yes" || !isAllowedUsage(name, p, experiments))
    return state;
  const today = dayOf(now);
  let next = add(state, today, name, p);
  if (name === "app_open") {
    const since = daysBetween(state.started ?? today, today);
    if (since === 1) next = addStep(next, today, "back_day_1");
    if (since >= 7 && since < 14) next = addStep(next, today, "back_week_1");
    if (since >= 28 && since < 35) next = addStep(next, today, "back_week_4");
  }
  if (name === "entry_saved") {
    next = { ...next, entries: next.entries + 1 };
    next = addStep(next, today, "first_entry");
    if (next.entries >= 3) next = addStep(next, today, "third_entry");
  }
  if (name === "screen_view" && p.screen === "analysis")
    next = addStep(next, today, "saw_analysis");
  if (name === "screen_view" && p.screen === "paywall")
    next = addStep(next, today, "saw_paywall");
  if (name === "paywall_action" && p.action === "purchased")
    next = addStep(next, today, "purchased");

  for (const exp of experiments) {
    const seen = next.experiments[exp.id];
    if (!seen || daysBetween(seen.day, today) > exp.windowDays) continue;
    for (const goal of ["main", "guardrail"] as const) {
      const target = next.experiments[exp.id];
      if (!target || target[goal] || !matchesGoal(exp[goal], name, p)) continue;
      next = {
        ...next,
        experiments: {
          ...next.experiments,
          [exp.id]: { ...target, [goal]: true },
        },
      };
      // Filed under the day the test was first seen, so results compare like with like.
      next = add(
        next,
        today,
        "exp_goal",
        { experiment: exp.id, variant: seen.variant, goal },
        seen.day,
      );
    }
  }
  return next;
}

/**
 * The variant to show. The first variant is today's design: everyone who hasn't agreed, and
 * every test that isn't running, gets it, and nothing is stored or counted for them.
 */
export function seeExperiment(
  state: UsageState,
  id: string,
  now: Date,
  random: () => number = Math.random,
  experiments: readonly Experiment[] = EXPERIMENTS,
): { state: UsageState; variant: string } {
  const exp = experiments.find((e) => e.id === id);
  if (!exp) return { state, variant: "" };
  const [current, other] = exp.variants;
  if (exp.status === "shipped")
    return { state, variant: exp.winner ?? current };
  if (exp.status !== "running" || state.choice !== "yes")
    return { state, variant: current };
  const seen = state.experiments[id];
  if (seen) return { state, variant: seen.variant };
  const variant = random() < 0.5 ? current : other;
  const today = dayOf(now);
  const next = {
    ...state,
    experiments: {
      ...state.experiments,
      [id]: { variant, day: today, main: false, guardrail: false },
    },
  };
  return {
    state: add(next, today, "exp_seen", { experiment: id, variant }),
    variant,
  };
}

/** Moves the counts into a batch to send. An unsent batch goes first, unchanged. */
export function takeBatch(
  state: UsageState,
  meta: Omit<UsageBatch, "counts">,
): UsageState {
  if (state.choice !== "yes" || state.pending || state.counts.length === 0)
    return state;
  return {
    ...state,
    counts: [],
    pending: { ...meta, counts: state.counts },
  };
}
