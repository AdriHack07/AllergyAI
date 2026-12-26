import {
  analyse,
  factorThreshold,
  factorVariable,
  severityByContext,
  type CheckIn,
  type ConfidenceBand,
  type HomeDays,
} from "core";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { StoredEpisode } from "../src/backend";
import { BarList } from "../src/components/BarList";
import { toLevel } from "../src/components/Face";
import { Screen, type ScreenBack } from "../src/components/Screen";
import { StateMessage } from "../src/components/StateMessage";
import { Text } from "../src/components/Text";
import { ConsentGate } from "../src/consent/ConsentGate";
import { ShareBar } from "../src/features/analysis/ShareBar";
import {
  episodesText,
  comparesUnlogged,
  otherDaysText,
  weeksFrom,
  windowText,
} from "../src/features/analysis/texts";
import {
  useEntries,
  useKnownAllergies,
} from "../src/features/analysis/useEntries";
import { Attribution, fromContext } from "../src/features/context/Attribution";
import { symptomLabel } from "../src/features/episodes/format";
import { dayKeyIn } from "../src/features/history/calendar";
import { triggerLabel } from "../src/features/report/demoReport";
import { isLocale } from "../src/i18n";
import { usePremium } from "../src/premium";
import { PremiumGate } from "../src/premium/PremiumGate";
import { radii, type Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";

const MAX_OVERLAPS = 3;
const THRESHOLD_TEXT: Record<string, string> = {
  "air_quality.fine_dust": "analysis.fromFineDust",
  "air_quality.ozone": "analysis.fromOzone",
};
const DOTS: Record<ConfidenceBand, string> = {
  insufficient: "○○",
  low: "●○",
  moderate: "●●",
};

/** One possible trigger in detail (FLOW-V2.md §6). Health data: needs consent. */
export default function TriggerScreen() {
  return (
    <ConsentGate>
      <Trigger />
    </ConsentGate>
  );
}

function Trigger() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const { state, reload } = useEntries();
  const paid = usePremium().status === "unlocked";
  const back = {
    label: t("tabs.trends"),
    onPress: () => {
      if (router.canGoBack()) router.back();
      else router.replace("/trends");
    },
  };
  // A direct link must not show more than the Analysis tab does.
  if (state.kind === "ready" && !paid)
    return (
      <Screen title={t("analysis.factor")} back={back}>
        <PremiumGate
          episodes={state.episodes.length}
          fineDays={state.checkIns.length}
        >
          {null}
        </PremiumGate>
      </Screen>
    );
  if (state.kind === "ready")
    return <Detail {...state} now={state.readAt} back={back} />;
  return (
    <Screen title={t("analysis.factor")} back={back}>
      {state.kind === "loading" ? (
        <Text variant="subhead" style={styles.secondary}>
          {t("common.loading")}
        </Text>
      ) : (
        <StateMessage
          icon="warning"
          title={t("timeline.loadFailedTitle")}
          body={t("timeline.loadFailedBody")}
          action={{ label: t("common.retry"), onPress: () => void reload() }}
        />
      )}
    </Screen>
  );
}

