import {
  analyse,
  applySafetyRules,
  type Analysis,
  type CheckIn,
  extractFeatures,
  MissingInformationKey,
  POLLEN_TYPES,
  slug,
  WEATHER_RULES,
  type EvidenceRecord,
  type HomeDays,
  type HypothesisReport,
} from "core";
import type { TFunction } from "i18next";
import type { BackendMode, StoredEpisode } from "../../backend";
import type { Locale } from "../../i18n";
import { EXPOSURE_CHIPS } from "../log/form";
import { comparesUnlogged } from "../analysis/texts";
import { entriesWithDays } from "../analysis/withDays";
import { fromContext } from "../context/Attribution";
import { dayKeyIn } from "../history/calendar";

/** Hypotheses shown in a demo report (the schema allows up to 5). */
const MAX_HYPOTHESES = 3;

/**
 * Human label for a trigger id. Pollen, air, weather and the app's own chips come from
 * i18n; anything else uses the item text the user typed (it is their own data).
 */
export function triggerLabel(
  triggerId: string,
  episodes: readonly StoredEpisode[],
  t: TFunction,
): string {
  const [kind = "", rest = ""] = triggerId.split(".", 2);
  if (kind === "pollen") return t(`demoReport.trigger.pollen.${rest}`);
  if (kind === "air_quality") return t(`demoReport.trigger.${rest}`);
  if (kind === "weather") return t(`demoReport.trigger.weather.${rest}`);
  const chip = EXPOSURE_CHIPS.find((c) => slug(c.key) === rest);
  if (chip) return t(`log.exposure.${chip.key}`);
  for (const e of episodes)
    for (const x of e.exposures)
      if (slug(x.item) === rest) {
        const text = x.item.trim().slice(0, 80);
        return text.charAt(0).toLocaleUpperCase() + text.slice(1);
      }
  return rest.replace(/_/g, " ");
}

/** True when the report shows a measured trigger, as a hypothesis or a confounder. */
export function namesContext(report: HypothesisReport, t: TFunction): boolean {
  if (report.hypotheses.some((h) => fromContext(h.trigger_id))) return true;
  const measured = [
    ...POLLEN_TYPES.map((p) => `pollen.${p}`),
    "air_quality.aqi_poor",
    "air_quality.fine_dust",
    "air_quality.ozone",
    ...Object.keys(WEATHER_RULES).map((w) => `weather.${w}`),
  ].map((id) => triggerLabel(id, [], t));
  const confounders = report.hypotheses.flatMap((h) => h.confounders);
  return confounders.some((c) => measured.some((name) => c.includes(name)));
}

/**
 * Drafts a report from the evidence the way the model would, using only i18n copy.
 * It is not an analysis model; the safety engine still clamps and checks it.
 */
