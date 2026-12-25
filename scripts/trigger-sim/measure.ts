import { analyse, withHomeDays, type Analysis, type HomeDays } from "core";
import { LOGGERS, SCENARIOS, type Logger, type Scenario } from "./scenarios.js";
import { HOME, simulate, type Diary, type Person } from "./world.js";

export type Analyse = (diary: Diary, weeks: number) => Analysis;

const dayOf = (iso: string) => iso.slice(0, 10);

/** Only what the entries themselves recorded, for example without a home address. */
export const entriesOnly: Analyse = (d, weeks) =>
  analyse({ ...d, weeks, dayOf });

/** As in the app: with the air at home on every day. */
export const current: Analyse = (d, weeks) => {
  const home: HomeDays = {
    home: HOME,
    days: d.days,
    source: "simulated",
    attribution: "simulated",
  };
  return analyse({
    episodes: withHomeDays(d.episodes, home, (e) => dayOf(e.started_at)),
    checkIns: withHomeDays(d.checkIns, home, (c) => dayOf(c.checked_at)),
    homeDays: d.days,
    now: d.now,
    weeks,
    dayOf,
  });
};

export interface Score {
  scenario: string;
  /** Diaries where a real trigger was named; null when there is none to find. */
  found: number | null;
  /** Diaries that named something that isn't behind the symptoms. */
  wrong: number;
  /** The same, at "moderate". */
  wrongModerate: number;
  /** Of the diaries that named something, those with a real trigger at the top. */
  topRight: number | null;
  episodes: number;
  fineDays: number;
}

/** Being outdoors does add to a pollen reaction, so naming it then is not wrong. */
const excused = (triggers: readonly string[], id: string) =>
  id === "activity.outdoors" && triggers.some((t) => t.startsWith("pollen."));

export function score(
  scenario: Scenario,
  logger: Logger,
  weeks: number,
  runs: number,
  run: Analyse = current,
  over: Partial<Person> = {},
  /** Another first seed gives other diaries, to check a rule on ones it wasn't tuned on. */
  firstSeed = 0,
): Score {
  const truth = scenario.person.triggers;
  let found = 0;
  let wrong = 0;
  let wrongModerate = 0;
  let named = 0;
  let top = 0;
  let episodes = 0;
  let fineDays = 0;
  for (let i = 0; i < runs; i++) {
    const diary = simulate(
      firstSeed + i * 7919 + 13,
      { ...scenario.person, ...LOGGERS[logger], ...over },
      scenario.startDay,
      weeks * 7,
    );
    const result = run(diary, weeks);
    const shown = result.factors.filter((f) => f.band !== "insufficient");
    const bad = shown.filter(
      (f) => !truth.includes(f.triggerId) && !excused(truth, f.triggerId),
    );
    if (shown.some((f) => truth.includes(f.triggerId))) found += 1;
    if (bad.length > 0) wrong += 1;
    if (bad.some((f) => f.band === "moderate")) wrongModerate += 1;
    if (shown[0]) {
      named += 1;
      if (truth.includes(shown[0].triggerId)) top += 1;
    }
    episodes += result.episodes.length;
    fineDays += result.fineDays;
  }
  return {
    scenario: scenario.name,
    found: truth.length === 0 ? null : found / runs,
    wrong: wrong / runs,
    wrongModerate: wrongModerate / runs,
    topRight: truth.length === 0 || named === 0 ? null : top / named,
    episodes: episodes / runs,
    fineDays: fineDays / runs,
  };
}

export const scoreAll = (
  logger: Logger,
  weeks: number,
  runs: number,
  run?: Analyse,
  firstSeed?: number,
) =>
  SCENARIOS.map((s) =>
    score(s, logger, weeks, runs, run, undefined, firstSeed),
  );

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
export function average(scores: readonly Score[]) {
  const some = (pick: (s: Score) => number | null) =>
    mean(scores.map(pick).filter((x) => x !== null));
  return {
    found: some((s) => s.found),
    wrong: some((s) => s.wrong),
    wrongModerate: some((s) => s.wrongModerate),
    topRight: some((s) => s.topRight),
  };
}
