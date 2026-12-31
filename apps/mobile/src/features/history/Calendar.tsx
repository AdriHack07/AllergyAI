import { useMemo } from "react";
import {
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useTranslation } from "react-i18next";
import { Face, type Level } from "../../components/Face";
import { Text } from "../../components/Text";
import { isLocale } from "../../i18n";
import { dateTag } from "../../i18n/region";
import { focusRing } from "../../theme/focusRing";
import { haptics } from "../../theme/motion";
import {
  MIN_TOUCH_TARGET,
  type PressState,
  type Theme,
} from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { useTheme } from "../../theme/useTheme";
import { dateOfKey, monthGrid, weekOf } from "./calendar";

interface CalendarProps {
  selected: string;
  /** The last day that can be opened; later ones are off. */
  latest: string;
  levelOf: (day: string) => Level | null;
  onSelect: (day: string) => void;
}

/** Toggle state in each platform's own words. */
const pressedProps = (pressed: boolean) =>
  Platform.OS === "web"
    ? { "aria-pressed": pressed }
    : { accessibilityState: { selected: pressed } };

/** Texts for one day: the weekday's short form, and what a screen reader says. */
function useDayTexts() {
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  return useMemo(() => {
    const narrow = new Intl.DateTimeFormat(dateTag(locale), {
      weekday: "narrow",
      timeZone: "UTC",
    });
    const full = new Intl.DateTimeFormat(dateTag(locale), {
      dateStyle: "full",
      timeZone: "UTC",
    });
    return {
      weekday: (day: string) => narrow.format(dateOfKey(day)),
      spoken: (day: string, level: Level | null) =>
        `${full.format(dateOfKey(day))}, ${
          level === null
            ? t("history.none")
            : t(`log.severityLevel.${String(level)}`)
        }`,
    };
  }, [locale, t]);
}

/** One week as faces. Swiping sideways turns the week, like the arrows. */
export function WeekStrip({
  selected,
  latest,
  levelOf,
  onSelect,
  onTurn,
}: CalendarProps & { onTurn: (weeks: 1 | -1) => void }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const texts = useDayTexts();
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 12 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > 40) onTurn(g.dx < 0 ? 1 : -1);
        },
      }),
    [onTurn],
  );
  return (
    <View style={styles.week} {...swipe.panHandlers} testID="history-week">
      {weekOf(selected).map((day) => {
        const level = levelOf(day);
        const future = day > latest;
        return (
          <View
            key={day}
            style={[
              styles.weekDay,
              day === selected && styles.weekDaySelected,
              future && styles.future,
            ]}
          >
            {/* The button above says the full date, so the pieces stay silent. */}
            <View
              style={styles.weekDayContent}
              aria-hidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text
                variant="footnote"
                maxFontSizeMultiplier={MAX_SCALE}
                style={styles.weekday}
              >
                {texts.weekday(day)}
              </Text>
              {level === null ? (
                <View style={styles.empty} />
              ) : (
                <Face level={level} size={FACE} />
              )}
              <Text variant="headline" maxFontSizeMultiplier={MAX_SCALE}>
                {String(Number(day.slice(8)))}
              </Text>
            </View>
            <Pressable
              role="button"
              aria-label={texts.spoken(day, level)}
              {...pressedProps(day === selected)}
              aria-disabled={future}
              disabled={future}
              onPress={() => {
                haptics.light();
                onSelect(day);
              }}
              testID={`day-${day}`}
              style={({ focused }: PressState) => [
                styles.cover,
                focused && focusRing(colors.focus),
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

/** The whole month, one coloured day per entry, with the scale spelled out below. */
export function MonthGrid({
  month,
  selected,
  latest,
  levelOf,
  onSelect,
}: CalendarProps & {
  /** Any day of the month to show. */
  month: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors, severity } = useTheme();
  const { t } = useTranslation();
  const texts = useDayTexts();
  return (
    <View style={styles.month} testID="history-month">
      <View
        style={styles.row}
        aria-hidden
        importantForAccessibility="no-hide-descendants"
      >
        {weekOf(month).map((day) => (
          <Text
            key={day}
            variant="footnote"
            maxFontSizeMultiplier={MAX_SCALE}
            style={[styles.cell, styles.weekday]}
          >
            {texts.weekday(day)}
          </Text>
        ))}
      </View>
      {monthGrid(month).map((week, i) => (
        <View key={i} style={styles.row}>
          {week.map((day, k) => {
            if (day === null) return <View key={k} style={styles.cell} />;
            const level = levelOf(day);
            const future = day > latest;
            const tone = level === null ? null : severity[level];
            return (
              <Pressable
                key={day}
                role="button"
                aria-label={texts.spoken(day, level)}
                {...pressedProps(day === selected)}
                aria-disabled={future}
                disabled={future}
                onPress={() => {
                  haptics.light();
                  onSelect(day);
                }}
                testID={`day-${day}`}
                style={({ focused }: PressState) => [
                  styles.cell,
                  styles.monthDay,
                  future && styles.future,
                  focused && focusRing(colors.focus),
                ]}
              >
                <View
                  style={[styles.ring, day === selected && styles.ringSelected]}
                >
                  <View
                    style={[styles.dot, tone && { backgroundColor: tone.fill }]}
                  >
                    <Text
                      variant="headline"
                      maxFontSizeMultiplier={MAX_SCALE}
                      style={tone && { color: tone.text }}
                    >
                      {String(Number(day.slice(8)))}
                    </Text>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.legend}>
        {([0, 1, 2, 3] as const).map((level) => (
          <View key={level} style={styles.legendItem}>
            <Face level={level} size={22} />
            <Text variant="footnote" style={styles.secondary}>
              {t(`log.severityLevel.${String(level)}`)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const FACE = 34;
/** Seven columns share the width; the chosen day is spelled out below at full size. */
const MAX_SCALE = 1.4;

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    week: { flexDirection: "row" },
    weekDay: { flex: 1, minWidth: 0, borderRadius: 20 },
    weekDayContent: {
      minHeight: 92,
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
    },
    cover: { ...StyleSheet.absoluteFill, borderRadius: 20 },
    weekDaySelected: { backgroundColor: colors.surface },
    future: { opacity: 0.35 },
    empty: {
      width: FACE,
      height: FACE,
      borderRadius: FACE / 2,
      backgroundColor: colors.fill,
    },
    secondary: { color: colors.textSecondary },
    month: { gap: 0 },
    row: { flexDirection: "row" },
    cell: { flex: 1, alignItems: "center", justifyContent: "center" },
    weekday: { color: colors.textSecondary, textAlign: "center" },
    monthDay: { minHeight: MIN_TOUCH_TARGET, borderRadius: 999 },
    ring: {
      padding: 2,
      borderWidth: 2,
      borderColor: "transparent",
      borderRadius: 999,
    },
    ringSelected: { borderColor: colors.text },
    dot: {
      minWidth: 34,
      minHeight: 34,
      borderRadius: 999,
      alignItems: "center",
      justifyContent: "center",
    },
    legend: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: 8,
      paddingTop: 8,
      paddingHorizontal: 4,
    },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  });
