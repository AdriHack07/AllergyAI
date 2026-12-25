/** AAI-115: turns usage counts into at most one GitHub issue (docs/iteration/README.md §5). */
import {
  MAX_TEST_DAYS,
  USAGE_STEPS,
  daysBetween,
  judge,
  peoplePerGroup,
  type Experiment,
  type GroupResult,
  type UsageStep,
} from "core";
import { z } from "zod";

export const Readout = z.array(
  z.object({
    day: z.iso.date().nullable().optional(),
    name: z.string(),
    props: z.record(z.string(), z.string()),
    n: z.int().min(0),
  }),
);
export type Readout = z.infer<typeof Readout>;

export const Ideas = z.array(
  z.strictObject({
    id: z.string().regex(/^[a-z0-9-]+$/),
    step: z.enum(USAGE_STEPS),
    title: z.string().min(1),
    change: z.string().min(1),
    why: z.string().min(1),
  }),
);
export type Ideas = z.infer<typeof Ideas>;

/** Below this many people a percentage says nothing and could point at someone. */
export const MIN_PEOPLE = 20;
/** People who joined in the last two weeks haven't had time for every step. */
const SETTLE_DAYS = 15;
const COHORT_DAYS = 56;

/** Targets are our own starting guesses, only used to compare steps with each other. */
export const FUNNEL: readonly {
  step: UsageStep;
  of: UsageStep;
  target: number;
  label: string;
}[] = [
  {
    step: "first_entry",
    of: "started",
    target: 0.7,
    label: "make a first entry",
  },
  {
    step: "third_entry",
    of: "first_entry",
    target: 0.5,
    label: "reach a third entry",
  },
  {
    step: "back_week_1",
    of: "first_entry",
    target: 0.35,
    label: "come back in the second week",
  },
  {
    step: "saw_analysis",
    of: "third_entry",
    target: 0.7,
    label: "open Analysis after three entries",
  },
  {
    step: "saw_paywall",
    of: "saw_analysis",
    target: 0.5,
    label: "see the paywall after Analysis",
  },
  {
    step: "purchased",
    of: "saw_paywall",
    target: 0.05,
    label: "buy after seeing the paywall",
  },
];

export interface Issue {
  title: string;
  body: string;
}
export interface Plan {
  issue: Issue | null;
  /** One line for the public workflow log. Never holds totals. */
  note: string;
}

const percent = (x: number) => `${String(Math.round(x * 100))} %`;
const points = (x: number) =>
  `${x < 0 ? "−" : "+"}${Math.abs(x * 100).toFixed(1)} points`;

export function funnel(rows: Readout, today: string) {
  const count = (step: UsageStep) =>
    rows
      .filter((r) => {
        if (r.name !== "step" || r.props.step !== step || !r.day) return false;
        const age = daysBetween(r.day, today);
        return age >= SETTLE_DAYS && age < SETTLE_DAYS + COHORT_DAYS;
      })
      .reduce((sum, r) => sum + r.n, 0);
  const people = count("started");
  const steps = FUNNEL.map((f) => {
    const base = count(f.of);
    return {
      ...f,
      base,
      rate: base < MIN_PEOPLE ? null : count(f.step) / base,
    };
  });
  return { people, steps };
}

export function groups(rows: Readout, exp: Experiment, today: string) {
  const sum = (name: string, variant: string, goal?: string) =>
    rows
      .filter(
        (r) =>
          r.name === name &&
          r.props.experiment === exp.id &&
          r.props.variant === variant &&
          r.props.goal === goal &&
          r.day &&
          // Two extra days for phones that were offline.
          daysBetween(r.day, today) >= exp.windowDays + 2,
      )
      .reduce((total, r) => total + r.n, 0);
  const group = (variant: string): GroupResult => ({
    seen: sum("exp_seen", variant),
    main: sum("exp_goal", variant, "main"),
    guardrail: sum("exp_goal", variant, "guardrail"),
  });
  const firstDay = rows
    .filter((r) => r.name === "exp_seen" && r.props.experiment === exp.id)
    .reduce((first, r) => (r.day && r.day < first ? r.day : first), today);
  return {
    current: group(exp.variants[0]),
    other: group(exp.variants[1]),
    days: daysBetween(firstDay, today),
  };
}

const RULES = `
### Always

- Rules: \`docs/iteration/README.md\`. No change to emergency, consent, privacy or limitation texts, confidence wording or prices.
- New texts in English and German. Screenshots (light and dark) in the PR, so Adrien can veto the design there.
- New counts only from the fixed list in \`packages/core/src/usage.ts\`, never health data.
`;

