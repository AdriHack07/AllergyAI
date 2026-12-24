import { roundLocation } from "./location.js";
import type { CheckIn, ContextSnapshot, Episode, Exposure } from "./schemas.js";

/**
 * AAI-034 demo data: about 30 episodes over the 60 days before `end`, shaped like a birch
 * season in Vienna, with recorded-style context. Deterministic (no randomness), free of
 * red flags, and only for local review and the demo build. Never real user data.
 */
export const DEMO_EPISODE_COUNT = 30;
export const DEMO_ATTRIBUTION =
  "Weather data by Open-Meteo.com; CAMS ENSEMBLE (demo values)";

export type DemoEpisode = Omit<Episode, "id"> & {
  /** Stable key per demo episode, used for idempotent seeding. */
  demo_key: string;
};

const SYMPTOM_SETS = [
  ["sneezing", "itchy_eyes"],
  ["sneezing", "runny_nose"],
  ["itchy_eyes", "watery_eyes"],
  ["blocked_nose"],
  ["sneezing", "runny_nose", "itchy_eyes"],
  ["cough"],
  ["itchy_skin"],
  ["headache", "blocked_nose"],
] as const;

const EXPOSURES: readonly (readonly Exposure[])[] = [
  [],
  [{ category: "outdoors", item: "park" }],
  [],
  [{ category: "household", item: "dusting" }],
  [{ category: "activity", item: "cycling" }],
  [],
  [{ category: "animal", item: "cat" }],
];

/** Deterministic 0..1 sequence (no Math.random: same output every run). */
const wave = (i: number, k: number) =>
  (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
const frac = (i: number, k: number) => Math.abs(wave(i, k));

const DEMO_DAYS = 60;

/** Recorded-style values for one moment of the demo season. */
function demoContext(
  i: number,
  dayOffset: number,
  at: Date,
  /** Fine days fall on the season's quieter days. */
  quiet = 1,
): ContextSnapshot {
  // Birch peaks in the middle of the period.
  const season = Math.sin((Math.PI * (DEMO_DAYS - dayOffset)) / DEMO_DAYS);
  const birch = Math.round(
    quiet * Math.max(0, season * 450 - 40 + frac(i, 3) * 120),
  );
  const humidity = Math.round(40 + frac(i, 4) * 50);
  const aqi = Math.round(15 + frac(i, 5) * 55);
  return {
    status: "ok",
    temperature_c: Math.round(6 + season * 12 + frac(i, 6) * 4),
    humidity_pct: humidity,
    wind_kmh: Math.round(frac(i, 7) * 30),
    precipitation_mm: frac(i, 8) > 0.75 ? Math.round(frac(i, 9) * 80) / 10 : 0,
    pressure_hpa: Math.round(1005 + frac(i, 10) * 20),
    pollen_grains_m3: {
      alder: Math.round(frac(i, 11) * 30),
      birch,
      grass: Math.round(frac(i, 12) * 20),
      mugwort: 0,
      olive: 0,
      ragweed: 0,
    },
    pollen_status: "ok",
    european_aqi: aqi,
    source: "demo",
    attribution: DEMO_ATTRIBUTION,
    fetched_at: at.toISOString(),
    provider_version: "demo-1",
  };
}

const VIENNA = roundLocation({ lat: 48.21, lon: 16.37 });

export function demoEpisodes(
  end: Date,
  count = DEMO_EPISODE_COUNT,
): DemoEpisode[] {
  const days = DEMO_DAYS;
  return Array.from({ length: count }, (_, i) => {
    const dayOffset = Math.round(
      ((count - 1 - i) / Math.max(1, count - 1)) * days,
    );
    const hour = 7 + Math.floor(frac(i, 1) * 12);
    const start = new Date(end.getTime() - dayOffset * 86_400_000);
    start.setUTCHours(hour, Math.floor(frac(i, 2) * 4) * 15, 0, 0);
    // Never in the future: move to the day before if needed.
    if (start.getTime() > end.getTime())
      start.setUTCDate(start.getUTCDate() - 1);
    const context = demoContext(i, dayOffset, start);
    const birch =
      context.status === "ok" ? (context.pollen_grains_m3?.birch ?? 0) : 0;
    const severity =
      birch >= 200
        ? 2
        : birch >= 80
          ? 1 + Math.round(frac(i, 13))
          : Math.round(frac(i, 14));
    return {
      demo_key: `demo-${String(i + 1).padStart(2, "0")}`,
      started_at: start.toISOString(),
      timezone: "Europe/Vienna",
      // 0 is a fine day, which is a check-in, not an episode.
      severity: Math.min(2, Math.max(1, severity)),
      duration_minutes: 30 + Math.floor(frac(i, 15) * 8) * 15,
      onset_to_peak_minutes: null,
      symptoms: [...(SYMPTOM_SETS[i % SYMPTOM_SETS.length] ?? ["sneezing"])],
      exposures: [...(EXPOSURES[i % EXPOSURES.length] ?? [])],
      notes: "",
      location: { ...VIENNA, source: "manual_place" },
      context,
    };
  });
}

export type DemoCheckIn = Omit<CheckIn, "id">;

/** Twelve fine days between the demo episodes, so Analysis has something to compare. */
export function demoCheckIns(end: Date): DemoCheckIn[] {
  const taken = new Set(
    demoEpisodes(end).map((e) => e.started_at.slice(0, 10)),
  );
  const out: DemoCheckIn[] = [];
  for (let offset = 1; offset < DEMO_DAYS && out.length < 12; offset += 4) {
    const at = new Date(end.getTime() - offset * 86_400_000);
    at.setUTCHours(17, 0, 0, 0);
    // The nearest day before without an episode.
    while (taken.has(at.toISOString().slice(0, 10)))
      at.setUTCDate(at.getUTCDate() - 1);
    const day = Math.round((end.getTime() - at.getTime()) / 86_400_000);
    taken.add(at.toISOString().slice(0, 10));
    out.push({
      checked_at: at.toISOString(),
      timezone: "Europe/Vienna",
      exposures: [],
      location: { ...VIENNA, source: "home" },
      context: demoContext(
        100 + offset,
        day,
        at,
        out.length % 4 === 1 ? 1 : 0.2,
      ),
    });
  }
  return out;
}