export function draftDemoReport(
  evidence: EvidenceRecord,
  analysis: Analysis,
  episodes: readonly StoredEpisode[],
  t: TFunction,
  mode: BackendMode = "mock",
): HypothesisReport {
  const n = evidence.sample_size;
  const label = (id: string) => triggerLabel(id, episodes, t);
  const startedAt = new Map(episodes.map((e) => [e.id, e.started_at]));
  const newestFirst = (ids: readonly string[]) =>
    [...ids].sort((a, b) =>
      (startedAt.get(b) ?? "").localeCompare(startedAt.get(a) ?? ""),
    );
  // Next to something that holds up, what doesn't would only read as more triggers.
  const supported = analysis.factors.filter((f) => f.band !== "insufficient");
  const hypotheses = (supported.length > 0 ? supported : analysis.factors)
    .slice(0, MAX_HYPOTHESES)
    .map((f, i) => {
      const name = label(f.triggerId);
      const { with: count, known } = f.episodes;
      return {
        rank: i + 1,
        trigger_id: f.triggerId,
        trigger_label: name,
        category: f.category,
        confidence_band: f.band,
        association_summary: t("demoReport.summary", {
          label: name,
          count,
          total: n,
        }),
        evidence: [
          {
            episode_ids: newestFirst(f.episodeIds),
            statement: t("demoReport.evidence", { label: name, count }),
          },
        ],
        counterevidence: [
          ...(f.otherDays.known > 0
            ? [
                t(
                  comparesUnlogged(f.triggerId, analysis.unloggedDays > 0)
                    ? "analysis.againstOther"
                    : "analysis.againstFine",
                  {
                    name,
                    with: f.otherDays.with,
                    count: f.otherDays.known,
                  },
                ),
              ]
            : []),
          ...(known > count
            ? [t("demoReport.counter", { count: known - count })]
            : []),
          ...(f.heldBack?.by === "chance" ? [t("analysis.heldByChance")] : []),
          ...(f.heldBack?.by === "factor"
            ? [
                t("analysis.heldByFactor", {
                  name,
                  other: label(f.heldBack.triggerId),
                }),
              ]
            : []),
        ].map((statement) => ({ episode_ids: [], statement })),
        confounders: f.overlaps
          .slice(0, 3)
          .map((o) =>
            t("demoReport.confounder", { label: label(o.triggerId) }),
          ),
        supporting_episode_count: count,
      };
    });

  const missingKeys = [
    ...new Set(
      evidence.missing_data.map((m) => {
        const parsed = MissingInformationKey.safeParse(m);
        return parsed.success ? parsed.data : "other";
      }),
    ),
  ];

  return {
    schema_version: "1",
    locale: evidence.locale,
    observation_window: evidence.observation_window,
    sample_size: n,
    red_flag: { present: false, matched_rules: [] },
    overall_status: "insufficient_evidence",
    hypotheses,
    missing_information: missingKeys.map((key) => ({
      key,
      explanation: t(`demoReport.missing.${key}`),
    })),
    next_logging_step: t(
      n < 3 ? "demoReport.nextMore" : "demoReport.nextSymptomFree",
    ),
    limitations: [
      t(
        mode === "local"
          ? "demoReport.limitation.local"
          : "demoReport.limitation.demo",
      ),
      t("demoReport.limitation.association"),
      t("demoReport.limitation.window", { days: 90 }),
    ],
  };
}

/**
 * Builds the demo report end to end: deterministic features → draft → safety engine
 * (band clamp, unknown ids dropped, banned phrases, fallback). Red flags come from the
 * episodes' own detector results, never from the draft.
 */
export function buildDemoReport(
  episodes: readonly StoredEpisode[],
  locale: Locale,
  asOf: Date,
  t: TFunction,
  checkIns: readonly CheckIn[] = [],
  mode: BackendMode = "mock",
  homeDays: HomeDays | null = null,
  known: readonly string[] = [],
): HypothesisReport {
  const days = entriesWithDays({ episodes, checkIns }, homeDays);
  const base = extractFeatures({
    episodes: days.episodes,
    checkIns: days.checkIns,
    locale,
    asOf: asOf.toISOString(),
  });
  // The same judgement as on the Analysis screen, so the two never disagree.
  const analysis = analyse({
    ...days,
    homeDays: homeDays?.days ?? [],
    now: asOf,
    weeks: new Date(base.observation_window.start),
    dayOf: dayKeyIn,
    known,
  });
  const evidence: EvidenceRecord = {
    ...base,
    candidates: analysis.factors.map((f) => ({
      trigger_id: f.triggerId,
      category: f.category,
      episode_ids: f.episodeIds,
      co_occurrence_count: f.episodes.with,
      exposure_without_symptom_count:
        f.otherDays.known === 0 ? null : f.otherDays.with,
      confounders: f.overlaps.map((o) => o.triggerId),
    })),
  };
  const start = Date.parse(evidence.observation_window.start);
  const rules = new Set<string>();
  for (const e of episodes)
    if (
      Date.parse(e.started_at) >= start &&
      Date.parse(e.started_at) <= asOf.getTime()
    )
      for (const r of e.red_flag_rules) rules.add(r);
  const redFlag = { present: rules.size > 0, matched_rules: [...rules].sort() };

  const draft = draftDemoReport(evidence, analysis, episodes, t, mode);
  for (const attempt of [1, 2] as const) {
    const outcome = applySafetyRules(draft, { evidence, redFlag, attempt });
    if (outcome.kind !== "retry") return outcome.report;
  }
  // Unreachable: attempt 2 never asks for a retry.
  throw new Error("safety engine asked for a third attempt");
}
