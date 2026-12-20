import { Pressable, StyleSheet, Text } from "react-native";
import {
  colors,
  MIN_TOUCH_TARGET,
  spacing,
  typography,
  type PressState,
} from "../theme/tokens";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  testID?: string;
  /** Not pressable; announced as disabled. */
  disabled?: boolean;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  testID,
  disabled = false,
}: ButtonProps) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ focused }: PressState) => [
        styles.base,
        disabled ? styles.disabled : styles[variant],
        focused && styles.focused,
      ]}
    >
      <Text
        style={[
          styles.text,
          disabled ? styles.disabledText : styles[`${variant}Text`],
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: 8,
    borderWidth: 1,
  },
  primary: { backgroundColor: colors.primary, borderColor: colors.primary },
  secondary: {
    backgroundColor: colors.background,
    borderColor: colors.primary,
  },
  danger: { backgroundColor: colors.danger, borderColor: colors.danger },
  focused: {
    outlineWidth: 3,
    outlineColor: colors.focus,
    outlineStyle: "solid",
  },
  text: { ...typography.label, fontSize: 16, textAlign: "center" },
  primaryText: { color: colors.onPrimary },
  secondaryText: { color: colors.primary },
  dangerText: { color: colors.onDanger },
  disabled: { backgroundColor: colors.surface, borderColor: colors.border },
  disabledText: { color: colors.textMuted },
});
