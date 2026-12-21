import { Animated, Pressable, StyleSheet, View } from "react-native";
import { haptics, usePressScale } from "../theme/motion";
import { focusRing } from "../theme/focusRing";
import { heights, radii, type PressState, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon } from "./Icon";
import { Text } from "./Text";

interface PillProps {
  level: 0 | 1 | 2 | 3;
  label: string;
  selected: boolean;
  onPress: () => void;
}

function SeverityPill({ level, label, selected, onPress }: PillProps) {
  const styles = useStyles(makeStyles);
  const { colors, severity } = useTheme();
  const { scale, onPressIn, onPressOut } = usePressScale();
  const { fill, text } = severity[level];
  return (
    <Animated.View style={[styles.slot, { transform: [{ scale }] }]}>
      <Pressable
        role="radio"
        aria-checked={selected}
        aria-label={label}
        onPress={() => {
          haptics.light();
          onPress();
        }}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        testID={`severity-${String(level)}`}
        style={({ focused }: PressState) => [
          styles.ring,
          selected && styles.ringSelected,
          focused && focusRing(colors.focus),
        ]}
      >
        <View style={[styles.pill, { backgroundColor: fill }]}>
          {selected && <Icon name="check" size={14} color={text} />}
          <Text
            variant="footnote"
            style={[styles.text, selected && styles.strong, { color: text }]}
          >
            {label}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** Four pills on the severity scale; the word is always shown. */
export function SeverityPicker({
  value,
  labels,
  onChange,
}: {
  value: number | null;
  labels: readonly [string, string, string, string];
  onChange: (level: number) => void;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.row}>
      {([0, 1, 2, 3] as const).map((level) => (
        <SeverityPill
          key={level}
          level={level}
          label={labels[level]}
          selected={value === level}
          onPress={() => {
            onChange(level);
          }}
        />
      ))}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    // The 2 pt ring and gap sit around each pill, so the visible gap stays 8.
    row: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
    slot: { flexGrow: 1, flexBasis: 80 },
    ring: {
      borderWidth: 2,
      borderColor: "transparent",
      borderRadius: radii.full,
      padding: 2,
    },
    ringSelected: { borderColor: colors.text },
    pill: {
      minHeight: heights.severityPill,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      paddingHorizontal: 2,
      borderRadius: radii.full,
    },
    text: { textAlign: "center", flexShrink: 1 },
    strong: { fontWeight: "700" },
  });
