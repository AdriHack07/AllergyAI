import { Redirect, useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../src/components/Button";
import { Card } from "../src/components/Card";
import { Screen } from "../src/components/Screen";
import { type Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";
import { textStyle } from "../src/theme/typography";
import { usage, useUsageChoice } from "../src/usage";

/**
 * AAI-114: the usage question, apart from the health consent. Both answers are the same
 * size and colour and one tap away; nothing is preselected (docs/iteration/README.md §2).
 */
export default function UsageScreen() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const choice = useUsageChoice();
  if (usage().mode === "off") return <Redirect href="/log" />;

  const answer = (yes: boolean) => {
    usage().choose(yes);
    if (router.canGoBack()) router.back();
    else router.replace("/setup");
  };

  return (
    <Screen
      title={t("usage.title")}
      back={
        // Nothing to go back to when the question follows consent.
        router.canGoBack()
          ? {
              label: t("nav.settings"),
              onPress: () => {
                router.back();
              },
            }
          : undefined
      }
    >
      <Text style={styles.draft}>{t("consent.v1.draft")}</Text>
      {usage().mode === "demo" && (
        <Text style={styles.draft}>{t("usage.demo")}</Text>
      )}
      <Text style={styles.body}>{t("usage.body")}</Text>
      <Card>
        <Text style={styles.heading}>{t("usage.neverTitle")}</Text>
        <Text style={styles.body}>{t("usage.never")}</Text>
        <Text style={styles.heading}>{t("usage.whereTitle")}</Text>
        <Text style={styles.body}>{t("usage.where")}</Text>
      </Card>
      <Text style={styles.muted}>{t("usage.free")}</Text>
      {choice !== "unset" && (
        <Text style={styles.heading} role="status" testID="usage-status">
          {t(choice === "yes" ? "usage.nowYes" : "usage.nowNo")}
        </Text>
      )}
      <View style={styles.answers}>
        <View style={styles.answer}>
          <Button
            label={t("usage.yes")}
            variant="secondary"
            onPress={() => {
              answer(true);
            }}
            testID="usage-yes"
          />
        </View>
        <View style={styles.answer}>
          <Button
            label={t("usage.no")}
            variant="secondary"
            onPress={() => {
              answer(false);
            }}
            testID="usage-no"
          />
        </View>
      </View>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    draft: {
      ...textStyle("subhead"),
      color: colors.textSecondary,
      fontStyle: "italic",
    },
    heading: { ...textStyle("headline"), color: colors.text },
    body: { ...textStyle("body"), color: colors.text },
    muted: { ...textStyle("subhead"), color: colors.textSecondary },
    answers: { flexDirection: "row", gap: 10 },
    answer: { flex: 1 },
  });
