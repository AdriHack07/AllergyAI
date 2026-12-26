import {
  HIGH_POLLEN,
  HIGH_FINE_DUST,
  HIGH_OZONE,
  POOR_AQI,
  type WeatherRule,
} from "./features.js";
import type { RoundedCoords } from "./location.js";
import {
  POLLEN_TYPES,
  type ContextSnapshot,
  type DayRecord,
  type DayValues,
  type Episode,
} from "./schemas.js";

/**
 * AAI-151 what the air was like over a whole day. The analysis compares days, because the
 * hour of an entry misleads: mornings are colder and damper than the evenings on which
 * people tend to tap "Fine", whatever is behind their symptoms.
 */
const NO_VALUES: DayValues = {
  temperature_mean_c: null,
  temperature_max_c: null,
  humidity_mean_pct: null,
  wind_max_kmh: null,
  precipitation_sum_mm: null,
  european_aqi_max: null,
  pollen_mean_grains_m3: null,
};

/** The day of an entry; an entry that only knows its own hour stands for its day. */
export function valuesOf(context: ContextSnapshot | null): DayValues {
  if (context?.status !== "ok") return NO_VALUES;
  if (context.day) return context.day;
  return {
    temperature_mean_c: context.temperature_c,
    temperature_max_c: context.temperature_c,
    humidity_mean_pct: context.humidity_pct,
    wind_max_kmh: context.wind_kmh,
    precipitation_sum_mm: context.precipitation_mm,
    european_aqi_max: context.european_aqi,
    pollen_mean_grains_m3:
      (context.pollen_status ?? "ok") === "ok"
        ? context.pollen_grains_m3
        : null,
  };
}

/** From which value a day counts as having the factor, or up to which for "cold". */
const WEATHER: Record<
  WeatherRule,
  {
    of: keyof Omit<DayValues, "pollen_mean_grains_m3">;
    from?: number;
    to?: number;
  }
> = {
  humidity_high: { of: "humidity_mean_pct", from: 80 },
  cold: { of: "temperature_mean_c", to: 5 },
  hot: { of: "temperature_max_c", from: 30 },
  wind_strong: { of: "wind_max_kmh", from: 30 },
  rain: { of: "precipitation_sum_mm", from: 1 },
};

const AIR = {
  aqi_poor: { of: "european_aqi_max", from: POOR_AQI },
  fine_dust: { of: "pm2_5_mean_ugm3", from: HIGH_FINE_DUST },
  ozone: { of: "ozone_max_ugm3", from: HIGH_OZONE },
} as const;

/** Every factor that is measured rather than logged. */
export const MEASURED: readonly {
  triggerId: string;
  category: "pollen" | "air_quality" | "weather";
}[] = [
  ...POLLEN_TYPES.map((p) => ({
    triggerId: `pollen.${p}`,
    category: "pollen" as const,
  })),
  ...Object.keys(AIR).map((a) => ({
    triggerId: `air_quality.${a}`,
    category: "air_quality" as const,
  })),
  ...Object.keys(WEATHER).map((w) => ({
    triggerId: `weather.${w}`,
    category: "weather" as const,
  })),
];

/** Whether the day had this measured factor; null when it can't tell. */
export function hadFactor(day: DayValues, triggerId: string): boolean | null {
  const [kind, name = ""] = triggerId.split(".", 2);
  if (kind === "pollen") {
    const type = POLLEN_TYPES.find((p) => p === name);
    return type && day.pollen_mean_grains_m3
      ? day.pollen_mean_grains_m3[type] >= HIGH_POLLEN[type]
      : null;
  }
  if (kind === "air_quality") {
    const { of, from } = AIR[name as keyof typeof AIR];
    const value = day[of] ?? null;
    return value === null ? null : value >= from;
  }
  if (kind !== "weather") return null;
  const { of, from = -Infinity, to = Infinity } = WEATHER[name as WeatherRule];
  const value = day[of] ?? null;
  return value === null ? null : value >= from && value <= to;
}

/** Entries this far from home (about 30 km) had other air. */
const HOME_DEGREES = 0.3;

export interface HomeDays {
  home: RoundedCoords;
  days: readonly DayRecord[];
  source: string;
  attribution: string;
}

/**
 * Gives entries at home (or without a place) the values of their whole day. Also fills in
 * entries whose lookup failed, such as those made offline. Display only: nothing is stored.
 */
export function withHomeDays<
  T extends Pick<Episode, "context" | "location" | "timezone">,
>(
  entries: readonly T[],
  known: HomeDays | null,
  dayOf: (entry: T) => string,
): T[] {
  if (!known) return [...entries];
  const byDate = new Map(known.days.map((d) => [d.date, d.values]));
  return entries.map((entry) => {
    const day = byDate.get(dayOf(entry));
    const { location, context } = entry;
    const away =
      location !== null &&
      (Math.abs(location.lat - known.home.lat) > HOME_DEGREES ||
        Math.abs(location.lon - known.home.lon) > HOME_DEGREES);
    if (!day || away) return entry;
    if (context?.status === "ok")
      return { ...entry, context: { ...context, day } };
    return {
      ...entry,
      context: dayContext(day, known.source, known.attribution),
    };
  });
}

/** A snapshot that knows a day but no hour. */
export const dayContext = (
  day: DayValues,
  source = "home",
  attribution = "home",
): ContextSnapshot => ({
  status: "ok",
  temperature_c: null,
  humidity_pct: null,
  wind_kmh: null,
  precipitation_mm: null,
  pressure_hpa: null,
  pollen_grains_m3: null,
  pollen_status: day.pollen_mean_grains_m3 ? "ok" : "unavailable",
  european_aqi: null,
  day,
  source,
  attribution,
});
