import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../src/auth";
import { Button } from "../src/components/Button";
import { Flower } from "../src/components/Flower";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { Screen } from "../src/components/Screen";
import { Text } from "../src/components/Text";
import type { Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";

export default function Onboarding() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const { state } = useAuth();
  return (
    <Screen title={t("onboarding.title")} fill>
      <Text style={styles.body}>{t("onboarding.body")}</Text>
      <Flower level={0} />
      <View style={styles.buttons}>
        <PrimaryButton
          label={t("onboarding.continue")}
          onPress={() => {
            router.replace(state.status === "signedIn" ? "/log" : "/sign-in");
          }}
        />
        <Button
          label={t("example.open")}
          variant="plain"
          onPress={() => {
            router.push("/example");
          }}
          testID="open-example"
        />
      </View>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    body: { color: colors.text, paddingHorizontal: 4 },
    buttons: { gap: 4 },
  });
