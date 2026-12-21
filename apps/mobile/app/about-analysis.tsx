import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../src/components/Button";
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
  return (
    <Screen title={t("about.title")}>
      <Text style={styles.body}>{t("about.intro")}</Text>
      {ABOUT_SECTIONS.map((key) => (
        <View key={key} style={styles.section} testID={`about-${key}`}>
          <Text style={styles.heading} role="heading" aria-level={2}>
            {t(`about.section.${key}.title`)}
          </Text>
          <Text style={styles.body}>{t(`about.section.${key}.body`)}</Text>
        </View>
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
    section: { gap: 4 },
    heading: { ...textStyle("headline"), color: colors.text },
    body: { ...textStyle("body"), color: colors.text },
  });
