import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button";
import { Face } from "../../components/Face";
import { Text } from "../../components/Text";
import type { Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { FIRST_DAYS, firstDaysOf } from "./firstDays";
import { useDays } from "./useDays";

const SIZE = 28;

/**
 * The first goal, after an entry is saved (FLOW-V2.md §4): one face for each day so far. On
 * the fifth day it opens the look back; from the sixth it is gone.
 */
export function FirstGoal({ version }: { version: number }) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const days = useDays(version);
  if (days === null || days.size === 0 || days.size > FIRST_DAYS) return null;
  if (days.size === FIRST_DAYS)
    return (
      <Button
        label={t("firstDays.open")}
        onPress={() => {
          router.push("/first-days");
        }}
        testID="first-days-open"
      />
    );
  const text = t("firstDays.progress", { count: days.size, need: FIRST_DAYS });
  const first = firstDaysOf(days);
  return (
    <View
      style={styles.row}
      accessible
      role="img"
      aria-label={text}
      testID="first-goal"
    >
      <View style={styles.faces}>
        {Array.from({ length: FIRST_DAYS }, (_, i) => {
          const day = first[i];
          return day ? (
            <Face key={i} level={day.level} size={SIZE} />
          ) : (
            <View key={i} style={styles.empty} />
          );
        })}
      </View>
      <Text variant="footnote" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "center",
      columnGap: 12,
      rowGap: 4,
    },
    faces: { flexDirection: "row", gap: 6 },
    text: { color: colors.textSecondary },
    empty: {
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      backgroundColor: colors.fill,
    },
  });
