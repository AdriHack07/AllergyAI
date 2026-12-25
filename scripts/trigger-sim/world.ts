import {
  COLD,
  MEDICINE,
  POLLEN_TYPES,
  roundLocation,
  type CheckIn,
  type ContextSnapshot,
  type DayRecord,
  type DayValues,
  type Episode,
  type Exposure,
} from "core";

/**
 * AAI-150 simulated diaries with known triggers, to measure the on-phone analysis.
 * Everything here is made up: a Vienna-like year, people whose triggers we choose, and how
 * unevenly they log. Seeded, so every run gives the same diaries. Not clinical data.
 */
export type Rng = () => number;

/** mulberry32: small, seeded, good enough for a simulation. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
const normal = (r: Rng) =>
  Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

type PollenType = (typeof POLLEN_TYPES)[number];

/** Day of year of the peak, width in days and daily mean at the peak (grains/m³). */
const SEASONS: Record<PollenType, [day: number, width: number, peak: number]> =
  {
    alder: [62, 12, 150],
    birch: [105, 10, 500],
    grass: [157, 22, 100],
    mugwort: [222, 14, 70],
    olive: [160, 15, 1],
    ragweed: [245, 12, 60],
  };

export interface Day {
  /** Midnight UTC; the simulated person lives in UTC. */
  start: number;
  pollen: Record<PollenType, number>;
  temperature: number;
  humidity: number;
  wind: number;
  rain: number;
  aqi: number;
  fineDust: number;
  ozone: number;
  outdoors: boolean;
  animals: boolean;
  food: boolean;
  cleaning_products: boolean;
  new_cosmetics: boolean;
}

export interface Person {
  /** What really sets this person off, as the app's trigger ids. */
  triggers: readonly string[];
  /** Lives with a pet, so animals are around nearly every day. */
  petOwner?: boolean;
  /** Chance of a bad day from things no app can see. */
  background: number;
  /** A stretch of days [from, to) in which that chance is `background` + 0.5: a virus, stress. */
  badSpell?: readonly [from: number, to: number];
  /** Logs on this share of bad and of fine days. */
  logsBad: number;
  logsFine: number;
  /** Says what was around on this share of episodes and of fine check-ins. */
  notesBad: number;
  notesFine: number;
  /** Reacts to the pollen of three days, not of one. */
  reactsLate?: boolean;
  /** Marks this share of the days with a cold (also of a bad spell). */
  marksCold?: number;
  /** Takes medicine on this share of days on which it would help; it hides 7 of 10 reactions. */
  medicine?: number;
  /** Marks this share of the days with medicine. */
  marksMedicine?: number;
}

const DAY_MS = 86_400_000;

export function makeDays(
  r: Rng,
  startDay: number,
  count: number,
  /** Its own dice, so that air added later doesn't change the rest of a diary. */
  air: Rng = rng(startDay),
): Day[] {
  let dust = normal(air);
  let sun = normal(air);
  const shift = normal(r) * 5;
  const drift: Record<string, number> = {};
  const wander = (key: string, keep: number) =>
    (drift[key] =
      keep * (drift[key] ?? normal(r)) + Math.sqrt(1 - keep ** 2) * normal(r));
  let raining = false;
  return Array.from({ length: count }, (_, i) => {
    const doy = (startDay + i) % 365;
    raining = r() < (raining ? 0.5 : 0.22);
    const warm = wander("temperature", 0.8);
    const temperature =
      11 -
      10.5 * Math.cos((2 * Math.PI * (doy - 20)) / 365) +
      warm * 4 -
      (raining ? 2 : 0);
    const pollen = Object.fromEntries(
      POLLEN_TYPES.map((type) => {
        const [day, width, peak] = SEASONS[type];
        const season = Math.exp(-((doy - day - shift) ** 2) / (2 * width ** 2));
        // Warm dry days carry more pollen, rain washes it out.
        const noise = Math.exp(0.6 * wander(type, 0.5) + 0.25 * warm - 0.2);
        return [type, peak * season * noise * (raining ? 0.35 : 1)];
      }),
    ) as Record<PollenType, number>;
    const winter = Math.cos((2 * Math.PI * (doy - 20)) / 365);
    dust = 0.7 * dust + Math.sqrt(1 - 0.7 ** 2) * normal(air);
    sun = 0.5 * sun + Math.sqrt(1 - 0.5 ** 2) * normal(air);
    return {
      start: Date.UTC(2026, 0, 1) + (startDay + i) * DAY_MS,
      pollen,
      temperature,
      humidity: Math.min(
        98,
        Math.max(
          25,
          64 + 9 * winter + (raining ? 14 : 0) + 8 * wander("hum", 0.5),
        ),
      ),
      wind: Math.max(1, 13 + 7 * wander("wind", 0.4)),
      rain: raining ? 1 + r() * 8 : 0,
      aqi: Math.max(8, 38 + 6 * winter + 12 * wander("aqi", 0.6)),
      // More in winter and in dry air; ozone needs warm, bright days.
      fineDust: Math.exp(
        2.3 + 0.35 * winter + 0.5 * dust - (raining ? 0.4 : 0),
      ),
      ozone: Math.max(
        10,
        85 - 28 * winter + 9 * warm + 10 * sun - (raining ? 15 : 0),
      ),
      outdoors: r() < 0.5 + (warm > 0 ? 0.15 : 0) - (raining ? 0.25 : 0),
      animals: false,
      food: r() < 0.3,
      cleaning_products: r() < 0.2,
      new_cosmetics: r() < 0.04,
    };
  });
}