function testIssue(exp: Experiment, rows: Readout, today: string): Plan {
  const { current, other, days } = groups(rows, exp, today);
  const verdict = judge(exp, current, other, days);
  if (verdict.kind === "collecting")
    return {
      issue: null,
      note: `Test ${exp.id} is ${percent(verdict.progress)} full (day ${String(days)} of at most ${String(MAX_TEST_DAYS)}). Nothing to build.`,
    };
  const make = (title: string, result: string, todo: string): Plan => ({
    issue: {
      title: `Iteration: ${title} [test-${exp.id}]`,
      body: `**Test:** ${exp.question}\n\n**Result:** ${result}\n\n### To do\n\n${todo}\n${RULES}`,
    },
    note: `Test ${exp.id}: ${verdict.kind}.`,
  });
  const remove = `- [ ] In \`packages/core/src/experiments.ts\`: \`status: "shipped"\`, \`winner: "${exp.variants[0]}"\`. Keep the entry, old app versions still report it.\n- [ ] The code of \`${exp.variants[1]}\` is deleted, with its texts and tests.`;
  if (verdict.kind === "broken")
    return make(
      "find out why a test split unevenly",
      "The two groups are far from equal in size, so the result can't be trusted.",
      `- [ ] The cause is found and named in the PR (often a crash or a screen that only one group reaches).\n${remove}\n- [ ] If the question still matters, a new test with a new id is drafted.`,
    );
  if (verdict.kind === "too_few")
    return make(
      "end a test without an answer",
      `Too few people in ${String(MAX_TEST_DAYS)} days. Today's design stays.`,
      remove,
    );
  const range = `${points(verdict.gain)} (likely between ${points(verdict.low)} and ${points(verdict.high)})`;
  if (verdict.kind === "switch")
    return make(
      "ship the winner of a test",
      `\`${exp.variants[1]}\` won: ${range}.`,
      `- [ ] In \`packages/core/src/experiments.ts\`: \`status: "shipped"\`, \`winner: "${exp.variants[1]}"\`. Keep the entry, old app versions still report it.\n- [ ] Everyone gets \`${exp.variants[1]}\`. The code of \`${exp.variants[0]}\` is deleted, with its texts and tests.`,
    );
  const why = {
    better: "",
    worse: "The new design did worse",
    no_difference: "No clear difference",
    guardrail: "The new design won its goal but harmed the guardrail",
  }[verdict.reason];
  return make(
    "remove a test",
    `${why}: ${range}. Today's design stays.`,
    remove,
  );
}

export function planWeek(input: {
  rows: Readout;
  experiments: readonly Experiment[];
  ideas: Ideas;
  /** Titles of all iteration issues so far, open or closed. */
  pastTitles: readonly string[];
  today: string;
}): Plan {
  const { rows, experiments, ideas, pastTitles, today } = input;
  const running = experiments.find((e) => e.status === "running");
  if (running) return testIssue(running, rows, today);

  const { people, steps } = funnel(rows, today);
  const known = steps.flatMap((s) =>
    s.rate === null ? [] : [{ ...s, rate: s.rate }],
  );
  const [weakest] = known.sort((a, b) => a.rate / a.target - b.rate / b.target);
  if (!weakest)
    return { issue: null, note: "Too few people to show. Nothing to build." };

  const table = steps
    .map(
      (s) =>
        `| ${s.label} | ${s.rate === null ? "too few to show" : percent(s.rate)} |`,
    )
    .join("\n");
  const numbers = `People who agreed to share usage counts, last 8 full weeks:\n\n| Of those who got there | Share |\n|---|---|\n${table}\n`;

  const isNew = (id: string) => !pastTitles.some((t) => t.includes(`[${id}]`));
  const idea = ideas.find((i) => i.step === weakest.step && isNew(i.id));
  if (!idea)
    return {
      issue: {
        title: `Iteration: find new ideas for "${weakest.label}" [ideas-${weakest.step}-${today}]`,
        body: `The weakest step is still "${weakest.label}", and every idea for it has been tried.\n\n${numbers}\n### To do\n\n- [ ] Three new ideas for step \`${weakest.step}\` in \`config/iteration-ideas.json\`, each from something seen in the app, the earlier results or user feedback.\n${RULES}`,
      },
      note: `Ideas for ${weakest.step} are used up.`,
    };

  // 10 points while there are few people, 5 later. Rare goals get a gain that fits them.
  const gain = Math.min(
    people >= 2_000 ? 0.05 : 0.1,
    Math.max(weakest.rate, 0.02),
  );
  const testable =
    people >= 200 &&
    weakest.rate > 0 &&
    weakest.rate + gain < 1 &&
    peoplePerGroup(weakest.rate, gain) * 2 <= weakest.base;
  const how = testable
    ? `**How:** as an A/B test.\n\n- [ ] A test in \`packages/core/src/experiments.ts\`, status \`running\`: today's design first, main goal for step \`${weakest.step}\`, a guardrail, \`baseline: ${weakest.rate.toFixed(2)}\`, \`minGain: ${gain.toFixed(2)}\`.\n- [ ] The screen asks \`useVariant\` and shows both designs correctly; both are covered by component tests and axe.`
    : `**How:** for everyone, because there are too few people for a test. The next weeks show whether the share moves; that is a hint, not proof.\n\n- [ ] The change is live for everyone and covered by component tests and axe.`;
  return {
    issue: {
      title: `Iteration: ${idea.title} [${idea.id}]`,
      body: `The weakest step right now: only ${percent(weakest.rate)} ${weakest.label}.\n\n${numbers}\n**Change:** ${idea.change}\n\n**Why it might help:** ${idea.why}\n\n${how}\n${RULES}`,
    },
    note: `Weakest step: ${weakest.step}. Next idea: ${idea.id}.`,
  };
}
