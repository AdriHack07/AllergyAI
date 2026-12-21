import { Animated, StyleSheet, View } from "react-native";
import { useGrow } from "../theme/grow";
import { type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import type { Bar } from "./BarList";
import { Text } from "./Text";

const HEIGHT = 96;
const STUB = 4;

/**
 * Vertical bars with only the first and last label. The whole chart has a text
 * alternative (`summary`) that is both the accessible label and visible under it.
 */
export function BarChart({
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
  const styles = useStyles(makeStyles);
  const grow = useGrow(bars.length);
  return (
    <View style={styles.wrap}>
      <View accessible role="img" aria-label={summary} testID={testID}>
        <View style={styles.plot} aria-hidden>
          {bars.map((b, i) => (
            <View key={b.key} style={styles.column}>
              <Animated.View
                testID={testID && `${testID}-bar`}
                style={[
                  b.value > 0 ? styles.bar : styles.stub,
                  b.value > 0 && {
                    height: Math.max(STUB, (b.value / max) * HEIGHT),
                    transform: [{ scaleY: grow[i] ?? 1 }],
                  },
                ]}
              />
            </View>
          ))}
        </View>
        <View style={styles.labels} aria-hidden>
          <Text variant="footnote" style={styles.secondary}>
            {bars[0]?.label}
          </Text>
          <Text variant="footnote" style={styles.secondary}>
            {bars[bars.length - 1]?.label}
          </Text>
        </View>
      </View>
      <Text variant="subhead" style={styles.secondary}>
        {summary}
      </Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    wrap: { gap: 8 },
    plot: {
      flexDirection: "row",
      alignItems: "flex-end",
      height: HEIGHT,
      gap: 7,
    },
    column: { flex: 1 },
    bar: {
      borderRadius: 5,
      backgroundColor: colors.primary,
      transformOrigin: "bottom",
    },
    stub: { height: STUB, borderRadius: 2, backgroundColor: colors.fill },
    labels: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 4,
    },
    secondary: { color: colors.textSecondary },
  });
