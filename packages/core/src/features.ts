import { canonicalJson, sha256Hex } from "./hash.js";
import {
  POLLEN_TYPES,
  type CheckIn,
  type ContextSnapshot,
  type Episode,
  type EvidenceRecord,
  type ExposureCategory,
  type TriggerCategory,
} from "./schemas.js";

/**
 * AAI-025 deterministic feature extraction. From episodes (with their context snapshots)
 * builds the EvidenceRecord the LLM may rank. Pure: same input in any order, same output
 * and same feature_hash. Thresholds are DECISIONS D15.
 */
export const FEATURE_VERSION = "features-1";
/** The deeper record for the AI report (AAI-172, deep-evidence.ts). */
export const DEEP_FEATURE_VERSION = "features-2";
export const DEFAULT_WINDOW_DAYS = 90;
export const NOTE_MAX_CHARS = 500;

/** Pollen counts (grains/m³) treated as "high" for a candidate. */
export const HIGH_POLLEN: Record<(typeof POLLEN_TYPES)[number], number> = {
  alder: 100,
  birch: 100,
  grass: 50,
  mugwort: 50,
  olive: 100,
  ragweed: 20,
};
/** European AQI: 60+ is "poor" or worse. */
export const POOR_AQI = 60;
/** Daily mean of PM2.5 (µg/m³): the daily guideline of the WHO. */
export const HIGH_FINE_DUST = 15;
/** Highest hour of ozone (µg/m³), at the EU's target value for eight hours. */
export const HIGH_OZONE = 120;
export const WEATHER_RULES = {
  humidity_high: (c: OkContext) => (c.humidity_pct ?? -1) >= 80,
  cold: (c: OkContext) => c.temperature_c !== null && c.temperature_c <= 5,
  hot: (c: OkContext) => c.temperature_c !== null && c.temperature_c >= 30,
  wind_strong: (c: OkContext) => (c.wind_kmh ?? -1) >= 30,
  rain: (c: OkContext) => (c.precipitation_mm ?? -1) >= 1,
} as const;
export type WeatherRule = keyof typeof WEATHER_RULES;

type OkContext = Extract<ContextSnapshot, { status: "ok" }>;

const EXPOSURE_TO_TRIGGER: Record<ExposureCategory, TriggerCategory> = {
  food: "food",
  animal: "animal",
  outdoors: "activity",
  household: "household",
  cosmetics: "household",
  activity: "activity",
  other: "other",
};

/** Symptom-free check-ins in the window before "symptom-free days" counts as known (D17). */
export const MIN_CHECK_INS = 3;

export interface FeatureInput {
  episodes: readonly Episode[];
  /** Symptom-free check-ins (AAI-044). Absent or empty: output is exactly as before. */
  checkIns?: readonly CheckIn[];
  locale: "en" | "de";
  /** End of the observation window (UTC ISO). */
  asOf: string;
  windowDays?: number;
}

export interface EvidenceWithNotes extends EvidenceRecord {
  /** User free text: data only, capped, never parsed into instructions. */
  episode_notes: { episode_id: string; text: string }[];
}

/** Lowercase ASCII slug for trigger ids ("Cashew nuts" -> "cashew_nuts"). */
export function slug(text: string): string {
  const s = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return s === "" ? "unspecified" : s;
}

const okContext = (e: Pick<Episode, "context">): OkContext | null =>
  e.context?.status === "ok" ? e.context : null;

/**
 * AAI-170 answers next to "what was around" that are no triggers themselves but change what a
 * day can say. With a cold, neither symptoms nor their absence point to anything. Allergy
 * medicine hides symptoms, so a day that felt fine with it doesn't clear what was around.
 */
export const COLD = { category: "other", item: "cold_or_flu" } as const;
export const MEDICINE = {
  category: "other",
  item: "allergy_medicine",
} as const;
const has = (item: string) => (e: Pick<Episode, "exposures">) =>
  e.exposures.some((x) => x.item === item);
export const hasCold = has(COLD.item);
export const tookMedicine = has(MEDICINE.item);

