import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useBackend } from "../backend";
import { colors, spacing, typography } from "../theme/tokens";

/** Visible "Demo mode" marker whenever the mock backend is active (DECISIONS D13/D14). */
export function DemoBanner() {
  const { t } = useTranslation();
  const backend = useBackend();
  if (backend.mode !== "mock") return null;
  return (
    <View
      style={styles.bar}
      accessibilityRole="text"
      accessibilityLabel={t("demo.marker")}
      testID="demo-banner"
    >
      <Text style={styles.text}>{t("demo.marker")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.demo,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  text: { ...typography.label, color: colors.onDemo, textAlign: "center" },
});
