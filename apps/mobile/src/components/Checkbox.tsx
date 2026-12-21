import { Pressable, StyleSheet, View } from "react-native";
import {
  MIN_TOUCH_TARGET,
  radii,
  type PressState,
  type Theme,
} from "../theme/tokens";
import { focusRing } from "../theme/focusRing";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon } from "./Icon";
import { Text } from "./Text";

interface CheckboxProps {
  label: string;
  /** Short tag under the label, e.g. "Required". */
  note?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  testID?: string;
}

/** Labelled checkbox row. State is shown by a box mark, not colour alone. */
export function Checkbox({
  label,
  note,
  checked,
  onChange,
  disabled = false,
  testID,
}: CheckboxProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={checked}
      aria-label={note ? `${label} ${note}` : label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => {
        onChange(!checked);
      }}
      testID={testID}
      style={({ focused }: PressState) => [
        styles.row,
        focused && focusRing(colors.focus),
      ]}
    >
      <View style={[styles.box, checked && styles.boxChecked]}>
        {checked && (
          <Icon
            name="check"
            size={20}
            strokeWidth={3}
            color={colors.onPrimary}
          />
        )}
      </View>
      <View style={styles.texts}>
        <Text style={styles.label}>{label}</Text>
        {note && (
          <Text variant="subhead" style={styles.note}>
            {note}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      minHeight: MIN_TOUCH_TARGET,
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
      padding: 14,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    box: {
      width: 28,
      height: 28,
      borderRadius: radii.iconBadge,
      borderWidth: 2,
      borderColor: colors.textSecondary,
      alignItems: "center",
      justifyContent: "center",
    },
    boxChecked: {
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    texts: { flex: 1, gap: 2 },
    label: { color: colors.text },
    note: { color: colors.textSecondary },
  });
