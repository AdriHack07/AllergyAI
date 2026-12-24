import { Pressable, StyleSheet, View } from "react-native";
import { focusRing } from "../theme/focusRing";
import { haptics } from "../theme/motion";
import { MIN_TOUCH_TARGET, type PressState, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Text } from "./Text";

/** iOS-style segmented control: one of a few short choices. */
export function Segments<T extends string | number>({
  label,
  options,
  value,
  onChange,
  testID,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  testID: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View role="radiogroup" aria-label={label} style={styles.track}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          onPress={() => {
            haptics.light();
            onChange(o.value);
          }}
          testID={`${testID}-${String(o.value)}`}
          style={({ focused }: PressState) => [
            styles.segment,
            o.value === value && styles.selected,
            focused && focusRing(colors.focus),
          ]}
        >
          <Text
            variant="headline"
            // Side by side by design, so there is a limit to how far they can grow.
            maxFontSizeMultiplier={1.4}
            style={styles.label}
          >
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const makeStyles = ({ colors, shadows }: Theme) =>
  StyleSheet.create({
    track: {
      flexDirection: "row",
      padding: 2,
      borderRadius: 999,
      backgroundColor: colors.fill,
    },
    segment: {
      flex: 1,
      minHeight: MIN_TOUCH_TARGET,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 999,
    },
    selected: { backgroundColor: colors.raised, boxShadow: shadows.segment },
    label: { textAlign: "center" },
  });
