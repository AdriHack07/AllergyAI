import { Pressable, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { MIN_TOUCH_TARGET, type PressState, type Theme } from "../theme/tokens";
import { focusRing } from "../theme/focusRing";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon } from "./Icon";
import { Text } from "./Text";

/** iOS-style back button: a chevron and the name of the screen it leads to. */
export function BackButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("common.backTo", { screen: label })}
      onPress={onPress}
      testID="screen-back"
      style={({ focused }: PressState) => [
        styles.button,
        focused && focusRing(colors.focus),
      ]}
    >
      <Icon name="chevronLeft" size={22} color={colors.primary} />
      <Text variant="body" style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    button: {
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: 2,
      minHeight: MIN_TOUCH_TARGET,
      paddingRight: 12,
      borderRadius: 999,
    },
    label: { color: colors.primary },
  });
