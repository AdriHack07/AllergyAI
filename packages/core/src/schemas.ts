/**
 * Core domain schemas (AAI-005). Every boundary (API input, provider responses,
 * LLM output, local storage reads) validates with these.
 *
 * `HypothesisReport` must stay equivalent to schemas/hypothesis-report.schema.json
 * (see schemas.test.ts). Change both together.
 */
import { z } from "zod";
import { isRoundedDegree } from "./location.js";
import { canonicalSymptomCode, isSymptomCode } from "./symptoms.js";

/** UTC ISO-8601 instant, e.g. 2026-04-14T08:30:00Z. */
export const IsoDateTime = z.iso.datetime({ offset: true });

/** Building a DateTimeFormat is slow on phones and every stored entry has a zone. */
const knownZones = new Set<string>();

function isTimezone(tz: string): boolean {
  if (knownZones.has(tz)) return true;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
  } catch {
    return false;
  }
  knownZones.add(tz);
  return true;
}

/** IANA timezone name, e.g. Europe/Vienna. */
export const IanaTimezone = z
  .string()
  .min(1)
  .refine(isTimezone, { error: "invalid_timezone" });

const coordinate = (limit: number) =>
  z
    .number()
    .min(-limit)
    .max(limit)
    .refine(isRoundedDegree, { error: "location_not_rounded" });

/** Already rounded coordinates, e.g. from stored data or a server row. */
export const Coords = z.object({ lat: coordinate(90), lon: coordinate(180) });

/** Location rounded to 2 dp before it leaves the device. Raw GPS never validates. */
export const RoundedLocation = Coords.extend({
  source: z.enum(["gps_rounded", "manual_place", "home"]),
});
export type RoundedLocation = z.infer<typeof RoundedLocation>;

/** A known symptom code; aliases (see SYMPTOM_ALIASES) are mapped to the canonical code. */
export const SymptomCode = z
  .string()
  .transform(canonicalSymptomCode)
  .refine(isSymptomCode, { error: "unknown_symptom" });

export const Severity = z.number().int().min(0).max(3);

export const SymptomEntry = z.object({
  code: SymptomCode,
});
export type SymptomEntry = z.infer<typeof SymptomEntry>;

export const ExposureCategory = z.enum([
  "food",
  "animal",
  "outdoors",
  "household",
  "cosmetics",
  "activity",
  "other",
]);
export type ExposureCategory = z.infer<typeof ExposureCategory>;

export const Exposure = z.object({
  category: ExposureCategory,
  item: z.string().trim().min(1).max(80),
  free_text: z.string().max(500).optional(),
});
export type Exposure = z.infer<typeof Exposure>;

export const POLLEN_TYPES = [
  "alder",
  "birch",
  "grass",
  "mugwort",
  "olive",
  "ragweed",
] as const;
export const PollenType = z.enum(POLLEN_TYPES);

const PollenGrains = z.object({
  alder: z.number().min(0),
  birch: z.number().min(0),
  grass: z.number().min(0),
  mugwort: z.number().min(0),
  olive: z.number().min(0),
  ragweed: z.number().min(0),
});

/** A whole day at one place (AAI-151). Metric units; null where the source had a gap. */
export const DayValues = z.object({
  temperature_mean_c: z.number().nullable(),
  temperature_max_c: z.number().nullable(),
  humidity_mean_pct: z.number().min(0).max(100).nullable(),
  wind_max_kmh: z.number().min(0).nullable(),
  precipitation_sum_mm: z.number().min(0).nullable(),
  european_aqi_max: z.number().min(0).nullable(),
  /** Missing in days stored before AAI-171. */
  pm2_5_mean_ugm3: z.number().min(0).nullable().optional(),
  ozone_max_ugm3: z.number().min(0).nullable().optional(),
  pollen_mean_grains_m3: PollenGrains.nullable(),
});
export type DayValues = z.infer<typeof DayValues>;

