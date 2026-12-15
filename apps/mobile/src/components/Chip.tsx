import { Pressable, StyleSheet, Text } from "react-native";
import {
  colors,
  MIN_TOUCH_TARGET,
  spacing,
  typography,
  type PressState,
} from "../theme/tokens";

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** "checkbox" for multi-select groups, "radio" for single choice. */
  role: "checkbox" | "radio";
  testID?: string;
}

/** Toggle chip. Selection is shown by a check mark and border, not colour alone. */
export function Chip({ label, selected, onPress, role, testID }: ChipProps) {
  return (
    <Pressable
      role={role}
      aria-checked={selected}
      aria-label={label}
      onPress={onPress}
      testID={testID}
      style={({ focused }: PressState) => [
        styles.chip,
        selected && styles.selected,
        focused && styles.focused,
      ]}
    >
      <Text style={[styles.text, selected && styles.selectedText]}>
        {selected ? `✓ ${label}` : label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    minWidth: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    justifyContent: "center",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.selected,
  },
  focused: {
    outlineWidth: 3,
    outlineColor: colors.focus,
    outlineStyle: "solid",
  },
  text: { ...typography.body, color: colors.text },
  selectedText: { fontWeight: "700" },
});
