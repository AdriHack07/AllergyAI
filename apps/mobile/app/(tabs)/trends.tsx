import {
  severityByContext,
  topSymptoms,
  weeklyCounts,
  type TrendVariable,
} from "core";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import {
  useBackend,
  type BackendError,
  type StoredEpisode,
} from "../../src/backend";
import { AppState } from "../../src/components/AppState";
import { BarChart } from "../../src/components/BarChart";
import { BarList } from "../../src/components/BarList";
import { Chip } from "../../src/components/Chip";
import { Icon } from "../../src/components/Icon";
import { ListGroup, ListRow } from "../../src/components/ListGroup";
import { MetricCard } from "../../src/components/MetricCard";
import { Screen } from "../../src/components/Screen";
import { StateMessage } from "../../src/components/StateMessage";
import { Text } from "../../src/components/Text";
import { symptomLabel } from "../../src/features/episodes/format";
import { isLocale } from "../../src/i18n";
import { type Theme } from "../../src/theme/tokens";
import { useStyles } from "../../src/theme/useStyles";
import { useTheme } from "../../src/theme/useTheme";

type State =
  | { kind: "loading" }
  | { kind: "error"; error: BackendError }
  | { kind: "ready"; episodes: StoredEpisode[] };

const VARIABLES = {
  birch: { kind: "pollen", type: "birch" },
  grass: { kind: "pollen", type: "grass" },
  humidity: { kind: "humidity" },
  aqi: { kind: "aqi" },
} as const satisfies Record<string, TrendVariable>;
type VariableKey = keyof typeof VARIABLES;

/** AAI-031: what happened together over time. Descriptive only, never causal. */
export default function TrendsScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const backend = useBackend();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [symptom, setSymptom] = useState<string | null>(null);
  const [variable, setVariable] = useState<VariableKey>("birch");

  const load = useCallback(() => {
    void backend.listEpisodes().then((r) => {
      setState(
        r.ok
          ? { kind: "ready", episodes: r.value }
          : { kind: "error", error: r.error },
      );
    });
  }, [backend]);
  useFocusEffect(load);

  if (state.kind === "loading")
    return (
      <Screen title={t("nav.trends")} heading={t("trends.title")}>
        <Text variant="subhead" style={styles.muted}>
          {t("common.loading")}
        </Text>
      </Screen>
    );
  if (state.kind === "error")
    return (
      <Screen title={t("nav.trends")} heading={t("trends.title")}>
        {state.error === "offline" ? (
          <AppState
            kind="offline"
            action={{ label: t("common.retry"), onPress: load }}
          />
        ) : (
          <StateMessage
            icon="warning"
            title={t("timeline.loadFailedTitle")}
            body={t(
              state.error === "not_configured"
                ? "common.notConfigured"
                : "timeline.loadFailedBody",
            )}
            action={{ label: t("common.retry"), onPress: load }}
          />
        )}
      </Screen>
    );
  if (state.episodes.length === 0)
    return (
      <Screen title={t("nav.trends")} heading={t("trends.title")}>
        <AppState
          kind="noEpisodes"
          action={{
            label: t("timeline.emptyAction"),
            onPress: () => {
              router.push("/log");
            },
          }}
        />
      </Screen>
    );

  const episodes = state.episodes;
  const now = new Date();
  const weeks = weeklyCounts(episodes, now, 8, symptom);
  const weekFormat = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const weekBars = weeks.map((w) => ({
    key: w.weekStart,
    label: weekFormat.format(new Date(w.weekStart)),
    value: w.count,
    valueText: t("trends.episodes", { count: w.count }),
  }));
  const total = weeks.reduce((s, w) => s + w.count, 0);
  const busiest = weeks.reduce<(typeof weeks)[number] | null>(
    (best, w) => (w.count > (best?.count ?? 0) ? w : best),
    null,
  );
  const subject = symptom
    ? symptomLabel(symptom, locale)
    : t("trends.allSymptoms");
  const weekSummary = busiest
    ? t("trends.weeklySummary", {
        subject,
        count: total,
        week: weekFormat.format(new Date(busiest.weekStart)),
        max: busiest.count,
      })
    : t("trends.weeklyNone", { subject });

  const byContext = severityByContext(episodes, VARIABLES[variable]);
  const variableName = t(`trends.variable.${variable}`);
  const levelBars = byContext.levels.map((l) => ({
    key: l.level,
    label: t(`trends.level.${l.level}`),
    value: l.meanSeverity ?? 0,
    valueText:
      l.meanSeverity === null
        ? t("trends.noEpisodes")
        : t("trends.levelValue", {
            mean: l.meanSeverity.toLocaleString(locale),
            count: l.episodes,
          }),
  }));
  const contextSummary = byContext.levels.every((l) => l.episodes === 0)
    ? t("trends.contextNone", { variable: variableName })
    : t("trends.contextSummary", {
        variable: variableName,
        parts: byContext.levels
          .filter((l) => l.meanSeverity !== null)
          .map((l) =>
            t("trends.contextPart", {
              level: t(`trends.level.${l.level}`),
              mean: (l.meanSeverity ?? 0).toLocaleString(locale),
              count: l.episodes,
            }),
          )
          .join("; "),
      });

  return (
    <Screen title={t("nav.trends")} heading={t("trends.title")}>
      <MetricCard
        icon={<Icon name="bars" size={17} color={colors.primary} />}
        title={t("trends.weeklyTitle")}
        headingLevel={2}
        meta={t("trends.lastWeeks")}
        hero={{
          value: total.toLocaleString(locale),
          unit: ` ${t("trends.heroUnit", { count: total })}`,
        }}
      >
        <View
          style={styles.chips}
          role="radiogroup"
          aria-label={t("trends.symptomFilter")}
        >
          <Chip
            role="radio"
            label={t("trends.allSymptoms")}
            selected={symptom === null}
            onPress={() => {
              setSymptom(null);
            }}
            testID="trend-symptom-all"
          />
          {topSymptoms(episodes).map((code) => (
            <Chip
              key={code}
              role="radio"
              label={symptomLabel(code, locale)}
              selected={symptom === code}
              onPress={() => {
                setSymptom(code);
              }}
              testID={`trend-symptom-${code}`}
            />
          ))}
        </View>
        <BarChart
          bars={weekBars}
          max={Math.max(1, ...weeks.map((w) => w.count))}
          summary={weekSummary}
          testID="trend-weekly"
        />
      </MetricCard>

      <MetricCard
        icon={<Icon name="cloud" size={17} color={colors.primary} />}
        title={t("trends.contextTitle")}
        headingLevel={2}
      >
        <View
          style={styles.chips}
          role="radiogroup"
          aria-label={t("trends.variableFilter")}
        >
          {(Object.keys(VARIABLES) as VariableKey[]).map((key) => (
            <Chip
              key={key}
              role="radio"
              label={t(`trends.variable.${key}`)}
              selected={variable === key}
              onPress={() => {
                setVariable(key);
              }}
              testID={`trend-variable-${key}`}
            />
          ))}
        </View>
        <BarList
          bars={levelBars}
          max={3}
          summary={contextSummary}
          testID="trend-context"
        />
        {byContext.withoutData > 0 && (
          <Text variant="subhead" style={styles.muted}>
            {t("trends.withoutData", { count: byContext.withoutData })}
          </Text>
        )}
      </MetricCard>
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
      <Text variant="subhead" style={styles.muted}>
        {t("trends.disclaimer")}
      </Text>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    muted: { color: colors.textSecondary },
  });
