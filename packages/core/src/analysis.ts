import {
  HIGH_POLLEN,
  POOR_AQI,
  triggersOf,
  WEATHER_RULES,
  type WeatherRule,
} from "./features.js";
import {
  POLLEN_TYPES,
  type CheckIn,
  type ConfidenceBand,
  type Episode,
  type TriggerCategory,
} from "./schemas.js";
import { weekStartUtc, type TrendVariable } from "./trends.js";

/**
 * AAI-074 comparison for the Analysis screen (docs/design/FLOW-V2.md §6): how often a
 * factor was there with an episode, and how often on days that felt fine. Pure counts;
 * nothing here says why.
 */
const DAY_MS = 86_400_000;

export const MIN_MATCHING = 3;
export const MIN_FINE_DAYS = 3;
export const MODERATE_MATCHING = 6;
export const MODERATE_SHARE = 0.6;

/** How often a factor was present, out of the entries that could tell. */
export interface Share {
  with: number;
  known: number;
}

export interface Factor {
  triggerId: string;
  category: TriggerCategory;
  episodes: Share;
  fineDays: Share;
  band: ConfidenceBand;
  /** Other factors present in the same episodes, most shared first. */
  overlaps: { triggerId: string; count: number }[];
}

export interface Analysis {
  /** Start and end of the window (UTC ISO). */
  window: { start: string; end: string };
  /** Episodes in the window that pass the symptom filter. */
  episodes: Episode[];
  /** Days with a check-in and no episode of any kind. */
  fineDays: number;
  factors: Factor[];
}

const rate = (s: Share) => (s.known === 0 ? 0 : s.with / s.known);

/** The confidence rules of FLOW-V2.md §6. There is no "high". */
export function factorBand(episodes: Share, fineDays: Share): ConfidenceBand {
  if (
    episodes.with < MIN_MATCHING ||
    fineDays.known < MIN_FINE_DAYS ||
    rate(episodes) <= rate(fineDays)
  )
    return "insufficient";
  return episodes.with >= MODERATE_MATCHING &&
    rate(episodes) >= MODERATE_SHARE &&
    rate(fineDays) < rate(episodes) / 2
    ? "moderate"
    : "low";
}

type Observed = Pick<Episode, "exposures" | "context">;

/** Whether an entry holds the data that could show this factor, present or not. */
function knows(e: Observed, triggerId: string): boolean {
  const [kind = "", name = ""] = triggerId.split(".", 2);
  const c = e.context?.status === "ok" ? e.context : null;
  if (kind === "pollen")
    return (
      c !== null &&
      c.pollen_grains_m3 !== null &&
      (c.pollen_status ?? "ok") === "ok"
    );
  if (kind === "air_quality") return c !== null && c.european_aqi !== null;
  if (kind === "weather")
    return c !== null && c[WEATHER_FIELD[name as WeatherRule]] !== null;
  // "Fine" is one tap and never asks what was around, so an empty list says nothing.
  return e.exposures.length > 0;
}

const WEATHER_FIELD = {
  humidity_high: "humidity_pct",
  cold: "temperature_c",
  hot: "temperature_c",
  wind_strong: "wind_kmh",
  rain: "precipitation_mm",
} as const satisfies Record<keyof typeof WEATHER_RULES, string>;

export interface AnalysisInput {
  episodes: readonly Episode[];
  checkIns: readonly CheckIn[];
  now: Date;
  weeks: number;
  /** Count only episodes with this symptom. */
  symptom?: string | null;
  /** Calendar day of an instant in a time zone ("YYYY-MM-DD"). */
  dayOf: (iso: string, timezone: string) => string;
}

