import {
  LOW_CHANCE,
  MODERATE_CHANCE,
  weighEvidence,
  type DayObservation,
  type FitVerdict,
} from "./evidence.js";
import {
  COLD,
  hasCold,
  HIGH_FINE_DUST,
  HIGH_OZONE,
  HIGH_POLLEN,
  MEDICINE,
  POOR_AQI,
  tookMedicine,
  triggersOf,
} from "./features.js";
import { dayContext, hadFactor, MEASURED, valuesOf } from "./days.js";
import {
  POLLEN_TYPES,
  type CheckIn,
  type ConfidenceBand,
  type DayRecord,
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
/** With this many fine days, days without an entry are left out: they may have been bad. */
export const ENOUGH_FINE_DAYS = 8;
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
  /** The episodes it was there for. */
  episodeIds: string[];
  /** Days without an episode: fine days, and for measured factors also unlogged ones. */
  otherDays: Share;
  band: ConfidenceBand;
  /** Why the counts alone would look better than the band says, if they do. */
  heldBack: HeldBack | null;
  /** Other factors present in the same episodes, most shared first. */
  overlaps: { triggerId: string; count: number }[];
}

/** The difference may be coincidence, or another factor fits the same days better. */
export type HeldBack = { by: "chance" } | { by: "factor"; triggerId: string };

export interface Analysis {
  /** Start and end of the window (UTC ISO). */
  window: { start: string; end: string };
  /** Episodes in the window that pass the symptom filter. */
  episodes: Episode[];
  /** Days with a check-in and no episode of any kind. */
  fineDays: number;
  /** Days without any entry that were compared with as well (AAI-151). */
  unloggedDays: number;
  /** Days left out because of a cold, and fine days left out because of medicine (AAI-170). */
  coldDays: number;
  medicineDays: number;
  factors: Factor[];
}

const rate = (s: Share) => (s.known === 0 ? 0 : s.with / s.known);

/** The most the counts allow (FLOW-V2.md §6). There is no "high". */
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

/** The band after asking whether the counts could be coincidence or another factor. */
export function settleBand(
  most: ConfidenceBand,
  { chance, explainedBy, shared }: FitVerdict,
): { band: ConfidenceBand; heldBack: HeldBack | null } {
  if (most === "insufficient") return { band: most, heldBack: null };
  if (chance > LOW_CHANCE)
    return { band: "insufficient", heldBack: { by: "chance" } };
  if (explainedBy !== null)
    return {
      band: "insufficient",
      heldBack: { by: "factor", triggerId: explainedBy },
    };
  return {
    band: chance > MODERATE_CHANCE || shared ? "low" : most,
    heldBack: null,
  };
}

/** Weather and air quality often just come with a season, so they need a clearer fit. */
const WEIGHT: Partial<Record<TriggerCategory, number>> = {
  weather: 0.3,
  air_quality: 0.3,
};

/** What the person says they react to needs less proof, but still has to fit. */
const KNOWN_WEIGHT = 4;
/** How much a mild or an awful day differs from a bad one. */
const SEVERITY_STEP = 0.3;

type Observed = Pick<Episode, "exposures" | "exposures_noted" | "context">;

/** Every factor asks for the same entries again, so each entry is worked out once. */
const factorsByEntry = new WeakMap<
  Observed,
  ReadonlyMap<string, TriggerCategory>
>();

/** Factors that were there on the day of an entry. */
function factorsOf(e: Observed): ReadonlyMap<string, TriggerCategory> {
  const done = factorsByEntry.get(e);
  if (done) return done;
  const found = triggersOf({ exposures: e.exposures, context: null });
  const day = valuesOf(e.context);
  for (const { triggerId, category } of MEASURED)
    if (hadFactor(day, triggerId)) found.set(triggerId, category);
  factorsByEntry.set(e, found);
  return found;
}

const MEASURED_IDS = new Set(MEASURED.map((m) => m.triggerId));

/** Whether an entry holds the data that could show this factor, present or not. */
function knows(e: Observed, triggerId: string): boolean {
  if (MEASURED_IDS.has(triggerId))
    return hadFactor(valuesOf(e.context), triggerId) !== null;
  // Saying what was around is optional, so an empty list alone says nothing.
  // A cold or medicine alone doesn't answer what was around either.
  return e.exposures.length === 0
    ? e.exposures_noted === true
    : e.exposures.some((x) => x.item !== COLD.item && x.item !== MEDICINE.item);
}

/** Pollen on a scale where each step doubles it, from an eighth of "high" to twice it. */
const pollenLevel = (grains: number, high: number) =>
  Math.min(4, Math.log2(1 + (8 * grains) / high));

