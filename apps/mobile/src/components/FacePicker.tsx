import {
  Animated,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useTranslation } from "react-i18next";
import { focusRing } from "../theme/focusRing";
import { haptics, usePressScale } from "../theme/motion";
import type { PressState } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Face, type Level } from "./Face";
import { Text } from "./Text";

/** Room a face and its word need (times the text size); else the row wraps. */
const MIN_WIDTH = 72;

function FaceButton({
  level,
  size,
  selected,
  dimmed,
  onPress,
}: {
  level: Level;
  size: number;
  selected: boolean;
  dimmed: boolean;
  onPress: () => void;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { scale, onPressIn, onPressOut } = usePressScale();
  const { fontScale } = useWindowDimensions();
  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      aria-label={t(`log.severityLevel.${String(level)}`)}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      testID={`face-${String(level)}`}
      style={({ focused }: PressState) => [
        styles.button,
        { minWidth: MIN_WIDTH * fontScale },
        focused && focusRing(colors.focus),
      ]}
    >
      <Animated.View
        style={[dimmed && styles.dimmed, { transform: [{ scale }] }]}
      >
        <View style={[styles.ring, selected && styles.selected]}>
          <Face level={level} size={size} />
        </View>
      </Animated.View>
      <Text
        variant="subhead"
        style={[styles.word, selected && styles.selectedWord]}
      >
        {t(`log.severityLevel.${String(level)}`)}
      </Text>
    </Pressable>
  );
}

/** The one scale of the app: a face and its word per level. */
export function FacePicker({
  label,
  levels = [0, 1, 2, 3],
  value,
  size = 64,
  onChange,
}: {
  /** Accessible name of the group. */
  label: string;
  levels?: readonly Level[];
  value: Level | null;
  size?: number;
  onChange: (level: Level) => void;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View role="radiogroup" aria-label={label} style={styles.row}>
      {levels.map((level) => (
        <FaceButton
          key={level}
          level={level}
          size={size}
          selected={value === level}
          dimmed={value !== null && value !== level}
          onPress={() => {
            onChange(level);
          }}
        />
      ))}
    </View>
  );
}

const makeStyles = ({ colors }: { colors: { text: string } }) =>
  StyleSheet.create({
    row: { flexDirection: "row", flexWrap: "wrap" },
    button: {
      flex: 1,
      alignItems: "center",
      gap: 4,
      paddingVertical: 4,
      borderRadius: 24,
    },
    ring: {
      padding: 3,
      borderWidth: 2,
      borderColor: "transparent",
      borderRadius: 999,
    },
    // The ring marks the choice without relying on colour or fading alone.
    selected: { borderColor: colors.text },
    dimmed: { opacity: 0.55 },
    word: { textAlign: "center" },
    selectedWord: { fontWeight: "700" },
  });
