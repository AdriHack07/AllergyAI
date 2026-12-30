import {
  analyse,
  mainPollen,
  topSymptoms,
  weeklyAverage,
  weeklyCounts,
  type CheckIn,
  type HomeDays,
} from "core";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { StoredEpisode } from "../../src/backend";
import { AppState } from "../../src/components/AppState";
import { Card } from "../../src/components/Card";
import { Chip } from "../../src/components/Chip";
import { Icon } from "../../src/components/Icon";
import { ListGroup, ListRow } from "../../src/components/ListGroup";
import { Screen } from "../../src/components/Screen";
import { Segments } from "../../src/components/Segments";
import { StateMessage } from "../../src/components/StateMessage";
import { Text } from "../../src/components/Text";
import {
  Answer,
  answerOf,
  FactorList,
} from "../../src/features/analysis/FactorList";
import {
  enoughToCompare,
  HomeMissing,
  ProgressRows,
} from "../../src/features/analysis/Progress";
import {
  WEEK_OPTIONS,
  windowText,
  type Weeks,
} from "../../src/features/analysis/texts";
import {
  useEntries,
  useKnownAllergies,
} from "../../src/features/analysis/useEntries";
import { WeekChart } from "../../src/features/analysis/WeekChart";
import {
  Attribution,
  fromContext,
} from "../../src/features/context/Attribution";
import { symptomLabel } from "../../src/features/episodes/format";
import { dayKeyIn } from "../../src/features/history/calendar";
import { hasBoughtReport } from "../../src/features/report/store";
import { isLocale } from "../../src/i18n";
import { dateTag } from "../../src/i18n/region";
import { usePremium } from "../../src/premium";
import { PremiumGate } from "../../src/premium/PremiumGate";
import { focusRing } from "../../src/theme/focusRing";
import {
  illustration,
  MIN_TOUCH_TARGET,
  radii,
  type PressState,
  type Theme,
} from "../../src/theme/tokens";
import { useStyles } from "../../src/theme/useStyles";
import { useTheme } from "../../src/theme/useTheme";
import { track } from "../../src/usage";

/** Analysis (FLOW-V2.md §6): counts from code, no AI. Descriptive, never causal. */
export default function AnalysisScreen() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const { state, reload } = useEntries();

  const retry = { label: t("common.retry"), onPress: () => void reload() };
  if (state.kind === "loading")
    return (
      <Screen title={t("nav.trends")}>
        <Text variant="subhead" style={styles.secondary}>
          {t("common.loading")}
        </Text>
      </Screen>
    );
  if (state.kind === "error")
    return (
      <Screen title={t("nav.trends")}>
        {state.error === "offline" ? (
          <AppState kind="offline" action={retry} />
        ) : (
          <StateMessage
            icon="warning"
            title={t("timeline.loadFailedTitle")}
            body={t(
              state.error === "not_configured"
                ? "common.notConfigured"
                : "timeline.loadFailedBody",
            )}
            action={retry}
          />
        )}
      </Screen>
    );
  if (state.episodes.length === 0)
    return (
      <Screen title={t("nav.trends")}>
        {state.checkIns.length === 0 ? (
          <AppState
            kind="noEpisodes"
            action={{
              label: t("timeline.emptyAction"),
              onPress: () => {
                router.push("/log");
              },
            }}
          />
        ) : (
          <NotYet
            episodes={0}
            fineDays={
              analyse({
                episodes: [],
                checkIns: state.checkIns,
                now: new Date(),
                weeks: 8,
                dayOf: dayKeyIn,
              }).fineDays
            }
          />
        )}
        <HomeMissing />
      </Screen>
    );
  return <Analysis {...state} now={state.readAt} />;
}

/** What is still needed before anything can be compared, for everyone. */
function NotYet(props: { episodes: number; fineDays: number }) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  return (
    <Card testID="progress">
      <Text variant="headline" role="heading" aria-level={2}>
        {t("premium.locked.title")}
      </Text>
      <Text variant="subhead" style={styles.secondary}>
        {t("progress.needed")}
      </Text>
      <ProgressRows {...props} />
    </Card>
  );
}