function Detail({
  episodes,
  checkIns,
  now,
  homeDays,
  back,
}: {
  episodes: StoredEpisode[];
  checkIns: CheckIn[];
  now: Date;
  homeDays: HomeDays | null;
  back: ScreenBack;
}) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const params = useLocalSearchParams<{
    id?: string;
    weeks?: string;
    symptom?: string;
  }>();
  const symptom = params.symptom ?? null;
  const known = useKnownAllergies();
  const result = analyse({
    episodes,
    checkIns,
    now,
    weeks: weeksFrom(params.weeks),
    symptom,
    dayOf: dayKeyIn,
    known,
    ...(homeDays ? { homeDays: homeDays.days } : {}),
  });
  const factor = result.factors.find((f) => f.triggerId === params.id);
  if (!factor)
    return (
      <Screen title={t("analysis.factor")} back={back}>
        <StateMessage
          icon="search"
          title={t("analysis.goneTitle")}
          body={t("analysis.goneBody")}
          testID="trigger-gone"
        />
      </Screen>
    );

  const label = (id: string) => triggerLabel(id, episodes, t);
  const name = label(factor.triggerId);
  const { episodes: sick, otherDays: other, heldBack } = factor;
  const unlogged = comparesUnlogged(factor.triggerId, result.unloggedDays > 0);
  const variable = factorVariable(factor.triggerId);
  const byLevel = variable
    ? severityByContext(result.episodes, variable)
    : null;
  const bars = (byLevel?.levels ?? []).map((l) => {
    const word = t(
      `log.severityLevel.${String(toLevel(Math.round(l.meanSeverity ?? 0)))}`,
    );
    return {
      key: l.level,
      label: t(`trends.level.${l.level}`),
      value: l.meanSeverity ?? 0,
      valueText:
        l.meanSeverity === null
          ? t("trends.noEpisodes")
          : `${word} · ${t("trends.episodes", { count: l.episodes })}`,
    };
  });
  const threshold = factorThreshold(factor.triggerId);
  const withoutData = result.episodes.length - sick.known;
  // An exposure's page can still name a measured trigger under "overlaps".
  const showsContext = [factor, ...factor.overlaps.slice(0, MAX_OVERLAPS)].some(
    (f) => fromContext(f.triggerId),
  );

  return (
    <Screen
      title={name}
      eyebrow={t("analysis.factor")}
      subtitle={
        symptom === null
          ? undefined
          : t("analysis.onlySymptom", {
              symptom: symptomLabel(symptom, locale),
            })
      }
      back={back}
    >
      <View style={styles.band} testID="trigger-band">
        <Text variant="headline" style={styles.bandText}>
          <Text aria-hidden style={styles.bandText}>
            {`${DOTS[factor.band]}  `}
          </Text>
          {t(`analysis.band.${factor.band}`)}
        </Text>
      </View>
      <View style={styles.card}>
        <ShareBar share={sick} text={episodesText(sick, t)} tone="episodes" />
        <ShareBar
          share={other}
          text={otherDaysText(factor, unlogged, t)}
          tone="fine"
        />
      </View>
      {byLevel && (
        <View style={styles.card}>
          <Text variant="headline" role="heading" aria-level={2}>
            {t("analysis.strength", { name })}
          </Text>
          <BarList
            bars={bars}
            max={3}
            summary={`${t("analysis.strengthNote")} ${bars
              .map((b) => `${b.label}: ${b.valueText}`)
              .join("; ")}`}
            note={t("analysis.strengthNote")}
            testID="trigger-strength"
          />
        </View>
      )}
      <View style={styles.card}>
        <Section title={t("report.counterevidence")}>
          {[
            other.known === 0
              ? t("analysis.againstNoFine")
              : t(unlogged ? "analysis.againstOther" : "analysis.againstFine", {
                  name,
                  with: other.with,
                  count: other.known,
                }),
            ...(sick.known > sick.with
              ? [
                  t("analysis.againstMissing", {
                    missing: sick.known - sick.with,
                    count: sick.known,
                  }),
                ]
              : []),
            ...(heldBack?.by === "chance" ? [t("analysis.heldByChance")] : []),
            ...(heldBack?.by === "factor"
              ? [
                  t("analysis.heldByFactor", {
                    name,
                    other: label(heldBack.triggerId),
                  }),
                ]
              : []),
          ].join(" ")}
        </Section>
        <Section title={t("analysis.overlaps")}>
          {factor.overlaps.length === 0
            ? t("analysis.noOverlaps")
            : factor.overlaps
                .slice(0, MAX_OVERLAPS)
                .map((o) =>
                  t("analysis.overlap", {
                    name: label(o.triggerId),
                    with: o.count,
                    count: sick.with,
                  }),
                )
                .join(", ")}
        </Section>
        <Section title={t("analysis.limits")}>
          {[
            // German dates already end in a full stop: "23. Apr."
            windowText(result.window, locale, t).replace(/\.?$/, "."),
            t("analysis.basis", {
              episodes: t("trends.episodes", {
                count: result.episodes.length,
              }),
              fineDays: t("analysis.fineDays", { count: result.fineDays }),
            }),
            ...(unlogged
              ? [t("analysis.unlogged", { count: result.unloggedDays })]
              : []),
            ...(threshold === null
              ? []
              : [
                  t(
                    variable?.kind === "pollen"
                      ? "analysis.fromPollen"
                      : (THRESHOLD_TEXT[factor.triggerId] ??
                          "analysis.fromAqi"),
                    { value: threshold },
                  ),
                ]),
            ...(withoutData > 0
              ? [t("trends.withoutData", { count: withoutData })]
              : []),
            ...(result.coldDays > 0
              ? [t("analysis.coldDays", { count: result.coldDays })]
              : []),
            ...(result.medicineDays > 0
              ? [t("analysis.medicineDays", { count: result.medicineDays })]
              : []),
            ...(known.includes(factor.triggerId)
              ? [t("analysis.knownAlready")]
              : []),
            t("analysis.coincidence"),
          ].join(" ")}
        </Section>
      </View>
      {showsContext && <Attribution entries={[...episodes, ...checkIns]} />}
      <Text variant="footnote" style={styles.disclaimer}>
        {t("analysis.disclaimer")}
      </Text>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.section}>
      <Text variant="headline" role="heading" aria-level={2}>
        {title}
      </Text>
      <Text variant="subhead" style={styles.secondary}>
        {children}
      </Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    secondary: { color: colors.textSecondary },
    band: {
      alignSelf: "flex-start",
      paddingVertical: 6,
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: colors.primarySoft,
    },
    bandText: { color: colors.onPrimarySoft },
    card: {
      gap: 12,
      padding: 16,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    section: { gap: 2 },
    disclaimer: {
      color: colors.textSecondary,
      textAlign: "center",
      paddingHorizontal: 8,
    },
  });