export function analyse(input: AnalysisInput): Analysis {
  const end = input.now.getTime();
  // Whole weeks from Monday, so the total matches the weekly chart (weeklyCounts).
  const start =
    weekStartUtc(input.now).getTime() - (input.weeks - 1) * 7 * DAY_MS;
  const inWindow = (iso: string) => {
    const t = Date.parse(iso);
    return t >= start && t <= end;
  };
  const all = input.episodes.filter((e) => inWindow(e.started_at));
  const symptom = input.symptom ?? null;
  const episodes =
    symptom === null ? all : all.filter((e) => e.symptoms.includes(symptom));

  // A day with any episode wasn't a fine day, whatever the symptom filter says.
  const sickDays = new Set(
    input.episodes.map((e) => input.dayOf(e.started_at, e.timezone)),
  );
  const fine = new Map<string, CheckIn[]>();
  for (const c of input.checkIns) {
    if (!inWindow(c.checked_at)) continue;
    const day = input.dayOf(c.checked_at, c.timezone);
    if (!sickDays.has(day)) fine.set(day, [...(fine.get(day) ?? []), c]);
  }

  const seen = episodes.map((e) => ({ entry: e, triggers: triggersOf(e) }));
  const categories = new Map<string, TriggerCategory>();
  for (const s of seen)
    for (const [id, category] of s.triggers) categories.set(id, category);

  const factors = [...categories].map(([triggerId, category]): Factor => {
    const withIt = seen.filter((s) => s.triggers.has(triggerId));
    const logged = !["pollen", "air_quality", "weather"].includes(category);
    const inEpisodes: Share = {
      with: withIt.length,
      // The popup offers "Around you" on every episode, so none means not noted.
      known: logged
        ? episodes.length
        : episodes.filter((e) => knows(e, triggerId)).length,
    };
    const days = [...fine.values()].filter((checks) =>
      checks.some((c) => knows(c, triggerId)),
    );
    const onFineDays: Share = {
      with: days.filter((checks) =>
        checks.some((c) => triggersOf(c).has(triggerId)),
      ).length,
      known: days.length,
    };
    const overlaps = new Map<string, number>();
    for (const s of withIt)
      for (const other of s.triggers.keys())
        if (other !== triggerId)
          overlaps.set(other, (overlaps.get(other) ?? 0) + 1);
    return {
      triggerId,
      category,
      episodes: inEpisodes,
      fineDays: onFineDays,
      band: factorBand(inEpisodes, onFineDays),
      overlaps: [...overlaps]
        .map(([id, count]) => ({ triggerId: id, count }))
        .sort(
          (a, b) => b.count - a.count || a.triggerId.localeCompare(b.triggerId),
        ),
    };
  });
  const order: Record<ConfidenceBand, number> = {
    moderate: 0,
    low: 1,
    insufficient: 2,
  };
  factors.sort(
    (a, b) =>
      order[a.band] - order[b.band] ||
      b.episodes.with - a.episodes.with ||
      a.triggerId.localeCompare(b.triggerId),
  );
  return {
    window: {
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
    },
    episodes,
    fineDays: fine.size,
    factors,
  };
}

/** The measured value behind a factor, if it has low, medium and high levels. */
export function factorVariable(triggerId: string): TrendVariable | null {
  if (triggerId === "air_quality.aqi_poor") return { kind: "aqi" };
  if (triggerId === "weather.humidity_high") return { kind: "humidity" };
  const type = POLLEN_TYPES.find((p) => triggerId === `pollen.${p}`);
  return type ? { kind: "pollen", type } : null;
}

/** The pollen that came closest to (or furthest above) its "high" mark; birch if none. */
export function mainPollen(
  entries: readonly Pick<Episode, "context">[],
): (typeof POLLEN_TYPES)[number] {
  let best: { type: (typeof POLLEN_TYPES)[number]; ratio: number } = {
    type: "birch",
    ratio: 0,
  };
  for (const { context } of entries) {
    if (context?.status !== "ok" || !context.pollen_grains_m3) continue;
    for (const type of POLLEN_TYPES) {
      const ratio = context.pollen_grains_m3[type] / HIGH_POLLEN[type];
      if (ratio > best.ratio) best = { type, ratio };
    }
  }
  return best.type;
}

/** What "present" means for a measured factor, for the detail page's small print. */
export function factorThreshold(triggerId: string): number | null {
  const variable = factorVariable(triggerId);
  if (variable?.kind === "pollen") return HIGH_POLLEN[variable.type];
  if (variable?.kind === "aqi") return POOR_AQI;
  return null;
}
