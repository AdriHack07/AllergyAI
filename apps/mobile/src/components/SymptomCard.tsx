import { Animated, Pressable, StyleSheet, View } from "react-native";
import { haptics, usePop, usePressScale } from "../theme/motion";
import { focusRing } from "../theme/focusRing";
import { heights, radii, type PressState, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

interface SymptomCardProps {
  label: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}

/** Multi-select card: selection shows as a check circle and fill, not colour alone. */
export function SymptomCard({
  label,
  icon,
  selected,
  onPress,
  testID,
}: SymptomCardProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { scale, onPressIn, onPressOut } = usePressScale();
  const pop = usePop(selected);
  return (
    <Animated.View style={[styles.wrap, { transform: [{ scale }] }]}>
      <Pressable
        role="checkbox"
        aria-checked={selected}
        aria-label={label}
        onPress={() => {
          haptics.selection();
          onPress();
        }}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        testID={testID}
        style={({ focused }: PressState) => [
          styles.card,
          selected && styles.selected,
          focused && focusRing(colors.focus),
        ]}
      >
        <View style={styles.top}>
          <View style={[styles.badge, selected && styles.badgeSelected]}>
            <Icon
              name={icon}
              size={18}
              color={selected ? colors.onPrimary : colors.onNeutralBadge}
            />
          </View>
          {selected && (
            <Animated.View
              style={[styles.check, { transform: [{ scale: pop }] }]}
            >
              <Icon name="check" size={14} color={colors.onPrimary} />
            </Animated.View>
          )}
        </View>
        <Text
          variant="headline"
          style={selected ? styles.selectedText : undefined}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    wrap: { flexGrow: 1 },
    card: {
      flexGrow: 1,
      minHeight: heights.symptomCard,
      justifyContent: "space-between",
      gap: 8,
      padding: 12,
      borderRadius: radii.symptomCard,
      backgroundColor: colors.surface,
    },
    selected: { backgroundColor: colors.primarySoft },
    top: { flexDirection: "row", justifyContent: "space-between" },
    badge: {
      width: 32,
      height: 32,
      borderRadius: radii.full,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.neutralBadge,
    },
    badgeSelected: { backgroundColor: colors.primary },
    check: {
      width: 22,
      height: 22,
      borderRadius: radii.full,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primary,
    },
    selectedText: { color: colors.onPrimarySoft },
  });