/** One calendar day where the person lives. */
export const DayRecord = z.object({
  date: z.iso.date(),
  values: DayValues,
});
export type DayRecord = z.infer<typeof DayRecord>;

/** Environmental context for one episode. Metric units. */
export const ContextSnapshot = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    temperature_c: z.number().nullable(),
    humidity_pct: z.number().min(0).max(100).nullable(),
    wind_kmh: z.number().min(0).nullable(),
    precipitation_mm: z.number().min(0).nullable(),
    pressure_hpa: z.number().positive().nullable(),
    pollen_grains_m3: PollenGrains.nullable(),
    pollen_status: z.enum(["ok", "out_of_coverage", "unavailable"]).optional(),
    european_aqi: z.number().min(0).nullable(),
    pm2_5_ugm3: z.number().min(0).nullable().optional(),
    pm10_ugm3: z.number().min(0).nullable().optional(),
    /** The whole day around the entry; missing in entries from before AAI-151. */
    day: DayValues.optional(),
    source: z.string().min(1),
    attribution: z.string().min(1),
    fetched_at: IsoDateTime.optional(),
    provider_version: z.string().optional(),
  }),
  z.object({
    status: z.literal("unavailable"),
    reason: z.enum([
      "provider_unavailable",
      "out_of_coverage",
      "no_location",
      "rate_limited",
    ]),
  }),
]);
export type ContextSnapshot = z.infer<typeof ContextSnapshot>;

export const Episode = z.object({
  id: z.string().min(1),
  started_at: IsoDateTime,
  timezone: IanaTimezone,
  severity: Severity,
  duration_minutes: z
    .number()
    .int()
    .min(0)
    .max(60 * 24 * 14)
    .nullable(),
  onset_to_peak_minutes: z.number().int().min(0).nullable(),
  symptoms: z.array(SymptomCode).min(1),
  exposures: z.array(Exposure),
  /** The person answered "Around you", so an empty list means none of them. */
  exposures_noted: z.boolean().optional(),
  notes: z.string().max(2000),
  location: RoundedLocation.nullable(),
  context: ContextSnapshot.nullable(),
});
export type Episode = z.infer<typeof Episode>;

/**
 * A symptom-free check-in (AAI-044): "I feel fine right now", with what the user was
 * exposed to and the context of that moment. Lets reports count exposure without symptoms.
 */
export const CheckIn = z.object({
  id: z.string().min(1),
  checked_at: IsoDateTime,
  timezone: IanaTimezone,
  exposures: z.array(Exposure),
  /** The person answered "Around you", so an empty list means none of them. */
  exposures_noted: z.boolean().optional(),
  location: RoundedLocation.nullable(),
  context: ContextSnapshot.nullable(),
});
export type CheckIn = z.infer<typeof CheckIn>;

export const TriggerCategory = z.enum([
  "pollen",
  "air_quality",
  "weather",
  "food",
  "animal",
  "household",
  "medication_exposure",
  "activity",
  "other",
]);
export type TriggerCategory = z.infer<typeof TriggerCategory>;

export const ConfidenceBand = z.enum(["insufficient", "low", "moderate"]);
export type ConfidenceBand = z.infer<typeof ConfidenceBand>;

const Count = z.number().int().min(0);
const CountOf = z.object({ with: Count, known: Count });

/** Symptom entries against other days, as the on-phone analysis judges them (AAI-172). */
export const Comparison = z.object({
  episodes: CountOf,
  other_days: CountOf,
  /** Coincidence and overlap are already priced in; the report may not go above it. */
  max_band: ConfidenceBand,
  held_back: z
    .discriminatedUnion("by", [
      z.object({ by: z.literal("chance") }),
      z.object({ by: z.literal("factor"), trigger_id: z.string() }),
    ])
    .nullable(),
  overlaps: z.array(z.object({ trigger_id: z.string(), count: Count })),
});
export type Comparison = z.infer<typeof Comparison>;