/** The factor on one day, from its entries: a level for pollen, else 1 or 0. */
function valueOn(entries: readonly Observed[], triggerId: string) {
  const telling = entries.filter((e) => knows(e, triggerId));
  if (telling.length === 0) return null;
  const variable = factorVariable(triggerId);
  if (variable?.kind !== "pollen")
    return telling.some((e) => factorsOf(e).has(triggerId)) ? 1 : 0;
  return Math.max(
    ...telling.map((e) =>
      pollenLevel(
        valuesOf(e.context).pollen_mean_grains_m3?.[variable.type] ?? 0,
        HIGH_POLLEN[variable.type],
      ),
    ),
  );
}

/**
 * Looks up the pollen level at home over a day and the two before it. Null for a day whose
 * entry has another level than home had: the person was somewhere else.
 */
function recentPollen(homeDays: readonly DayRecord[]) {
  const byDate = new Map(
    homeDays.map((d) => [d.date, d.values.pollen_mean_grains_m3]),
  );
  return (day: string, triggerId: string, own: number): number | null => {
    const variable = factorVariable(triggerId);
    if (variable?.kind !== "pollen") return null;
    const { type } = variable;
    const grains = [0, 1, 2].map(
      (back) =>
        byDate.get(
          new Date(Date.parse(day) - back * DAY_MS).toISOString().slice(0, 10),
        )?.[type],
    );
    const [today] = grains;
    if (
      today === undefined ||
      Math.abs(pollenLevel(today, HIGH_POLLEN[type]) - own) > 1e-9
    )
      return null;
    const there = grains.filter((g) => g !== undefined);
    return pollenLevel(
      there.reduce((sum, g) => sum + g, 0) / there.length,
      HIGH_POLLEN[type],
    );
  };
}

export interface AnalysisInput {
  episodes: readonly Episode[];
  checkIns: readonly CheckIn[];
  now: Date;
  /** Whole weeks to look back, or the moment to start from. */
  weeks: number | Date;
  /** Count only episodes with this symptom. */
  symptom?: string | null;
  /** Calendar day of an instant in a time zone ("YYYY-MM-DD"). */
  dayOf: (iso: string, timezone: string) => string;
  /**
   * The air at home on every day (AAI-151). With few fine days, days without an entry are
   * compared with too, so people who only log bad days still get an answer about pollen.
   */
  homeDays?: readonly DayRecord[];
  /** Trigger ids the person says they already know they react to (AAI-170). */
  known?: readonly string[];
}

/**
 * Check-ins by day. A day with any episode wasn't a fine day, whatever is being looked at,
 * and several taps on "Fine" are still one day.
 */
export function fineDaysOf(
  episodes: readonly Pick<Episode, "started_at" | "timezone">[],
  checkIns: readonly CheckIn[],
  dayOf: AnalysisInput["dayOf"],
): Map<string, CheckIn[]> {
  const sick = new Set(episodes.map((e) => dayOf(e.started_at, e.timezone)));
  const fine = new Map<string, CheckIn[]>();
  for (const c of checkIns) {
    const day = dayOf(c.checked_at, c.timezone);
    if (!sick.has(day)) fine.set(day, [...(fine.get(day) ?? []), c]);
  }
  return fine;
}

