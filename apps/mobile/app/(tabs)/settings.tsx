import { StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../src/auth";
import { Button } from "../../src/components/Button";
import { Screen } from "../../src/components/Screen";
import { colors, typography } from "../../src/theme/tokens";

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { client, state } = useAuth();
  return (
    <Screen title={t("nav.settings")}>
      {state.status === "signedIn" && state.session.email && (
        <Text style={styles.body}>
          {t("auth.signedInAs", { email: state.session.email })}
        </Text>
      )}
      <Text style={styles.muted}>{t("placeholder.comingSoon")}</Text>
      <Button
        label={t("auth.signOut")}
        variant="secondary"
        onPress={() => void client.signOut()}
        testID="sign-out"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.text },
  muted: { ...typography.body, color: colors.textMuted },
});
