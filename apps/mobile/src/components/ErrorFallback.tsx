import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { colors, MIN_TOUCH_TARGET, spacing, typography } from "../theme/tokens";

export function ErrorFallback({ retry }: { retry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.container} accessibilityRole="alert">
      <Text style={styles.title}>{t("app.error.title")}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("app.error.retry")}
        onPress={retry}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{t("app.error.retry")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.lg,
  },
  title: { ...typography.title, color: colors.text, textAlign: "center" },
  button: {
    minHeight: MIN_TOUCH_TARGET,
    minWidth: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.lg,
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  buttonText: { ...typography.label, color: colors.onPrimary },
});