export function analyse(input: AnalysisInput): Analysis {
  const end = input.now.getTime();
  // Whole weeks from Monday, so the total matches the weekly chart (weeklyCounts).
  const start =
    typeof input.weeks === "number"
      ? weekStartUtc(input.now).getTime() - (input.weeks - 1) * 7 * DAY_MS
      : input.weeks.getTime();
  const inWindow = (iso: string) => {
    const t = Date.parse(iso);
    return t >= start && t <= end;
  };
  const all = input.episodes.filter((e) => inWindow(e.started_at));
  const symptom = input.symptom ?? null;
  const episodes =
    symptom === null ? all : all.filter((e) => e.symptoms.includes(symptom));

  const fine = fineDaysOf(
    input.episodes,
    input.checkIns.filter((c) => inWindow(c.checked_at)),
    input.dayOf,
  );

  // With a cold, symptoms say nothing about triggers, and neither does the day.
  const coldDays = new Set([
    ...all.filter(hasCold).map((e) => input.dayOf(e.started_at, e.timezone)),
    ...[...fine].filter(([, cs]) => cs.some(hasCold)).map(([day]) => day),
  ]);
  for (const day of coldDays) fine.delete(day);
  const medicineDays = [...fine].filter(([, cs]) => cs.some(tookMedicine));
  for (const [day] of medicineDays) fine.delete(day);
  const judged = episodes.filter(
    (e) => !coldDays.has(input.dayOf(e.started_at, e.timezone)),
  );

  const seen = judged.map((e) => ({ entry: e, triggers: factorsOf(e) }));
  const categories = new Map<string, TriggerCategory>();
  for (const s of seen)
    for (const [id, category] of s.triggers) categories.set(id, category);

  // Before the first entry and after the last one, silence says nothing.
  const logged = [
    ...input.episodes.map((e) => input.dayOf(e.started_at, e.timezone)),
    ...input.checkIns.map((c) => input.dayOf(c.checked_at, c.timezone)),
  ].sort();
  const from = [logged[0] ?? "", new Date(start).toISOString().slice(0, 10)]
    .sort()
    .at(-1);
  const has = new Set(logged);
  const unlogged = (fine.size < ENOUGH_FINE_DAYS ? (input.homeDays ?? []) : [])
    .filter(
      ({ date }) =>
        !has.has(date) && date >= (from ?? "") && date <= (logged.at(-1) ?? ""),
    )
    .map(({ date, values }) => ({
      day: date,
      sick: false,
      load: 0,
      entries: [{ exposures: [], context: dayContext(values) }],
    }));

  // One observation a day, in order, so that neighbouring days can be recognised.
  const byDay = new Map<string, Episode[]>();
  for (const e of judged) {
    const day = input.dayOf(e.started_at, e.timezone);
    byDay.set(day, [...(byDay.get(day) ?? []), e]);
  }
  const days = [
    ...[...byDay].map(([day, entries]) => ({
      day,
      sick: true,
      load:
        1 + SEVERITY_STEP * (Math.max(...entries.map((e) => e.severity)) - 2),
      entries,
    })),
    ...[...fine].map(([day, entries]) => ({
      day,
      sick: false,
      load: 0,
      entries,
    })),
    ...unlogged,
  ].sort((a, b) => a.day.localeCompare(b.day));
  const recentAt = recentPollen(input.homeDays ?? []);
  const observations = days.map(
    ({ day, sick, load, entries }): DayObservation => {
      const ids = [...categories.keys()];
      const values = new Map(ids.map((id) => [id, valueOn(entries, id)]));
      const value = (id: string) => values.get(id) ?? null;
      return {
        sick,
        load,
        value,
        recent: (id) => {
          const own = value(id);
          return own === null ? null : (recentAt(day, id, own) ?? own);
        },
      };
    },
  );
  const verdicts = weighEvidence(
    observations,
    [...categories].map(([triggerId, category]) => ({
      triggerId,
      graded: category === "pollen",
      weight:
        (WEIGHT[category] ?? 1) *
        (input.known?.includes(triggerId) ? KNOWN_WEIGHT : 1),
    })),
  );

  const shareOfDays = (sick: boolean, triggerId: string): Share => {
    const known = days.filter(
      (d) => d.sick === sick && d.entries.some((e) => knows(e, triggerId)),
    );
    return {
      with: known.filter((d) =>
        d.entries.some((e) => factorsOf(e).has(triggerId)),
      ).length,
      known: known.length,
    };
  };

  const factors = [...categories].map(([triggerId, category]): Factor => {
    const withIt = seen.filter((s) => s.triggers.has(triggerId));
    const otherDays = shareOfDays(false, triggerId);
    const verdict = verdicts.get(triggerId);
    const most = factorBand(shareOfDays(true, triggerId), otherDays);
    const overlaps = new Map<string, number>();
    for (const s of withIt)
      for (const other of s.triggers.keys())
        if (other !== triggerId)
          overlaps.set(other, (overlaps.get(other) ?? 0) + 1);
    return {
      triggerId,
      category,
      episodes: {
        with: withIt.length,
        known: judged.filter((e) => knows(e, triggerId)).length,
      },
      episodeIds: withIt.map((s) => s.entry.id),
      otherDays,
      ...(verdict
        ? settleBand(most, verdict)
        : { band: "insufficient" as const, heldBack: null }),
      overlaps: [...overlaps]
        .map(([id, count]) => ({ triggerId: id, count }))
        .sort(
          (a, b) => b.count - a.count || a.triggerId.localeCompare(b.triggerId),
        ),
    };
  });
  // Within a band, what fits best comes first, then what was there most.
  const chance = (f: Factor) => verdicts.get(f.triggerId)?.chance ?? 1;
  const order: Record<ConfidenceBand, number> = {
    moderate: 0,
    low: 1,
    insufficient: 2,
  };
  factors.sort(
    (a, b) =>
      order[a.band] - order[b.band] ||
      chance(a) - chance(b) ||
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
    unloggedDays: unlogged.length,
    coldDays: coldDays.size,
    medicineDays: medicineDays.length,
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
    const grains = valuesOf(context).pollen_mean_grains_m3;
    if (!grains) continue;
    for (const type of POLLEN_TYPES) {
      const ratio = grains[type] / HIGH_POLLEN[type];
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
  if (triggerId === "air_quality.fine_dust") return HIGH_FINE_DUST;
  if (triggerId === "air_quality.ozone") return HIGH_OZONE;
  return null;
}
