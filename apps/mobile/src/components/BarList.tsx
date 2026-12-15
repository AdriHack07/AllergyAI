import { StyleSheet, Text, View } from "react-native";
import { colors, spacing, typography } from "../theme/tokens";

export interface Bar {
  key: string;
  label: string;
  value: number;
  /** What the value means in words, shown next to the bar. */
  valueText: string;
}

/**
 * Horizontal bar list. Every bar has its value in text, and the whole chart has a text
 * alternative (`summary`) that is both the accessible label and visible under the chart.
 */
export function BarList({
  bars,
  max,
  summary,
  testID,
}: {
  bars: readonly Bar[];
  max: number;
  summary: string;
  testID?: string;
}) {
  return (
    <View style={styles.wrap}>
      <View
        accessible
        role="img"
        aria-label={summary}
        testID={testID}
        style={styles.chart}
      >
        {bars.map((b) => (
          <View key={b.key} style={styles.row}>
            <Text style={styles.label} aria-hidden>
              {b.label}
            </Text>
            <View style={styles.track} aria-hidden>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${String(max > 0 ? Math.round((b.value / max) * 100) : 0)}%`,
                  },
                ]}
              />
            </View>
            <Text style={styles.value} aria-hidden>
              {b.valueText}
            </Text>
          </View>
        ))}
      </View>
      <Text style={styles.summary}>{summary}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  chart: { gap: spacing.xs },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  label: { ...typography.label, color: colors.text, width: 96 },
  track: {
    flex: 1,
    height: 16,
    borderRadius: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  fill: { height: "100%", backgroundColor: colors.primary },
  value: { ...typography.label, color: colors.text, minWidth: 72 },
  summary: { ...typography.body, color: colors.textMuted },
});
