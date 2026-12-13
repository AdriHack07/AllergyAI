import { StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { colors, typography } from "../theme/tokens";
import { Screen } from "./Screen";

export function PlaceholderScreen({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  return (
    <Screen title={t(titleKey)}>
      <Text style={styles.body}>{t("placeholder.comingSoon")}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.textMuted },
});