/** What the weather service would say about the whole day. */
export const valuesOfDay = (day: Day): DayValues => ({
  temperature_mean_c: day.temperature,
  temperature_max_c: day.temperature + 5,
  humidity_mean_pct: day.humidity,
  wind_max_kmh: day.wind * 1.3,
  precipitation_sum_mm: day.rain,
  european_aqi_max: day.aqi,
  pm2_5_mean_ugm3: day.fineDust,
  ozone_max_ugm3: day.ozone,
  pollen_mean_grains_m3: day.pollen,
});

/** What it would say about one hour. */
function contextAt(day: Day, hour: number): ContextSnapshot {
  const sun = Math.sin(((hour - 9) / 24) * 2 * Math.PI);
  const midday = 0.5 + 1.1 * Math.exp(-((hour - 13) ** 2) / 24);
  const rainNow = day.rain > 0 && Math.floor(day.rain * 97 + hour) % 3 === 0;
  return {
    status: "ok",
    temperature_c: day.temperature + 5 * sun,
    humidity_pct: Math.min(100, Math.max(15, day.humidity - 15 * sun)),
    wind_kmh: day.wind * (1 + 0.3 * sun),
    precipitation_mm: rainNow ? day.rain / 4 : 0,
    pressure_hpa: 1013,
    pollen_grains_m3: Object.fromEntries(
      POLLEN_TYPES.map((p) => [p, day.pollen[p] * midday]),
    ) as Record<PollenType, number>,
    pollen_status: "ok",
    european_aqi: day.aqi,
    source: "simulated",
    attribution: "simulated",
  };
}

/** Grains/m³ a day on which a sensitive person reacts about half the time. */
const REACTS_AT: Record<PollenType, number> = {
  alder: 60,
  birch: 60,
  grass: 30,
  mugwort: 25,
  olive: 60,
  ragweed: 15,
};
const EFFECT = 0.85;

/** Chance that this trigger alone makes the day a bad one. */
function strength(trigger: string, day: Day, recent: readonly Day[]): number {
  const [kind, name = ""] = trigger.split(".", 2);
  if (kind === "pollen") {
    const type = name as PollenType;
    const grains =
      recent.reduce((sum, d) => sum + d.pollen[type], 0) / recent.length;
    const level = (grains / REACTS_AT[type]) * (day.outdoors ? 1.4 : 0.8);
    return (EFFECT * level ** 1.5) / (1 + level ** 1.5);
  }
  if (trigger === "weather.cold") return day.temperature <= 5 ? 0.6 : 0;
  if (trigger === "air_quality.fine_dust") return day.fineDust >= 15 ? 0.6 : 0;
  if (trigger === "air_quality.ozone") return day.ozone >= 120 ? 0.6 : 0;
  if (trigger === "air_quality.aqi_poor") return day.aqi >= 55 ? 0.6 : 0;
  if (trigger === "animal.animals") return day.animals ? 0.7 : 0;
  if (trigger === "household.cleaning_products")
    return day.cleaning_products ? 0.7 : 0;
  throw new Error(`no such trigger: ${trigger}`);
}

