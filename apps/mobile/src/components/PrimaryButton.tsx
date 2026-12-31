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
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export interface PillButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  testID?: string;
  /** Not pressable; announced as disabled. */
  disabled?: boolean;
}

export type ButtonVariant = "primary" | "secondary" | "plain" | "danger";

/** The full-pill button behind `PrimaryButton` and `Button`. */
export function PillButton({
  label,
  onPress,
  icon,
  testID,
  disabled = false,
  variant,
}: PillButtonProps & { variant: ButtonVariant }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { scale, onPressIn, onPressOut } = usePressScale();
  const color = disabled
    ? colors.textSecondary
    : {
        primary: colors.onPrimary,
        secondary: colors.onPrimarySoft,
        plain: colors.primary,
        danger: colors.onDangerFill,
      }[variant];
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        role="button"
        aria-label={label}
        aria-disabled={disabled}
        disabled={disabled}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        testID={testID}
        style={({ focused }: PressState) => [
          styles.base,
          styles[variant],
          disabled && styles.disabled,
          focused && focusRing(colors.focus),
        ]}
      >
        {icon !== undefined && <Icon name={icon} size={20} color={color} />}
        <Text variant="button" style={[styles.text, { color }]}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/** The one main action of a screen. */
export function PrimaryButton(props: PillButtonProps) {
  return <PillButton {...props} variant="primary" />;
}

const makeStyles = ({ colors, shadows }: Theme) =>
  StyleSheet.create({
    base: {
      minHeight: MIN_TOUCH_TARGET,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingHorizontal: 24,
      paddingVertical: 10,
      borderRadius: radii.full,
    },
    primary: {
      minHeight: heights.primaryButton,
      backgroundColor: colors.primary,
      boxShadow: shadows.primaryButton,
    },
    secondary: { backgroundColor: colors.primarySoft },
    /** Text only: the quiet way out beside a main action. */
    plain: {},
    danger: { backgroundColor: colors.dangerFill },
    disabled: { backgroundColor: colors.fill, boxShadow: "none" },
    text: { textAlign: "center", flexShrink: 1 },
  });
