import { HIGH_POLLEN, POOR_AQI } from "./features.js";
import type { Episode, POLLEN_TYPES } from "./schemas.js";

type PollenType = (typeof POLLEN_TYPES)[number];
type SymptomCode = string;

/**
 * AAI-031 trend aggregations for the Trends screen. Pure and descriptive: they count what
 * happened together and never say why.
 */
const WEEK_MS = 7 * 86_400_000;

export interface WeekCount {
  /** Monday 00:00 UTC of the week (ISO). */
  weekStart: string;
  count: number;
}

/** Monday 00:00 UTC of the week containing `date`. */
export function weekStartUtc(date: Date): Date {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const offset = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - offset * 86_400_000);
}

/** Episodes per week for the last `weeks` weeks up to `now` (oldest first), optionally one symptom. */
export function weeklyCounts(
  episodes: readonly Pick<Episode, "started_at" | "symptoms">[],
  now: Date,
  weeks = 8,
  symptom: SymptomCode | null = null,
): WeekCount[] {
  const last = weekStartUtc(now).getTime();
  const buckets = Array.from({ length: weeks }, (_, i) => ({
    weekStart: new Date(last - (weeks - 1 - i) * WEEK_MS).toISOString(),
    count: 0,
  }));
  for (const e of episodes) {
    if (symptom && !e.symptoms.includes(symptom)) continue;
    const start = weekStartUtc(new Date(e.started_at)).getTime();
    const i = weeks - 1 - Math.round((last - start) / WEEK_MS);
    const bucket = buckets[i];
    if (bucket) bucket.count += 1;
  }
  return buckets;
}

/** Average of a measured value per week, aligned with `weeklyCounts`; null without data. */
export function weeklyAverage(
  entries: readonly { at: string; context: Episode["context"] }[],
  variable: TrendVariable,
  now: Date,
  weeks = 8,
): (number | null)[] {
  const last = weekStartUtc(now).getTime();
  const sums = Array.from({ length: weeks }, () => ({ n: 0, total: 0 }));
  for (const e of entries) {
    const value = valueOf(e, variable);
    if (value === null) continue;
    const start = weekStartUtc(new Date(e.at)).getTime();
    const bucket = sums[weeks - 1 - Math.round((last - start) / WEEK_MS)];
    if (!bucket) continue;
    bucket.n += 1;
    bucket.total += value;
  }
  return sums.map((s) => (s.n === 0 ? null : Math.round(s.total / s.n)));
}

/** Symptoms by how often they were logged, most frequent first. */
export function topSymptoms(
  episodes: readonly Pick<Episode, "symptoms">[],
  limit = 4,
): SymptomCode[] {
  const counts = new Map<SymptomCode, number>();
  for (const e of episodes)
    for (const s of e.symptoms) counts.set(s, (counts.get(s) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([s]) => s);
}

export type TrendVariable =
  { kind: "pollen"; type: PollenType } | { kind: "humidity" } | { kind: "aqi" };

export type Level = "low" | "medium" | "high";

export interface LevelStat {
  level: Level;
  episodes: number;
  /** Mean severity 0–3, one decimal; null when no episodes. */
  meanSeverity: number | null;
}

export interface SeverityByContext {
  levels: LevelStat[];
  /** Episodes without this context value (not counted, never guessed). */
  withoutData: number;
}

function valueOf(e: Pick<Episode, "context">, v: TrendVariable): number | null {
  const c = e.context;
  if (c?.status !== "ok") return null;
  switch (v.kind) {
    case "pollen":
      return c.pollen_grains_m3 && (c.pollen_status ?? "ok") === "ok"
        ? c.pollen_grains_m3[v.type]
        : null;
    case "humidity":
      return c.humidity_pct;
    case "aqi":
      return c.european_aqi;
  }
}

/** Upper bounds of "low" and "medium"; anything at or above the second is "high". */
export function levelBounds(v: TrendVariable): [number, number] {
  switch (v.kind) {
    case "pollen":
      return [HIGH_POLLEN[v.type] / 2, HIGH_POLLEN[v.type]];
    case "humidity":
      return [50, 80];
    case "aqi":
      return [40, POOR_AQI];
  }
}

export function severityByContext(
  episodes: readonly Pick<Episode, "context" | "severity">[],
  variable: TrendVariable,
): SeverityByContext {
  const [low, high] = levelBounds(variable);
  const sums: Record<Level, { n: number; total: number }> = {
    low: { n: 0, total: 0 },
    medium: { n: 0, total: 0 },
    high: { n: 0, total: 0 },
  };
  let withoutData = 0;
  for (const e of episodes) {
    const value = valueOf(e, variable);
    if (value === null) {
      withoutData += 1;
      continue;
    }
    const level: Level = value < low ? "low" : value < high ? "medium" : "high";
    sums[level].n += 1;
    sums[level].total += e.severity;
  }
  const levels = (["low", "medium", "high"] as const).map((level) => ({
    level,
    episodes: sums[level].n,
    meanSeverity:
      sums[level].n === 0
        ? null
        : Math.round((sums[level].total / sums[level].n) * 10) / 10,
  }));
  return { levels, withoutData };
}
