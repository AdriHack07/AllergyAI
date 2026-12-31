import { fineDaysOf } from "core";
import { Redirect, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Card } from "../src/components/Card";
import { Face } from "../src/components/Face";
import { Screen } from "../src/components/Screen";
import { Text } from "../src/components/Text";
import { ConsentGate } from "../src/consent/ConsentGate";
import { ProgressRows } from "../src/features/analysis/Progress";
import { symptomLabel } from "../src/features/episodes/format";
import {
  FIRST_DAYS,
  firstDaysOf,
  lookBack,
} from "../src/features/firstDays/firstDays";
import { useDays } from "../src/features/firstDays/useDays";
import {
  dateOfKey,
  dayKeyIn,
  type Entry,
} from "../src/features/history/calendar";
import { isLocale } from "../src/i18n";
import { dateTag } from "../src/i18n/region";
import type { Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";

/** The look back at the first five days (FLOW-V2.md §4). Health data: needs consent. */
export default function FirstDaysScreen() {
  return (
    <ConsentGate>
      <FirstDays />
    </ConsentGate>
  );
}

function FirstDays() {
  const days = useDays(0);
  if (days === null) return null;
  if (days.size < FIRST_DAYS) return <Redirect href="/log" />;
  return <Days days={days} />;
}

function Days({ days }: { days: Map<string, Entry[]> }) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const router = useRouter();
  const { fine, symptoms, most } = lookBack(days);
  const weekday = new Intl.DateTimeFormat(dateTag(locale), {
    weekday: "short",
    timeZone: "UTC",
  });
  const all = [...days.values()].flat();
  const episodes = all.flatMap((e) =>
    e.kind === "episode" ? [e.episode] : [],
  );
  const checkIns = all.flatMap((e) => (e.kind === "fine" ? [e.checkIn] : []));
  return (
    <Screen
      title={t("firstDays.title")}
      back={{
        label: t("tabs.log"),
        onPress: () => {
          if (router.canGoBack()) router.back();
          else router.replace("/log");
        },
      }}
    >
      <Card testID="first-days">
        <View style={styles.days}>
          {firstDaysOf(days).map(({ key, level }) => (
            <View key={key} style={styles.day}>
              <Text variant="footnote" style={styles.secondary}>
                {weekday.format(dateOfKey(key))}
              </Text>
              <Face level={level} size={40} />
              <Text variant="footnote" style={styles.word}>
                {t(`log.severityLevel.${String(level)}`)}
              </Text>
            </View>
          ))}
        </View>
        <Text variant="headline" style={styles.line}>
          {[
            ...(fine > 0 ? [t("analysis.fineDays", { count: fine })] : []),
            ...(symptoms > 0
              ? [t("firstDays.symptomDays", { count: symptoms })]
              : []),
          ].join(", ")}
        </Text>
        {most && (
          <Text variant="subhead" style={styles.secondary}>
            {t("firstDays.most", {
              symptom: symptomLabel(most.code, locale),
              count: most.days,
            })}
          </Text>
        )}
      </Card>
      <Card>
        <Text variant="headline" role="heading" aria-level={2}>
          {t("firstDays.next")}
        </Text>
        <ProgressRows
          episodes={episodes.length}
          fineDays={fineDaysOf(episodes, checkIns, dayKeyIn).size}
        />
      </Card>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    secondary: { color: colors.textSecondary },
    days: { flexDirection: "row", flexWrap: "wrap", rowGap: 12 },
    day: { flexGrow: 1, minWidth: 48, alignItems: "center", gap: 4 },
    word: { textAlign: "center" },
    line: { marginTop: 8 },
  });