/** Candidate trigger ids present in one episode or check-in. */
export function triggersOf(
  e: Pick<Episode, "exposures" | "context">,
): Map<string, TriggerCategory> {
  const out = new Map<string, TriggerCategory>();
  for (const x of e.exposures) {
    if (x.item === COLD.item || x.item === MEDICINE.item) continue;
    const category = EXPOSURE_TO_TRIGGER[x.category];
    out.set(`${category}.${slug(x.item)}`, category);
  }
  const c = okContext(e);
  if (!c) return out;
  if (c.pollen_grains_m3 && (c.pollen_status ?? "ok") === "ok") {
    for (const type of POLLEN_TYPES) {
      if (c.pollen_grains_m3[type] >= HIGH_POLLEN[type])
        out.set(`pollen.${type}`, "pollen");
    }
  }
  if (c.european_aqi !== null && c.european_aqi >= POOR_AQI)
    out.set("air_quality.aqi_poor", "air_quality");
  for (const [name, rule] of Object.entries(WEATHER_RULES)) {
    if (rule(c)) out.set(`weather.${name}`, "weather");
  }
  return out;
}

function missingData(
  episodes: readonly Episode[],
  checkInCount: number,
): string[] {
  const missing = new Set<string>();
  if (checkInCount < MIN_CHECK_INS) missing.add("symptom_free_days");
  if (episodes.length < 3) missing.add("more_episodes");
  for (const e of episodes) {
    if (!e.location) missing.add("location");
    const c = okContext(e);
    if (!c) {
      missing.add("weather_context");
      missing.add("pollen_context");
      missing.add("air_quality_context");
      continue;
    }
    if (!c.pollen_grains_m3 || (c.pollen_status ?? "ok") !== "ok")
      missing.add("pollen_context");
    if (c.european_aqi === null) missing.add("air_quality_context");
  }
  return [...missing].sort();
}

export function extractFeatures(input: FeatureInput): EvidenceWithNotes {
  const end = new Date(input.asOf);
  const days = input.windowDays ?? DEFAULT_WINDOW_DAYS;
  const start = new Date(end.getTime() - days * 86_400_000);
  const episodes = input.episodes
    .filter((e) => {
      const t = Date.parse(e.started_at);
      return t >= start.getTime() && t <= end.getTime();
    })
    .sort((a, b) =>
      a.started_at === b.started_at
        ? a.id.localeCompare(b.id)
        : a.started_at.localeCompare(b.started_at),
    );

  const checkIns = (input.checkIns ?? []).filter((c) => {
    const t = Date.parse(c.checked_at);
    return t >= start.getTime() && t <= end.getTime();
  });
  const fineTriggers = checkIns.map(triggersOf);

  const perEpisode = episodes.map((e) => ({
    id: e.id,
    triggers: triggersOf(e),
  }));
  const all = new Map<string, TriggerCategory>();
  for (const p of perEpisode)
    for (const [id, cat] of p.triggers) all.set(id, cat);

  const candidates = [...all.entries()]
    .map(([trigger_id, category]) => {
      const withIt = perEpisode.filter((p) => p.triggers.has(trigger_id));
      const confounders = new Set<string>();
      for (const p of withIt)
        for (const other of p.triggers.keys())
          if (other !== trigger_id) confounders.add(other);
      return {
        trigger_id,
        category,
        episode_ids: withIt.map((p) => p.id).sort(),
        co_occurrence_count: withIt.length,
        // Known only when the user records symptom-free check-ins (AAI-044).
        exposure_without_symptom_count:
          checkIns.length === 0
            ? null
            : fineTriggers.filter((t) => t.has(trigger_id)).length,
        confounders: [...confounders].sort(),
      };
    })
    .sort(
      (a, b) =>
        b.co_occurrence_count - a.co_occurrence_count ||
        a.trigger_id.localeCompare(b.trigger_id),
    );

  const episode_notes = episodes
    .filter((e) => e.notes.trim() !== "")
    .map((e) => ({
      episode_id: e.id,
      text: e.notes.trim().slice(0, NOTE_MAX_CHARS),
    }));

  const body = {
    feature_version: FEATURE_VERSION,
    locale: input.locale,
    observation_window: { start: start.toISOString(), end: end.toISOString() },
    sample_size: episodes.length,
    candidates,
    missing_data: missingData(episodes, checkIns.length),
    episode_notes,
  };
  return { ...body, feature_hash: sha256Hex(canonicalJson(body)) };
}
