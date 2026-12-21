import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../src/auth";
import { Screen } from "../src/components/Screen";
import { MIN_TOUCH_TARGET, type Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";
import { textStyle } from "../src/theme/typography";

export default function Onboarding() {
  const styles = useStyles(makeStyles);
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

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    body: { ...textStyle("body"), color: colors.text },
    button: {
      minHeight: MIN_TOUCH_TARGET,
      paddingHorizontal: 24,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 8,
      backgroundColor: colors.primary,
    },
    buttonText: {
      ...textStyle("subhead", { strong: true }),
      color: colors.onPrimary,
    },
  });
