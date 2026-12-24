import {
  Animated,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { focusRing } from "../theme/focusRing";
import { haptics, usePop, usePressScale } from "../theme/motion";
import type { PressState, Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

/** Narrower than this (times the text size) the pills stack in one column. */
const MIN_WIDTH = 140;

/** Compact symptom button. Chosen: filled, and its icon turns into a check. */
export function SymptomPill({
  label,
  icon,
  selected,
  role = "checkbox",
  onPress,
  testID,
}: {
  label: string;
  icon: IconName;
  selected: boolean;
  /** "button" for "Other", which opens a list. */
  role?: "checkbox" | "button";
  onPress: () => void;
  testID?: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { scale, onPressIn, onPressOut } = usePressScale();
  const pop = usePop(selected);
  const { fontScale } = useWindowDimensions();
  return (
    <Animated.View
      style={[
        styles.slot,
        { minWidth: MIN_WIDTH * fontScale, transform: [{ scale }] },
      ]}
    >
      <Pressable
        role={role}
        aria-checked={role === "checkbox" ? selected : undefined}
        aria-label={label}
        onPress={() => {
          haptics.selection();
          onPress();
        }}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        testID={testID}
        style={({ focused }: PressState) => [
          styles.pill,
          selected && styles.selected,
          focused && focusRing(colors.focus),
        ]}
      >
        <Animated.View style={{ transform: [{ scale: pop }] }}>
          <View style={[styles.badge, selected && styles.badgeSelected]}>
            <Icon
              name={selected ? "check" : icon}
              size={20}
              color={selected ? colors.primary : colors.text}
            />
          </View>
        </Animated.View>
        <Text
          variant="callout"
          style={[styles.label, selected && styles.labelSelected]}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    slot: { flexGrow: 1, flexBasis: "45%" },
    pill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      minHeight: 50,
      paddingVertical: 4,
      paddingLeft: 6,
      paddingRight: 12,
      borderRadius: 25,
      backgroundColor: colors.surface,
    },
    selected: { backgroundColor: colors.primary },
    badge: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.fill,
    },
    badgeSelected: { backgroundColor: colors.onPrimary },
    label: { flexShrink: 1, fontWeight: "600" },
    labelSelected: { color: colors.onPrimary },
  });
