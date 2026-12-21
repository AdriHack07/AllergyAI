import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useBackend } from "../backend";
import { type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { Text } from "./Text";

/** Visible "Demo mode" marker whenever the mock backend is active (DECISIONS D13/D14). */
export function DemoMarker() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const backend = useBackend();
  if (backend.mode !== "mock") return null;
  return (
    <View
      style={styles.capsule}
      accessibilityRole="text"
      accessibilityLabel={t("demo.marker")}
      testID="demo-banner"
    >
      <Text variant="footnote" style={styles.text}>
        {t("demo.marker")}
      </Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    capsule: {
      alignSelf: "flex-start",
      backgroundColor: colors.primarySoft,
      borderRadius: 999,
      paddingVertical: 4,
      paddingHorizontal: 12,
    },
    text: { color: colors.onPrimarySoft },
  });
