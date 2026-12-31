import {
  analyse,
  demoCheckIns,
  demoEpisodes,
  weeklyAverage,
  weeklyCounts,
  type Analysis,
} from "core";
import { dayKeyIn } from "../history/calendar";
import type { Weeks } from "./texts";

/** Fixed, so the made-up birch season falls in spring and reads the same every day. */
const END = new Date("2026-05-08T18:00:00.000Z");
export const EXAMPLE_WEEKS: Weeks = 8;

/**
 * The sample analysis: made-up entries run through the same code as real ones, so it can't
 * promise more than the app does. It reads nothing the person has logged.
 */
export function exampleAnalysis(): {
  result: Analysis;
  weeks: { key: string; episodes: number; pollen: number | null }[];
} {
  const episodes = demoEpisodes(END).map(({ demo_key, ...e }) => ({
    ...e,
    id: demo_key,
  }));
  const checkIns = demoCheckIns(END).map((c, i) => ({
    ...c,
    id: `fine-${String(i)}`,
  }));
  const averages = weeklyAverage(
    [
      ...episodes.map((e) => ({ at: e.started_at, context: e.context })),
      ...checkIns.map((c) => ({ at: c.checked_at, context: c.context })),
    ],
    { kind: "pollen", type: "birch" },
    END,
    EXAMPLE_WEEKS,
  );
  return {
    result: analyse({
      episodes,
      checkIns,
      now: END,
      weeks: EXAMPLE_WEEKS,
      dayOf: dayKeyIn,
    }),
    weeks: weeklyCounts(episodes, END, EXAMPLE_WEEKS, null).map((w, i) => ({
      key: w.weekStart,
      episodes: w.count,
      pollen: averages[i] ?? null,
    })),
  };
}