const EXPOSURES = [
  ["food", "food"],
  ["animals", "animal"],
  ["outdoors", "outdoors"],
  ["cleaning_products", "household"],
  ["new_cosmetics", "cosmetics"],
] as const satisfies readonly [keyof Day, Exposure["category"]][];

export const HOME = roundLocation({ lat: 48.21, lon: 16.37 });

export interface Diary {
  days: DayRecord[];
  episodes: Episode[];
  checkIns: CheckIn[];
  /** The moment the person opens Analysis. */
  now: Date;
}

/** One person's diary over `count` days starting on day `startDay` of the year. */
export function simulate(
  seed: number,
  person: Person,
  startDay: number,
  count: number,
): Diary {
  const r = rng(seed);
  // Its own dice, so that a new habit doesn't change the rest of the diary.
  const extra = rng(seed + 1);
  const days = makeDays(r, startDay, count, rng(seed + 2));
  const episodes: Episode[] = [];
  const checkIns: CheckIn[] = [];
  let coldLeft = 0;
  // People log in streaks: a missed day makes the next one likelier to be missed.
  let away = false;
  days.forEach((day, i) => {
    day.animals = r() < (person.petOwner ? 0.93 : 0.2);
    if (coldLeft === 0 && r() < 0.012) coldLeft = 5;
    const cold = coldLeft > 0;
    if (cold) coldLeft -= 1;
    const spell =
      person.badSpell !== undefined &&
      i >= person.badSpell[0] &&
      i < person.badSpell[1];
    const recent = person.reactsLate
      ? days.slice(Math.max(0, i - 2), i + 1)
      : [day];
    const reaction =
      1 -
      person.triggers.reduce((p, t) => p * (1 - strength(t, day, recent)), 1);
    // People take something when the reaction, or anything else, would be felt.
    const felt = 1 - (1 - reaction) * (spell ? 0.4 : 1) * (cold ? 0.3 : 1);
    const medicine = extra() < (person.medicine ?? 0) * felt;
    const well =
      (1 - person.background - (spell ? 0.5 : 0)) *
      (cold ? 0.3 : 1) *
      (1 - reaction * (medicine ? 0.3 : 1));
    const bad = r() > well;
    const marks = [
      ...((cold || spell) && extra() < (person.marksCold ?? 0) ? [COLD] : []),
      ...(medicine && extra() < (person.marksMedicine ?? 0) ? [MEDICINE] : []),
    ];
    away = r() < (away ? 0.6 : 0.08);
    const logs = r() < (bad ? person.logsBad : person.logsFine) && !away;
    if (!logs) return;
    // Noses are worst in the morning; "Fine" is mostly an evening tap.
    const hour = Math.round(
      bad && r() < 0.6 ? 7 + r() * 4 : bad ? 11 + r() * 11 : 12 + r() * 10,
    );
    const at = new Date(day.start + hour * 3_600_000).toISOString();
    const noted = r() < (bad ? person.notesBad : person.notesFine);
    const exposures: Exposure[] = noted
      ? EXPOSURES.filter(([key]) => day[key] && r() < 0.9).map(
          ([item, category]) => ({ category, item }),
        )
      : [];
    const shared = {
      timezone: "UTC",
      exposures: [...exposures, ...marks],
      ...(noted ? { exposures_noted: true } : {}),
      location: { ...HOME, source: "home" as const },
      context: contextAt(day, hour),
    };
    if (!bad) {
      checkIns.push({ id: `c${String(i)}`, checked_at: at, ...shared });
      return;
    }
    // Some bad days get a second entry.
    for (const again of r() < 0.2 ? [0, 1] : [0])
      episodes.push({
        id: `e${String(i)}-${String(again)}`,
        started_at: new Date(Date.parse(at) + again * 3_600_000).toISOString(),
        // Stronger reactions feel worse; everything else is mostly mild.
        severity: Math.min(
          3,
          Math.max(1, Math.round(0.4 + 2 * r() + 1.4 * reaction)),
        ),
        duration_minutes: null,
        onset_to_peak_minutes: null,
        symptoms: ["sneezing"],
        notes: "",
        ...shared,
      });
  });
  const last = days[days.length - 1];
  return {
    days: days.map((day) => ({
      date: new Date(day.start).toISOString().slice(0, 10),
      values: valuesOfDay(day),
    })),
    episodes,
    checkIns,
    now: new Date((last?.start ?? 0) + DAY_MS - 1),
  };
}
