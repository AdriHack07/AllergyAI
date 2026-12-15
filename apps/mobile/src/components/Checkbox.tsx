import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  colors,
  MIN_TOUCH_TARGET,
  spacing,
  typography,
  type PressState,
} from "../theme/tokens";

interface CheckboxProps {
  label: string;
  /** Short tag under the label, e.g. "Required". */
  note?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  testID?: string;
}

/** Labelled checkbox. State is shown by a box mark, not colour alone. */
export function Checkbox({
  label,
  note,
  checked,
  onChange,
  testID,
}: CheckboxProps) {
  return (
    <Pressable
      role="checkbox"
      aria-checked={checked}
      aria-label={note ? `${label} ${note}` : label}
      onPress={() => {
        onChange(!checked);
      }}
      testID={testID}
      style={({ focused }: PressState) => [
        styles.row,
        focused && styles.focused,
      ]}
    >
      <View style={[styles.box, checked && styles.boxChecked]}>
        <Text style={styles.mark}>{checked ? "✓" : ""}</Text>
      </View>
      <View style={styles.texts}>
        <Text style={styles.label}>{label}</Text>
        {note && <Text style={styles.note}>{note}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  focused: {
    outlineWidth: 3,
    outlineColor: colors.focus,
    outlineStyle: "solid",
  },
  box: {
    width: 28,
    height: 28,
    marginTop: 2,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  boxChecked: { borderColor: colors.primary, backgroundColor: colors.selected },
  mark: { ...typography.label, color: colors.text, fontWeight: "700" },
  texts: { flex: 1, gap: 2 },
  label: { ...typography.body, color: colors.text },
  note: {
    ...typography.body,
    fontSize: 14,
    color: colors.textMuted,
    fontWeight: "600",
  },
});
