import { Animated, Pressable, StyleSheet, View } from "react-native";
import { focusRing } from "../theme/focusRing";
import { usePressScale } from "../theme/motion";
import { radii, type PressState, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon } from "./Icon";
import { Text } from "./Text";

/** Where the text column starts: padding, severity circle, gap. */
export const EPISODE_ROW_INSET = 64;

/** One episode in a day's `ListGroup`. Severity is written out, never colour alone. */
export function EpisodeRow({
  level,
  symptoms,
  severity,
  context,
  time,
  notSynced,
  redFlag,
  onPress,
  testID,
}: {
  level: number;
  symptoms: string;
  severity: string;
  /** The most notable thing recorded around the episode. */
  context?: string;
  time: string;
  notSynced?: string;
  redFlag?: string;
  onPress: () => void;
  testID?: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors, severity: scaleColors } = useTheme();
  const { scale, onPressIn, onPressOut } = usePressScale();
  const { fill, text } = scaleColors[level] ?? scaleColors[0];
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        role="link"
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        testID={testID}
        style={({ focused }: PressState) => [
          styles.row,
          focused && focusRing(colors.focus),
        ]}
      >
        {/* The number repeats the severity text, so screen readers skip it. */}
        <View
          style={[styles.circle, { backgroundColor: fill }]}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text variant="button" style={{ color: text }}>
            {String(level)}
          </Text>
        </View>
        <View style={styles.body}>
          <Text variant="headline">{symptoms}</Text>
          {/* One paragraph, so the separator never starts a wrapped line alone. */}
          <Text variant="subhead" style={styles.secondary}>
            <Text variant="subhead" style={styles.secondary}>
              {severity}
            </Text>
            {context !== undefined && ` · ${context}`}
          </Text>
          {notSynced !== undefined && (
            <Text variant="subhead" style={styles.secondary}>
              {`⟳ ${notSynced}`}
            </Text>
          )}
          {redFlag !== undefined && (
            <Text variant="subhead" style={styles.redFlag}>
              {`⚠ ${redFlag}`}
            </Text>
          )}
        </View>
        <Text variant="subhead" style={styles.secondary}>
          {time}
        </Text>
        <Icon name="chevronRight" size={16} color={colors.chevron} />
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      minHeight: 60,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    circle: {
      width: 36,
      height: 36,
      borderRadius: radii.full,
      alignItems: "center",
      justifyContent: "center",
    },
    body: { flex: 1, gap: 2 },
    secondary: { color: colors.textSecondary },
    redFlag: { color: colors.danger },
  });
