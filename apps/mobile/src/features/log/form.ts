import {
  COLD,
  detectRedFlags,
  Exposure,
  MEDICINE,
  roundLocation,
  Severity,
  SymptomCode,
} from "core";
import { z } from "zod";
import type { EpisodeInput, StoredEpisode } from "../../backend";
import type { ChosenLocation } from "../location/LocationPicker";

/** Most common first (AAI-017). The rest appear under "More symptoms". */
export const COMMON_SYMPTOMS = [
  "sneezing",
  "runny_nose",
  "blocked_nose",
  "itchy_eyes",
  "watery_eyes",
  "itchy_nose",
  "cough",
  "hives",
  "itchy_skin",
] as const;

/** Quick exposure chips; `key` is the i18n key and the stored item. */
export const EXPOSURE_CHIPS = [
  { key: "food", category: "food" },
  { key: "animals", category: "animal" },
  { key: "outdoors", category: "outdoors" },
  { key: "cleaning_products", category: "household" },
  { key: "new_cosmetics", category: "cosmetics" },
  // Not triggers, but they change what the day can say (AAI-170).
  { key: COLD.item, category: COLD.category },
  { key: MEDICINE.item, category: MEDICINE.category },
] as const satisfies readonly {
  key: string;
  category: Exposure["category"];
}[];
export type ExposureKey = (typeof EXPOSURE_CHIPS)[number]["key"];

export const EARLIER_OPTIONS_MIN = [30, 60, 120, 240, 480] as const;

/** Allowed clock skew for "future" start times (AAI-017 AC). */
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

export interface LogForm {
  symptoms: string[];
  severity: number | null;
  onset: "now" | "earlier";
  /** Minutes before now chosen from the quick options, or null when using `customStart`. */
  earlierMinutes: number | null;
  /** "YYYY-MM-DD HH:MM" in the device's time zone. */
  customStart: string;
  durationMinutes: string;
  exposures: ExposureKey[];
  notes: string;
  location: ChosenLocation | null;
}

export const emptyForm = (): LogForm => ({
  symptoms: [],
  severity: null,
  onset: "now",
  earlierMinutes: null,
  customStart: "",
  durationMinutes: "",
  exposures: [],
  notes: "",
  location: null,
});

/** Error codes map to i18n keys `log.errors.<code>`. */
export type FieldError =
  | "symptomRequired"
  | "severityRequired"
  | "startRequired"
  | "startInvalid"
  | "startInFuture"
  | "durationInvalid"
  | "notesTooLong";
export type FieldErrors = Partial<
  Record<"symptoms" | "severity" | "start" | "duration" | "notes", FieldError>
>;

const CUSTOM_START = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/;

/** Parses "YYYY-MM-DD HH:MM" as local time; null if malformed or not a real date. */
export function parseLocalDateTime(text: string): Date | null {
  const m = CUSTOM_START.exec(text.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const date = new Date(y, mo - 1, d, h, mi);
  const valid =
    date.getFullYear() === y &&
    date.getMonth() === mo - 1 &&
    date.getDate() === d &&
    date.getHours() === h &&
    date.getMinutes() === mi;
  return valid ? date : null;
}

/** Formats a Date as "YYYY-MM-DD HH:MM" in local time (prefill for the custom field). */
export function formatLocalDateTime(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear())}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

export function deviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

function resolveStart(
  form: LogForm,
  now: Date,
): { date: Date } | { error: FieldError } {
  if (form.onset === "now") return { date: now };
  if (form.earlierMinutes !== null)
    return { date: new Date(now.getTime() - form.earlierMinutes * 60_000) };
  if (form.customStart.trim() === "") return { error: "startRequired" };
  const date = parseLocalDateTime(form.customStart);
  if (!date) return { error: "startInvalid" };
  if (date.getTime() - now.getTime() > FUTURE_TOLERANCE_MS)
    return { error: "startInFuture" };
  return { date };
}

const Duration = z.coerce
  .number()
  .int()
  .min(1)
  .max(60 * 24 * 14);

/**
 * Validates the form with zod and returns the episode to save, or translated-error codes per field.
 * Red flags are computed here, deterministically, before anything is stored.
 */
export function validateLogForm(
  form: LogForm,
  now: Date = new Date(),
  timezone: string = deviceTimezone(),
): { ok: true; episode: EpisodeInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const symptoms = z.array(SymptomCode).min(1).safeParse(form.symptoms);
  if (!symptoms.success) errors.symptoms = "symptomRequired";
  const severity = Severity.safeParse(form.severity);
  if (!severity.success) errors.severity = "severityRequired";
  const start = resolveStart(form, now);
  if ("error" in start) errors.start = start.error;
  let duration: number | null = null;
  if (form.durationMinutes.trim() !== "") {
    const d = Duration.safeParse(form.durationMinutes.trim());
    if (d.success) duration = d.data;
    else errors.duration = "durationInvalid";
  }
  if (form.notes.length > 2000) errors.notes = "notesTooLong";

  if (
    !symptoms.success ||
    !severity.success ||
    "error" in start ||
    Object.keys(errors).length > 0
  )
    return { ok: false, errors };

  const exposures = EXPOSURE_CHIPS.filter((c) =>
    form.exposures.includes(c.key),
  ).map((c) => ({ category: c.category, item: c.key }));
  const flags = detectRedFlags({
    symptoms: symptoms.data,
    severity: severity.data,
    onset_to_peak_minutes: null,
    notes: form.notes,
  });
  return {
    ok: true,
    episode: {
      started_at: start.date.toISOString(),
      timezone,
      severity: severity.data,
      duration_minutes: duration,
      onset_to_peak_minutes: null,
      symptoms: symptoms.data,
      exposures,
      notes: form.notes.trim(),
      location: form.location
        ? {
            lat: form.location.coords.lat,
            lon: form.location.coords.lon,
            source: form.location.source,
          }
        : null,
      context: null,
      red_flag_rules: flags.rule_ids,
    },
  };
}

/** Prefills the form from a stored episode (edit flow, AAI-019). */
export function formFromEpisode(episode: StoredEpisode): LogForm {
  return {
    symptoms: [...episode.symptoms],
    severity: episode.severity,
    onset: "earlier",
    earlierMinutes: null,
    customStart: formatLocalDateTime(new Date(episode.started_at)),
    durationMinutes:
      episode.duration_minutes === null ? "" : String(episode.duration_minutes),
    exposures: EXPOSURE_CHIPS.filter((c) =>
      episode.exposures.some((e) => e.item === c.key),
    ).map((c) => c.key),
    notes: episode.notes,
    location: episode.location
      ? {
          coords: roundLocation(episode.location),
          source:
            episode.location.source === "gps_rounded"
              ? "gps_rounded"
              : "manual_place",
          placeName: null,
        }
      : null,
  };
}
