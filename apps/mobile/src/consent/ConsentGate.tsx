import { Redirect } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { ContextCatchUp } from "../backend";
import { useTheme } from "../theme/useTheme";
import { useConsent } from "./index";

/**
 * Screens that process health data render only after health-data consent is active
 * (AAI-013, GDPR Art. 9). Without it the user is sent to the consent screen.
 */
export function ConsentGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { state } = useConsent();
  const { colors } = useTheme();
  if (state.status === "loading") {
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          accessibilityLabel={t("common.loading")}
          color={colors.primary}
        />
      </View>
    );
  }
  if (state.status === "error" || !state.active.has("health_data")) {
    return <Redirect href="/consent" />;
  }
  return (
    <>
      <ContextCatchUp />
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
});
