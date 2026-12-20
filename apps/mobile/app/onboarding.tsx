import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../src/auth";
import { Screen } from "../src/components/Screen";
import {
  colors,
  MIN_TOUCH_TARGET,
  spacing,
  typography,
} from "../src/theme/tokens";

export default function Onboarding() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state } = useAuth();
  return (
    <Screen title={t("onboarding.title")}>
      <Text style={styles.body}>{t("onboarding.body")}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("onboarding.continue")}
        onPress={() => {
          router.replace(state.status === "signedIn" ? "/log" : "/sign-in");
        }}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{t("onboarding.continue")}</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.text },
  button: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.lg,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  buttonText: { ...typography.label, color: colors.onPrimary },
});
