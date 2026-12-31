import { z } from "zod";
import { ConsentRecord } from "./consent.js";
import {
  CheckIn,
  ContextSnapshot,
  Episode,
  HypothesisReport,
  IsoDateTime,
} from "./schemas.js";

/**
 * AAI-032 data export ("everything we hold about you"). `schemas/export.schema.json` is
 * generated from this schema (`pnpm --filter core test` checks they match).
 */
export const EXPORT_FORMAT_VERSION = "1";

export const ExportEpisode = Episode.extend({
  red_flag: z.boolean(),
  red_flag_rules: z.array(z.string()),
  created_at: IsoDateTime,
  updated_at: IsoDateTime,
});

export const ExportBundle = z.strictObject({
  format_version: z.literal(EXPORT_FORMAT_VERSION),
  exported_at: IsoDateTime,
  /** "demo": the browser demo. "device": the on-phone release. Both hold no server data. */
  source: z.enum(["demo", "device", "server"]),
  profile: z
    .strictObject({
      locale: z.enum(["en", "de"]),
      units: z.enum(["metric", "imperial"]),
      timezone: z.string(),
      home: z
        .strictObject({
          lat: z.number(),
          lon: z.number(),
          place_name: z.string().nullable(),
        })
        .nullable(),
      /** Trigger ids the person says they react to (AAI-170). */
      known_allergies: z.array(z.string()).optional(),
    })
    .nullable(),
  /** Time of the daily reminder on this device ("18:00"), or null when it is off. */
  reminder: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  episodes: z.array(ExportEpisode),
  /** Symptom-free check-ins (AAI-044). */
  check_ins: z.array(CheckIn),
  reports: z.array(
    z.strictObject({ created_at: IsoDateTime, report: HypothesisReport }),
  ),
  /** Consent history. Server exports only. */
  consents: z.array(ConsentRecord).optional(),
  /** Data sources to credit (Open-Meteo, CAMS), from the episodes' context. */
  attribution: z.array(z.string()),
});
export type ExportBundle = z.infer<typeof ExportBundle>;

export function exportJsonSchema(): Record<string, unknown> {
  // Input shape: symptom codes are strings that the app maps to canonical codes.
  return z.toJSONSchema(ExportBundle, {
    target: "draft-2020-12",
    io: "input",
  });
}

/** Distinct attribution lines of all episodes with context, sorted. */
export function exportAttribution(
  episodes: readonly { context: ContextSnapshot | null }[],
): string[] {
  const lines = new Set<string>();
  for (const e of episodes)
    if (e.context?.status === "ok") lines.add(e.context.attribution);
  return [...lines].sort();
}

export const CSV_COLUMNS = [
  "id",
  "started_at",
  "timezone",
  "severity",
  "symptoms",
  "exposures",
  "duration_minutes",
  "onset_to_peak_minutes",
  "notes",
  "lat",
  "lon",
  "red_flag",
  "context_status",
  "temperature_c",
  "humidity_pct",
  "wind_kmh",
  "precipitation_mm",
  "pressure_hpa",
  "european_aqi",
  "pollen_alder",
  "pollen_birch",
  "pollen_grass",
  "pollen_mugwort",
  "pollen_olive",
  "pollen_ragweed",
  "context_attribution",
] as const;

type Cell = string | number | boolean | null | undefined;

/** RFC 4180 quoting; cells that a spreadsheet would run as a formula get a leading '. */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s) && typeof value === "string") s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Episodes + context as CSV (one row per episode, metric units, UTC times). */
export function episodesCsv(
  episodes: readonly z.infer<typeof ExportEpisode>[],
): string {
  const rows = episodes.map((e) => {
    const c = e.context?.status === "ok" ? e.context : null;
    const cells: Record<(typeof CSV_COLUMNS)[number], Cell> = {
      id: e.id,
      started_at: e.started_at,
      timezone: e.timezone,
      severity: e.severity,
      symptoms: e.symptoms.join(";"),
      exposures: e.exposures.map((x) => `${x.category}:${x.item}`).join(";"),
      duration_minutes: e.duration_minutes,
      onset_to_peak_minutes: e.onset_to_peak_minutes,
      notes: e.notes,
      lat: e.location?.lat,
      lon: e.location?.lon,
      red_flag: e.red_flag,
      context_status: e.context?.status ?? "none",
      temperature_c: c?.temperature_c,
      humidity_pct: c?.humidity_pct,
      wind_kmh: c?.wind_kmh,
      precipitation_mm: c?.precipitation_mm,
      pressure_hpa: c?.pressure_hpa,
      european_aqi: c?.european_aqi,
      pollen_alder: c?.pollen_grains_m3?.alder,
      pollen_birch: c?.pollen_grains_m3?.birch,
      pollen_grass: c?.pollen_grains_m3?.grass,
      pollen_mugwort: c?.pollen_grains_m3?.mugwort,
      pollen_olive: c?.pollen_grains_m3?.olive,
      pollen_ragweed: c?.pollen_grains_m3?.ragweed,
      context_attribution: c?.attribution,
    };
    return CSV_COLUMNS.map((k) => csvCell(cells[k])).join(",");
  });
  return [CSV_COLUMNS.join(","), ...rows].join("\r\n") + "\r\n";
}