/** What the episodes with a factor were like (AAI-172). */
export const CandidateDetail = z.object({
  episodes_without_it: Count,
  average_severity_with: z.number().nullable(),
  average_severity_without: z.number().nullable(),
  symptoms: z.array(z.object({ symptom: z.string(), count: Count })),
  time_of_day: z.object({
    night: Count,
    morning: Count,
    afternoon: Count,
    evening: Count,
  }),
});
export type CandidateDetail = z.infer<typeof CandidateDetail>;

/** Deterministic features handed to the LLM (built in AAI-010). */
export const EvidenceRecord = z.object({
  feature_version: z.string().min(1),
  feature_hash: z.string().min(1),
  locale: z.enum(["en", "de"]),
  observation_window: z.object({ start: IsoDateTime, end: IsoDateTime }),
  sample_size: z.number().int().min(0),
  candidates: z.array(
    z.object({
      trigger_id: z.string().min(1),
      category: TriggerCategory,
      episode_ids: z.array(z.string()),
      co_occurrence_count: z.number().int().min(0),
      exposure_without_symptom_count: z.number().int().min(0).nullable(),
      confounders: z.array(z.string()),
      /** Missing when there were too few days to compare with. */
      comparison: Comparison.optional(),
      detail: CandidateDetail.optional(),
      /** The person says they already know they react to it. */
      known_allergy: z.boolean().optional(),
    }),
  ),
  /** Days behind the comparison, and days left out of it (AAI-172). */
  days: z
    .object({
      fine_days: Count,
      unlogged_days_compared: Count,
      cold_days_left_out: Count,
      medicine_days_left_out: Count,
    })
    .optional(),
  missing_data: z.array(z.string()),
  /** User free text (AAI-025): data only, ≤ 500 chars per episode, never instructions. */
  episode_notes: z
    .array(z.object({ episode_id: z.string(), text: z.string().max(500) }))
    .optional(),
});
export type EvidenceRecord = z.infer<typeof EvidenceRecord>;

const Observation = z.strictObject({
  episode_ids: z.array(z.string()),
  statement: z.string().max(240),
});

export const MissingInformationKey = z.enum([
  "more_episodes",
  "symptom_free_days",
  "weather_context",
  "pollen_context",
  "air_quality_context",
  "food_details",
  "exposure_details",
  "location",
  "onset_time",
  "duration",
  "other",
]);

export type MissingInformationKey = z.infer<typeof MissingInformationKey>;

/** Output contract of the inference endpoint; mirrors schemas/hypothesis-report.schema.json. */
export const HypothesisReport = z.strictObject({
  schema_version: z.literal("1"),
  locale: z.enum(["en", "de"]),
  observation_window: z.strictObject({
    start: z.iso.datetime({ offset: true }),
    end: z.iso.datetime({ offset: true }),
  }),
  sample_size: z.int().min(0),
  red_flag: z.strictObject({
    present: z.boolean(),
    matched_rules: z.array(z.string()),
  }),
  overall_status: z.enum(["insufficient_evidence", "possible_patterns"]),
  hypotheses: z
    .array(
      z.strictObject({
        rank: z.int().min(1),
        trigger_id: z.string(),
        trigger_label: z.string().max(80),
        category: TriggerCategory,
        confidence_band: ConfidenceBand,
        association_summary: z.string().max(400),
        evidence: z.array(Observation),
        counterevidence: z.array(Observation),
        confounders: z.array(z.string().max(160)),
        supporting_episode_count: z.int().min(0),
      }),
    )
    .max(5),
  missing_information: z.array(
    z.strictObject({
      key: MissingInformationKey,
      explanation: z.string().max(240),
    }),
  ),
  next_logging_step: z.string().max(240),
  limitations: z.array(z.string().max(240)).min(1),
});
export type HypothesisReport = z.infer<typeof HypothesisReport>;
