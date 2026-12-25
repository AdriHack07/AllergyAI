import {
  analyse,
  MIN_FINE_DAYS,
  type Analysis,
  type AnalysisInput,
  type Factor,
} from "./analysis.js";
import {
  DEFAULT_WINDOW_DAYS,
  extractFeatures,
  hasCold,
  tookMedicine,
  type EvidenceWithNotes,
  type FeatureInput,
} from "./features.js";
import { canonicalJson, sha256Hex } from "./hash.js";
import type {
  CandidateDetail,
  Comparison,
  Episode,
  EvidenceRecord,
} from "./schemas.js";

/**
 * AAI-172 the evidence for the AI report: the features of AAI-025 plus everything the
 * on-phone analysis works out (how symptom days compare with other days, what overlaps, why
 * a band is held back, how bad and what kind the episodes were). The model gets the finished
 * counts, so it never has to count or judge chance itself.
 */
export const DEEP_FEATURE_VERSION = "features-2";
/** Enough to explain a factor without sending the whole diary. */
const MAX_SYMPTOMS = 4;
const MAX_OVERLAPS = 5;

export interface DeepFeatureInput
  extends FeatureInput, Pick<AnalysisInput, "homeDays" | "known"> {}

/** Calendar day of an instant in a time zone ("YYYY-MM-DD"). */
const dayOf = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));

const PARTS = ["night", "morning", "afternoon", "evening"] as const;
function partOfDay(e: Episode): (typeof PARTS)[number] {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: e.timezone,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date(e.started_at)),
  );
  return PARTS[Math.floor(hour / 6)] ?? "night";
}

const averageSeverity = (episodes: readonly Episode[]) =>
  episodes.length === 0
    ? null
    : Math.round(
        (10 * episodes.reduce((sum, e) => sum + e.severity, 0)) /
          episodes.length,
      ) / 10;

function detailOf(
  ids: ReadonlySet<string>,
  episodes: readonly Episode[],
): CandidateDetail {
  const withIt = episodes.filter((e) => ids.has(e.id));
  const symptoms = new Map<string, number>();
  const parts: CandidateDetail["time_of_day"] = {
    night: 0,
    morning: 0,
    afternoon: 0,
    evening: 0,
  };
  for (const e of withIt) {
    parts[partOfDay(e)]++;
    for (const s of new Set(e.symptoms))
      symptoms.set(s, (symptoms.get(s) ?? 0) + 1);
  }
  return {
    episodes_without_it: episodes.length - withIt.length,
    average_severity_with: averageSeverity(withIt),
    average_severity_without: averageSeverity(
      episodes.filter((e) => !ids.has(e.id)),
    ),
    symptoms: [...symptoms]
      .map(([symptom, count]) => ({ symptom, count }))
      .sort((a, b) => b.count - a.count || a.symptom.localeCompare(b.symptom))
      .slice(0, MAX_SYMPTOMS),
    time_of_day: parts,
  };
}

const comparisonOf = (f: Factor): Comparison => ({
  episodes: f.episodes,
  other_days: f.otherDays,
  max_band: f.band,
  held_back:
    f.heldBack === null
      ? null
      : f.heldBack.by === "chance"
        ? { by: "chance" }
        : { by: "factor", trigger_id: f.heldBack.triggerId },
  overlaps: f.overlaps
    .slice(0, MAX_OVERLAPS)
    .map((o) => ({ trigger_id: o.triggerId, count: o.count })),
});

/** The analysis judged the factors only if there were enough days to compare with. */
const compared = (a: Analysis) => a.fineDays + a.unloggedDays >= MIN_FINE_DAYS;

export function buildEvidence(input: DeepFeatureInput): EvidenceWithNotes {
  const now = new Date(input.asOf);
  const start = new Date(
    now.getTime() - (input.windowDays ?? DEFAULT_WINDOW_DAYS) * 86_400_000,
  );
  const analysis = analyse({
    episodes: input.episodes,
    checkIns: input.checkIns ?? [],
    now,
    weeks: start,
    dayOf,
    ...(input.homeDays ? { homeDays: input.homeDays } : {}),
    ...(input.known ? { known: input.known } : {}),
  });
  // A day with a cold says nothing about triggers, whatever was logged on it.
  const cold = new Set([
    ...input.episodes
      .filter(hasCold)
      .map((e) => dayOf(e.started_at, e.timezone)),
    ...(input.checkIns ?? [])
      .filter(hasCold)
      .map((c) => dayOf(c.checked_at, c.timezone)),
  ]);
  const episodes = input.episodes.filter(
    (e) => !cold.has(dayOf(e.started_at, e.timezone)),
  );
  const checkIns = (input.checkIns ?? []).filter(
    (c) => !cold.has(dayOf(c.checked_at, c.timezone)) && !tookMedicine(c),
  );
  const base = extractFeatures({
    ...input,
    episodes,
    checkIns,
  });

  const counted = episodes.filter((e) => {
    const t = Date.parse(e.started_at);
    return t >= start.getTime() && t <= now.getTime();
  });
  const known = new Set(input.known ?? []);
  const extras = (id: string, episodeIds: readonly string[]) => ({
    detail: detailOf(new Set(episodeIds), counted),
    ...(known.has(id) ? { known_allergy: true } : {}),
  });
  const candidates: EvidenceRecord["candidates"] = compared(analysis)
    ? analysis.factors.map((f) => ({
        trigger_id: f.triggerId,
        category: f.category,
        episode_ids: [...f.episodeIds].sort(),
        co_occurrence_count: f.episodes.with,
        exposure_without_symptom_count: f.otherDays.with,
        confounders: f.overlaps.map((o) => o.triggerId).sort(),
        comparison: comparisonOf(f),
        ...extras(f.triggerId, f.episodeIds),
      }))
    : base.candidates.map((c) => ({
        ...c,
        ...extras(c.trigger_id, c.episode_ids),
      }));

  const body = {
    feature_version: DEEP_FEATURE_VERSION,
    locale: base.locale,
    observation_window: base.observation_window,
    sample_size: base.sample_size,
    candidates,
    days: {
      fine_days: analysis.fineDays,
      unlogged_days_compared: analysis.unloggedDays,
      cold_days_left_out: analysis.coldDays,
      medicine_days_left_out: analysis.medicineDays,
    },
    missing_data: base.missing_data,
    episode_notes: base.episode_notes,
  };
  return { ...body, feature_hash: sha256Hex(canonicalJson(body)) };
}
