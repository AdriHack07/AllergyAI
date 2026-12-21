import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon } from "./Icon";
import { PrimaryButton } from "./PrimaryButton";
import { Text } from "./Text";

export function ErrorFallback({ retry }: { retry: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={styles.container} accessibilityRole="alert">
      <Icon name="warning" size={32} color={colors.danger} />
      <Text variant="headline" style={styles.title}>
        {t("app.error.title")}
      </Text>
      <PrimaryButton label={t("app.error.retry")} onPress={retry} />
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 16,
      padding: 24,
      backgroundColor: colors.bg,
    },
    title: { color: colors.text, textAlign: "center" },
  });
