import { topSymptoms, type Episode } from "core";
import type { StoredEpisode } from "../../backend";
import type { Level } from "../../components/Face";
import { dayLevel, type Entry } from "../history/calendar";

/** The first goal: this many days with an entry, not in a row, so a gap costs nothing (D62). */
export const FIRST_DAYS = 5;

export interface FirstDay {
  key: string;
  level: Level;
}

/** The first days with an entry, oldest first, at most `FIRST_DAYS`. */
export function firstDaysOf(days: ReadonlyMap<string, Entry[]>): FirstDay[] {
  return [...days.keys()]
    .sort()
    .slice(0, FIRST_DAYS)
    .map((key) => ({ key, level: dayLevel(days.get(key)) ?? 0 }));
}

export interface LookBack {
  fine: number;
  symptoms: number;
  /** The symptom on the most of these days. */
  most: { code: Episode["symptoms"][number]; days: number } | null;
}

/**
 * What the first days say about themselves. Only what the person entered: no pollen, weather
 * or surroundings, because five days can't point to a trigger and the free version shows none.
 */
export function lookBack(days: ReadonlyMap<string, Entry[]>): LookBack {
  const first = firstDaysOf(days);
  // One set of symptoms per day, so three logs of a cough on one day count once.
  const perDay = first.map(({ key }) => ({
    symptoms: [
      ...new Set(
        (days.get(key) ?? []).flatMap((e): StoredEpisode["symptoms"] =>
          e.kind === "episode" ? e.episode.symptoms : [],
        ),
      ),
    ],
  }));
  const [code] = topSymptoms(perDay, 1);
  const symptoms = first.filter(
    ({ key }) => days.get(key)?.some((e) => e.kind === "episode") ?? false,
  ).length;
  return {
    fine: first.length - symptoms,
    symptoms,
    most:
      code === undefined
        ? null
        : {
            code,
            days: perDay.filter((d) => d.symptoms.includes(code)).length,
          },
  };
}
