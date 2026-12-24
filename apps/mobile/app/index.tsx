import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../src/auth";
import { useConsent } from "../src/consent";
import { useTheme } from "../src/theme/useTheme";
import Onboarding from "./onboarding";

/**
 * Every start of the app lands here. Someone who has set it up goes straight to Today; everyone
 * else gets the welcome screen. It is rendered, not redirected to: a <Redirect> doesn't fire
 * when the auth guard (app/_layout.tsx) sends a signed-out user back to "/".
 */
export default function Start() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { state: auth } = useAuth();
  const { state: consent } = useConsent();
  if (auth.status !== "signedIn") return <Onboarding />;
  if (consent.status === "loading")
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          accessibilityLabel={t("common.loading")}
          color={colors.primary}
        />
      </View>
    );
  if (consent.status === "ready" && consent.active.has("health_data"))
    return <Redirect href="/log" />;
  return <Onboarding />;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
});
