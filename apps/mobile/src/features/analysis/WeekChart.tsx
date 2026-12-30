import { useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  Animated,
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type KeyDownEvent,
} from "react-native";
import { Text } from "../../components/Text";
import { useGrow } from "../../theme/grow";
import { haptics } from "../../theme/motion";
import { illustration, type Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";

export interface Week {
  key: string;
  episodes: number;
  /** Average pollen that week, null without data. Left out while the analysis is locked. */
  pollen?: number | null;
  /** Both numbers in words, for screen readers. */
  spoken: string;
}

const EPISODES_HEIGHT = 56;
const POLLEN_HEIGHT = 36;
const STUB = 3;

/**
 * Episodes a week with the average pollen under them, each on its own scale. The whole
 * chart is one control: tap or drag along it to read a week, or use the arrow keys.
 */
export function WeekChart({
  label,
  weeks,
  selected,
  onSelect,
  testID,
}: {
  label: string;
  weeks: readonly Week[];
  selected: number | null;
  onSelect: (index: number | null) => void;
  testID: string;
}) {
  const styles = useStyles(makeStyles);
  const grow = useGrow(weeks.length);
  const width = useRef(1);
  const maxEpisodes = Math.max(1, ...weeks.map((w) => w.episodes));
  const maxPollen = Math.max(1, ...weeks.map((w) => w.pollen ?? 0));
  const last = weeks.length - 1;

  const go = (index: number | null) => {
    if (index === selected) return;
    haptics.light();
    onSelect(index);
  };
  const indexAt = (e: GestureResponderEvent) =>
    Math.min(
      last,
      Math.max(
        0,
        Math.floor((e.nativeEvent.locationX / width.current) * weeks.length),
      ),
    );
  const step = (by: 1 | -1) => {
    go(selected === null ? last : Math.min(last, Math.max(0, selected + by)));
  };
  const now = selected ?? last;

  return (
    <View
      accessible
      role="slider"
      aria-label={label}
      aria-valuemin={1}
      aria-valuemax={weeks.length}
      aria-valuenow={now + 1}
      aria-valuetext={weeks[now]?.spoken}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => {
        step(e.nativeEvent.actionName === "increment" ? 1 : -1);
      }}
      {...(Platform.OS === "web"
        ? {
            tabIndex: 0 as const,
            onKeyDown: (e: KeyDownEvent) => {
              const { key } = e.nativeEvent;
              if (key === "ArrowRight" || key === "ArrowLeft") {
                e.preventDefault();
                step(key === "ArrowRight" ? 1 : -1);
              } else if (key === "Escape") go(null);
            },
          }
        : {})}
      onLayout={(e) => {
        width.current = Math.max(1, e.nativeEvent.layout.width);
      }}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => {
        const index = indexAt(e);
        // Tapping the week on show goes back to the total.
        go(index === selected ? null : index);
      }}
      onResponderMove={(e) => {
        go(indexAt(e));
      }}
      style={styles.chart}
      testID={testID}
    >
      <View style={styles.plot} pointerEvents="none">
        {weeks.map((w, i) => (
          <View
            key={w.key}
            style={[
              styles.column,
              selected !== null && selected !== i && styles.dimmed,
            ]}
          >
            <View style={styles.episodes}>
              <Animated.View
                testID={`${testID}-bar`}
                style={[
                  styles.bar,
                  w.episodes > 0
                    ? {
                        height: (w.episodes / maxEpisodes) * EPISODES_HEIGHT,
                        transform: [{ scaleY: grow[i] ?? 1 }],
                      }
                    : styles.stub,
                ]}
              />
            </View>
            {w.pollen !== undefined && (
              <View style={styles.pollen}>
                <View
                  style={[
                    styles.bar,
                    w.pollen
                      ? [
                          styles.pollenBar,
                          {
                            height: Math.max(
                              STUB,
                              (w.pollen / maxPollen) * POLLEN_HEIGHT,
                            ),
                          },
                        ]
                      : styles.stub,
                  ]}
                />
              </View>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Names the two rows of bars. */
export function ChartLegend({ pollen }: { pollen: string }) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const item = (text: string, bar: object) => (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, bar]} />
      <Text variant="footnote" style={styles.legendText}>
        {text}
      </Text>
    </View>
  );
  return (
    <View style={styles.legend}>
      {item(t("trends.weeklyTitle"), styles.symptomsBar)}
      {item(t("analysis.averageOf", { pollen }), styles.pollenBar)}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    chart: { minHeight: EPISODES_HEIGHT },
    plot: { flexDirection: "row", gap: 6 },
    column: { flex: 1, gap: 8 },
    dimmed: { opacity: 0.35 },
    episodes: { height: EPISODES_HEIGHT, justifyContent: "flex-end" },
    pollen: { height: POLLEN_HEIGHT, justifyContent: "flex-end" },
    bar: {
      borderRadius: 5,
      backgroundColor: colors.symptoms,
      transformOrigin: "bottom",
    },
    stub: { height: STUB, backgroundColor: colors.fill },
    legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 16 },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
    legendText: { color: colors.textSecondary },
    swatch: { width: 10, height: 10, borderRadius: 3 },
    symptomsBar: { backgroundColor: colors.symptoms },
    pollenBar: { backgroundColor: illustration.pollen },
  });
