import { emergencyDialNumber, emergencyMessage } from "core";
import { getLocales } from "expo-localization";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { isLocale } from "../i18n";
import { colors, MIN_TOUCH_TARGET, spacing, typography } from "../theme/tokens";

/**
 * Full-width emergency message (AAI-018). Its text comes only from
 * config/red-flags.json via core; the number is a tap-to-call link.
 */
export function EmergencyBanner() {
  const { i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const country = getLocales()[0].regionCode;
  const number = emergencyDialNumber(country);
  return (
    <View
      style={styles.banner}
      accessibilityRole="alert"
      testID="emergency-banner"
    >
      <Text
        style={styles.icon}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        ⚠
      </Text>
      <Text style={styles.text}>{emergencyMessage(locale, country)}</Text>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`☎ ${number}`}
        onPress={() => void Linking.openURL(`tel:${number}`)}
        // react-native-web renders this as <a href="tel:…">.
        {...({ href: `tel:${number}` } as object)}
        style={styles.call}
        testID="emergency-call"
      >
        <Text style={styles.callText}>{`☎ ${number}`}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    alignSelf: "stretch",
    backgroundColor: colors.danger,
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: 8,
  },
  icon: { fontSize: 28, color: colors.onDanger },
  text: { ...typography.body, color: colors.onDanger, fontWeight: "600" },
  call: {
    minHeight: MIN_TOUCH_TARGET,
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: 8,
    backgroundColor: colors.onDanger,
  },
  callText: { ...typography.title, color: colors.danger },
});