function Analysis({
  episodes,
  checkIns,
  homeDays,
  now,
}: {
  episodes: StoredEpisode[];
  checkIns: CheckIn[];
  homeDays: HomeDays | null;
  now: Date;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const router = useRouter();
  const [weeks, setWeeks] = useState<Weeks>(8);
  const [symptom, setSymptom] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [week, setWeek] = useState<number | null>(null);

  const known = useKnownAllergies();
  const result = analyse({
    episodes,
    checkIns,
    now,
    weeks,
    symptom,
    dayOf: dayKeyIn,
    known,
    ...(homeDays ? { homeDays: homeDays.days } : {}),
  });
  const inWindow = [
    ...result.episodes.map((e) => ({ at: e.started_at, context: e.context })),
    ...checkIns.map((c) => ({ at: c.checked_at, context: c.context })),
  ];
  // Free shows episodes only: pollen under them would give the paid analysis away.
  const { status, reportCredits } = usePremium();
  const paid = status === "unlocked";
  const pollen = mainPollen(inWindow);
  const pollenName = t(`demoReport.trigger.pollen.${pollen}`);
  const averages = weeklyAverage(
    inWindow,
    { kind: "pollen", type: pollen },
    now,
    weeks,
  );
  const shortDay = new Intl.DateTimeFormat(dateTag(locale), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const chart = weeklyCounts(episodes, now, weeks, symptom).map((w, i) => {
    const average = averages[i] ?? null;
    const name = t("analysis.weekOf", {
      date: shortDay.format(new Date(w.weekStart)),
    });
    const pollenText =
      average === null
        ? t("analysis.noPollen")
        : t("analysis.pollenAverage", {
            pollen: pollenName,
            value: average.toLocaleString(locale),
          });
    return {
      key: w.weekStart,
      episodes: w.count,
      ...(paid ? { pollen: average } : {}),
      name,
      pollenText,
      spoken: `${name}: ${t("trends.episodes", { count: w.count })}${paid ? `, ${pollenText}` : ""}`,
    };
  });
  // Pollen averages and triggers counted from the data are paid; so is their credit.
  const showsContext =
    paid &&
    (averages.some((a) => a !== null) ||
      result.factors.some((f) => fromContext(f.triggerId)));
  const total = chart.reduce((sum, w) => sum + w.episodes, 0);
  const picked = week === null ? null : chart[week];
  const subject =
    symptom === null ? t("trends.allSymptoms") : symptomLabel(symptom, locale);

  const answer = answerOf(result.factors);
  const rest = result.factors.filter((f) => f !== answer);
  const factorContext = {
    withUnlogged: result.unloggedDays > 0,
    episodes,
    weeks,
    symptom,
  };

  const fullReport = (
    <ListGroup>
      <ListRow
        icon="report"
        label={t("trends.fullReport")}
        onPress={() => {
          router.push("/report");
        }}
        testID="open-report"
      />
    </ListGroup>
  );

  return (
    <Screen
      title={t("nav.trends")}
      header={
        <View style={styles.header}>
          <Text
            variant="largeTitle"
            role="heading"
            aria-level={1}
            style={styles.title}
          >
            {t("nav.trends")}
          </Text>
          <Pressable
            role="button"
            aria-expanded={choosing}
            onPress={() => {
              setChoosing(!choosing);
            }}
            testID="symptom-filter"
            style={({ focused }: PressState) => [
              styles.filter,
              focused && focusRing(colors.focus),
            ]}
          >
            <Text variant="headline" style={styles.filterText}>
              {subject}
            </Text>
            <Icon name="chevronDown" size={16} color={colors.primary} />
          </Pressable>
        </View>
      }
    >
      {choosing && (
        <View
          style={styles.chips}
          role="radiogroup"
          aria-label={t("trends.symptomFilter")}
        >
          {[null, ...topSymptoms(episodes, 8)].map((code) => (
            <Chip
              key={code ?? "all"}
              role="radio"
              label={
                code === null
                  ? t("trends.allSymptoms")
                  : symptomLabel(code, locale)
              }
              selected={symptom === code}
              onPress={() => {
                setSymptom(code);
                setChoosing(false);
                setWeek(null);
              }}
              testID={`trend-symptom-${code ?? "all"}`}
            />
          ))}
        </View>
      )}
      <PremiumGate episodes={result.episodes.length} fineDays={result.fineDays}>
        {answer ? (
          <Answer
            factor={answer}
            period={windowText(result.window, locale, t)}
            {...factorContext}
          />
        ) : (
          !enoughToCompare(result.episodes.length, result.fineDays) && (
            <NotYet
              episodes={result.episodes.length}
              fineDays={result.fineDays}
            />
          )
        )}
      </PremiumGate>
      <Text variant="footnote" style={styles.disclaimer}>
        {t("analysis.disclaimer")}
      </Text>
      <Segments
        label={t("analysis.period")}
        options={WEEK_OPTIONS.map((w) => ({
          value: w,
          label: t("analysis.weeks", { count: w }),
        }))}
        value={weeks}
        onChange={(w) => {
          track("feature_used", { feature: "analysis_filter" });
          setWeeks(w);
          setWeek(null);
        }}
        testID="weeks"
      />

      <View style={styles.card}>
        <View style={styles.between} aria-live="polite">
          <Text
            variant="largeTitle"
            role="heading"
            aria-level={2}
            style={styles.cardTitle}
            testID="week-total"
          >
            {t("trends.episodes", { count: picked?.episodes ?? total })}
          </Text>
          <Text variant="footnote" style={styles.secondary}>
            {picked ? picked.name : windowText(result.window, locale, t)}
          </Text>
        </View>
        <WeekChart
          // A new period is a new chart, so its bars grow in again.
          key={weeks}
          label={
            paid
              ? t("analysis.chart", { pollen: pollenName })
              : t("trends.weeklyTitle")
          }
          weeks={chart}
          selected={week}
          onSelect={setWeek}
          testID="trend-weekly"
        />
        {!paid ? null : picked ? (
          <Text variant="footnote" style={styles.secondary}>
            {picked.pollenText}
          </Text>
        ) : (
          <View style={styles.legend}>
            <Legend
              color={colors.symptoms}
              text={t("trends.weeklyTitle")}
              style={styles}
            />
            <Legend
              color={illustration.pollen}
              text={t("analysis.averageOf", { pollen: pollenName })}
              style={styles}
            />
          </View>
        )}
      </View>

      {paid && (
        <>
          {(answer === null || rest.length > 0) && (
            <FactorList
              // A new filter starts again with the first few.
              key={`${String(weeks)} ${symptom ?? ""}`}
              title={t(answer ? "analysis.otherFactors" : "analysis.factors")}
              factors={rest}
              {...factorContext}
            />
          )}
          {fullReport}
        </>
      )}
      <HomeMissing />
      {status === "locked" &&
        (reportCredits > 0 || hasBoughtReport()) &&
        fullReport}
      {showsContext && <Attribution entries={[...episodes, ...checkIns]} />}
    </Screen>
  );
}

function Legend({
  color,
  text,
  style,
}: {
  color: string;
  text: string;
  style: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={style.legendItem}>
      <View style={[style.swatch, { backgroundColor: color }]} />
      <Text variant="footnote" style={style.secondary}>
        {text}
      </Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    secondary: { color: colors.textSecondary },
    header: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: 12,
      paddingHorizontal: 4,
    },
    title: { flexGrow: 1 },
    filter: {
      minHeight: MIN_TOUCH_TARGET,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      borderRadius: 12,
    },
    filterText: { color: colors.primary, flexShrink: 1 },
    chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 8 },
    card: {
      gap: 10,
      padding: 16,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    cardTitle: { fontSize: 22, lineHeight: 28 },
    between: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      columnGap: 8,
    },
    legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 16 },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
    swatch: { width: 10, height: 10, borderRadius: 3 },
    disclaimer: {
      color: colors.textSecondary,
      textAlign: "center",
      paddingHorizontal: 8,
    },
  });
