import { Animated, Pressable, StyleSheet } from "react-native";
import {
  heights,
  MIN_TOUCH_TARGET,
  radii,
  type PressState,
  type Theme,
} from "../theme/tokens";
import { usePressScale } from "../theme/motion";
import { focusRing } from "../theme/focusRing";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon } from "./Icon";
import { Text } from "./Text";

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** "checkbox" for multi-select groups, "radio" for single choice. */
  role: "checkbox" | "radio";
  disabled?: boolean;
  testID?: string;
}

/**
 * Toggle chip: a 34 pt pill inside a 44 pt touch target. Selection is shown by a check
 * icon as well as the fill, not colour alone. Long labels wrap inside the pill.
 */
export function Chip({
  label,
  selected,
  onPress,
  role,
  disabled = false,
  testID,
}: ChipProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { scale, onPressIn, onPressOut } = usePressScale();
  return (
    <Pressable
      role={role}
      aria-checked={selected}
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      testID={testID}
      style={({ focused }: PressState) => [
        styles.target,
        focused && focusRing(colors.focus),
      ]}
    >
      <Animated.View
        style={[
          styles.pill,
          selected && styles.selected,
          { transform: [{ scale }] },
        ]}
      >
        {selected && <Icon name="check" size={16} color={colors.onPrimary} />}
        <Text
          variant="subhead"
          style={[
            styles.text,
            selected && styles.selectedText,
            disabled && !selected && styles.disabledText,
          ]}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    target: {
      minHeight: MIN_TOUCH_TARGET,
      minWidth: MIN_TOUCH_TARGET,
      maxWidth: "100%",
      justifyContent: "center",
      borderRadius: radii.full,
    },
    pill: {
      minHeight: heights.filterChip,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      paddingHorizontal: 14,
      paddingVertical: 4,
      borderRadius: radii.group,
      backgroundColor: colors.fill,
    },
    selected: { backgroundColor: colors.primary },
    text: { color: colors.text, flexShrink: 1 },
    selectedText: { color: colors.onPrimary },
    disabledText: { color: colors.textSecondary },
  });
