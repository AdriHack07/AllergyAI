import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useBackend } from "../backend";
import { type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { textStyle } from "../theme/typography";

/** Visible "Demo mode" marker whenever the mock backend is active (DECISIONS D13/D14). */
export function DemoBanner() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const backend = useBackend();
  if (backend.mode !== "mock") return null;
  return (
    <View
      style={styles.bar}
      accessibilityRole="text"
      accessibilityLabel={t("demo.marker")}
      testID="demo-banner"
    >
      <Text style={styles.text}>{t("demo.marker")}</Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: {
      backgroundColor: colors.onPrimarySoft,
      paddingVertical: 4,
      paddingHorizontal: 16,
    },
    text: {
      ...textStyle("subhead", { strong: true }),
      color: colors.primarySoft,
      textAlign: "center",
    },
  });
