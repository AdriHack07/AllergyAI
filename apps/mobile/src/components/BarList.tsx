import { Animated, StyleSheet, View } from "react-native";
import { useGrow } from "../theme/grow";
import { type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { textStyle } from "../theme/typography";
import { Text } from "./Text";

export interface Bar {
  key: string;
  label: string;
  value: number;
  /** What the value means in words, shown next to the bar. */
  valueText: string;
}

/**
 * Horizontal bar list. Every bar has its value in text, and the whole chart has a text
 * alternative (`summary`), visible under the chart unless a shorter `note` replaces it.
 */
export function BarList({
  bars,
  max,
  summary,
  note = summary,
  testID,
}: {
  bars: readonly Bar[];
  max: number;
  /** Everything the chart says, for screen readers. */
  summary: string;
  /** Visible line under the bars, where the summary would only repeat them. */
  note?: string;
  testID?: string;
}) {
  const styles = useStyles(makeStyles);
  const grow = useGrow(bars.length);
  return (
    <View style={styles.wrap}>
      <View
        accessible
        role="img"
        aria-label={summary}
        testID={testID}
        style={styles.chart}
      >
        {/* Each bar has its own line, so every track is the same width. */}
        {bars.map((b, i) => (
          <View key={b.key} style={styles.row}>
            <View style={styles.caption} aria-hidden>
              <Text variant="subhead" style={styles.label}>
                {b.label}
              </Text>
              <Text variant="subhead">{b.valueText}</Text>
            </View>
            <View style={styles.track} aria-hidden>
              <Animated.View
                testID={testID && `${testID}-bar`}
                style={[
                  styles.fill,
                  {
                    width: `${String(max > 0 ? Math.round((b.value / max) * 100) : 0)}%`,
                    transform: [{ scaleX: grow[i] ?? 1 }],
                  },
                ]}
              />
            </View>
          </View>
        ))}
      </View>
      <Text variant="subhead" style={styles.summary}>
        {note}
      </Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    wrap: { gap: 8 },
    chart: { gap: 8 },
    row: { gap: 4 },
    caption: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: 8,
    },
    label: textStyle("subhead", { strong: true }),
    track: {
      height: 14,
      borderRadius: 5,
      backgroundColor: colors.fill,
      overflow: "hidden",
    },
    fill: {
      height: "100%",
      borderRadius: 5,
      backgroundColor: colors.symptoms,
      transformOrigin: "left",
    },
    summary: { color: colors.textSecondary },
  });
