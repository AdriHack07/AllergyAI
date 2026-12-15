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
  /** Not pressable; announced as disabled. */
  disabled?: boolean;
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  testID,
}: ButtonProps) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      onPress={onPress}
      disabled={disabled}
      aria-disabled={disabled}
      testID={testID}
      style={({ focused }: PressState) => [
        styles.base,
        styles[variant],
        disabled && styles.disabled,
        focused && styles.focused,
      ]}
    >
      <Text style={[styles.text, styles[`${variant}Text`]]}>{label}</Text>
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
  disabled: { opacity: 0.5 },
  focused: {
    outlineWidth: 3,
    outlineColor: colors.focus,
    outlineStyle: "solid",
  },
  text: { ...typography.label, fontSize: 16 },
  primaryText: { color: colors.onPrimary },
  secondaryText: { color: colors.primary },
  dangerText: { color: colors.onDanger },
});
