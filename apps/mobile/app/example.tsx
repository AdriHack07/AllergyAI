import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Card } from "../src/components/Card";
import { Screen } from "../src/components/Screen";
import { Text } from "../src/components/Text";
import {
  exampleAnalysis,
  EXAMPLE_WEEKS,
} from "../src/features/analysis/example";
import { Answer, answerOf } from "../src/features/analysis/FactorList";
import { windowText } from "../src/features/analysis/texts";
import { ChartLegend, WeekChart } from "../src/features/analysis/WeekChart";
import { triggerLabel } from "../src/features/report/demoReport";
import { isLocale } from "../src/i18n";
import { dateTag } from "../src/i18n/region";
import { radii, type Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";

/** A sample analysis with made-up entries (FLOW-V2.md §8), open before sign-in and consent. */
export default function ExampleScreen() {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const router = useRouter();
  const [{ result, weeks }] = useState(exampleAnalysis);
  const [week, setWeek] = useState<number | null>(null);
  const factor = answerOf(result.factors);
  if (!factor) return null;
  const name = triggerLabel(factor.triggerId, [], t);
  const day = new Intl.DateTimeFormat(dateTag(locale), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const chart = weeks.map((w) => {
    const weekName = t("analysis.weekOf", {
      date: day.format(new Date(w.key)),
    });
    const pollenText =
      w.pollen === null
        ? t("analysis.noPollen")
        : t("analysis.pollenAverage", {
            pollen: name,
            value: w.pollen.toLocaleString(locale),
          });
    const count = t("trends.episodes", { count: w.episodes });
    return { ...w, spoken: `${weekName}: ${count}, ${pollenText}` };
  });
  const { episodes, otherDays } = factor;
  return (
    <Screen
      title={t("example.title")}
      subtitle={t("example.note")}
      back={{
        label: t("example.back"),
        onPress: () => {
          if (router.canGoBack()) router.back();
          else router.replace("/");
        },
      }}
    >
      <View style={styles.tag}>
        <Text variant="footnote" style={styles.tagText}>
          {t("premium.example.label")}
        </Text>
      </View>
      <Answer
        factor={factor}
        period={windowText(result.window, locale, t)}
        withUnlogged={false}
        episodes={[]}
        weeks={EXAMPLE_WEEKS}
        symptom={null}
        fixed
      />
      <Text variant="footnote" style={styles.disclaimer}>
        {t("analysis.disclaimer")}
      </Text>
      <Card>
        <WeekChart
          label={t("analysis.chart", { pollen: name })}
          weeks={chart}
          selected={week}
          onSelect={setWeek}
          testID="example-weekly"
        />
        {week === null ? (
          <ChartLegend pollen={name} />
        ) : (
          <Text variant="footnote" style={styles.secondary} aria-live="polite">
            {chart[week]?.spoken}
          </Text>
        )}
      </Card>
      <Card>
        <Text variant="headline" role="heading" aria-level={2}>
          {t("report.counterevidence")}
        </Text>
        <Text variant="subhead" style={styles.secondary}>
          {[
            t("analysis.againstFine", {
              name,
              with: otherDays.with,
              count: otherDays.known,
            }),
            t("analysis.againstMissing", {
              missing: episodes.known - episodes.with,
              count: episodes.known,
            }),
          ].join(" ")}
        </Text>
      </Card>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    secondary: { color: colors.textSecondary },
    tag: {
      alignSelf: "flex-start",
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: radii.full,
      backgroundColor: colors.neutralBadge,
    },
    tagText: { color: colors.onNeutralBadge },
    disclaimer: {
      color: colors.textSecondary,
      textAlign: "center",
      paddingHorizontal: 8,
    },
  });
