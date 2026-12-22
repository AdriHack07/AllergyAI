import { useRouter } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useBackend } from "../src/backend";
import { Button } from "../src/components/Button";
import { Card } from "../src/components/Card";
import { Screen } from "../src/components/Screen";
import { type Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";
import { textStyle } from "../src/theme/typography";

/** Same order as docs/KNOWN-LIMITATIONS.md (AAI-036). */
export const ABOUT_SECTIONS = [
  "diagnosis",
  "correlation",
  "sampleSize",
  "pollen",
  "location",
  "model",
  "validation",
] as const;

/** AAI-036: what a report can and cannot tell you. Reachable from every report. */
export default function AboutAnalysis() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const { mode } = useBackend();
  // The on-phone release has no AI model (D28).
  const name = (key: (typeof ABOUT_SECTIONS)[number]) =>
    key === "model" && mode === "local" ? "rules" : key;
  return (
    <Screen title={t("about.title")}>
      <Text style={styles.body}>{t("about.intro")}</Text>
      {ABOUT_SECTIONS.map((key) => (
        <Card key={key} testID={`about-${key}`}>
          <Text style={styles.heading} role="heading" aria-level={2}>
            {t(`about.section.${name(key)}.title`)}
          </Text>
          <Text style={styles.body}>
            {t(`about.section.${name(key)}.body`)}
          </Text>
        </Card>
      ))}
      <Button
        label={t("about.back")}
        variant="secondary"
        onPress={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/report");
        }}
        testID="about-back"
      />
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    heading: { ...textStyle("headline"), color: colors.text },
    body: { ...textStyle("body"), color: colors.text },
  });
