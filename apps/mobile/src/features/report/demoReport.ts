import {
  applySafetyRules,
  type CheckIn,
  extractFeatures,
  MissingInformationKey,
  POLLEN_TYPES,
  slug,
  WEATHER_RULES,
  type ConfidenceBand,
  type EvidenceRecord,
  type HypothesisReport,
} from "core";
import type { TFunction } from "i18next";
import type { BackendMode, StoredEpisode } from "../../backend";
import type { Locale } from "../../i18n";
import { EXPOSURE_CHIPS } from "../log/form";
import { fromContext } from "../context/Attribution";

/** Hypotheses shown in a demo report (the schema allows up to 5). */
const MAX_HYPOTHESES = 3;

/**
 * Human label for a trigger id. Pollen, air, weather and the popup's exposures come from
 * i18n; other exposures use the text the user typed (it is their own data).
 */
export function triggerLabel(
  triggerId: string,
  episodes: readonly StoredEpisode[],
  t: TFunction,
): string {
  const [kind = "", rest = ""] = triggerId.split(".", 2);
  if (kind === "pollen") return t(`demoReport.trigger.pollen.${rest}`);
  if (kind === "air_quality") return t("demoReport.trigger.aqi_poor");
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
    ...Object.keys(WEATHER_RULES).map((w) => `weather.${w}`),
  ].map((id) => triggerLabel(id, [], t));
  const confounders = report.hypotheses.flatMap((h) => h.confounders);
  return confounders.some((c) => measured.some((name) => c.includes(name)));
}

/** The stand-in for the model on the demo build: picks a band from simple counts. */
function draftBand(count: number, n: number): ConfidenceBand {
  if (n === 0 || count / n < 0.4) return "insufficient";
  return count / n >= 0.6 ? "moderate" : "low";
}

/**
 * Drafts a report from the evidence the way the model would, using only i18n copy.
 * It is not an analysis model; the safety engine still clamps and checks it.
 */
export function draftDemoReport(
  evidence: EvidenceRecord,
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
  const hypotheses = evidence.candidates
    .slice(0, MAX_HYPOTHESES)
    .map((c, i) => ({
      rank: i + 1,
      trigger_id: c.trigger_id,
      trigger_label: label(c.trigger_id),
      category: c.category,
      confidence_band: draftBand(c.co_occurrence_count, n),
      association_summary: t("demoReport.summary", {
        label: label(c.trigger_id),
        count: c.co_occurrence_count,
        total: n,
      }),
      evidence: [
        {
          episode_ids: newestFirst(c.episode_ids),
          statement: t("demoReport.evidence", {
            label: label(c.trigger_id),
            count: c.episode_ids.length,
          }),
        },
      ],
      counterevidence: [
        ...(c.exposure_without_symptom_count
          ? [
              {
                episode_ids: [],
                statement: t("demoReport.counterFine", {
                  label: label(c.trigger_id),
                  count: c.exposure_without_symptom_count,
                }),
              },
            ]
          : []),
        ...(n > c.co_occurrence_count
          ? [
              {
                episode_ids: [],
                statement: t("demoReport.counter", {
                  count: n - c.co_occurrence_count,
                }),
              },
            ]
          : []),
      ],
      confounders: c.confounders
        .slice(0, 3)
        .map((id) => t("demoReport.confounder", { label: label(id) })),
      supporting_episode_count: c.co_occurrence_count,
    }));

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
): HypothesisReport {
  const evidence = extractFeatures({
    episodes,
    checkIns,
    locale,
    asOf: asOf.toISOString(),
  });
  const start = Date.parse(evidence.observation_window.start);
  const rules = new Set<string>();
  for (const e of episodes)
    if (
      Date.parse(e.started_at) >= start &&
      Date.parse(e.started_at) <= asOf.getTime()
    )
      for (const r of e.red_flag_rules) rules.add(r);
  const redFlag = { present: rules.size > 0, matched_rules: [...rules].sort() };

  const draft = draftDemoReport(evidence, episodes, t, mode);
  for (const attempt of [1, 2] as const) {
    const outcome = applySafetyRules(draft, { evidence, redFlag, attempt });
    if (outcome.kind !== "retry") return outcome.report;
  }
  // Unreachable: attempt 2 never asks for a retry.
  throw new Error("safety engine asked for a third attempt");
}
