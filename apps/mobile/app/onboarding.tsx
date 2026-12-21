import { useRouter } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../src/auth";
import { Card } from "../src/components/Card";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { Screen } from "../src/components/Screen";
import { type Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";
import { textStyle } from "../src/theme/typography";

export default function Onboarding() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const { state } = useAuth();
  return (
    <Screen title={t("onboarding.title")}>
      <Card>
        <Text style={styles.body}>{t("onboarding.body")}</Text>
      </Card>
      <PrimaryButton
        label={t("onboarding.continue")}
        onPress={() => {
          router.replace(state.status === "signedIn" ? "/log" : "/sign-in");
        }}
      />
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    body: { ...textStyle("body"), color: colors.text },
  });
