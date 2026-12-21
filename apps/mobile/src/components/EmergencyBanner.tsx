import { emergencyDialNumber, emergencyMessage } from "core";
import { getLocales } from "expo-localization";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { isLocale } from "../i18n";
import { MIN_TOUCH_TARGET, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { textStyle } from "../theme/typography";

/**
 * Full-width emergency message (AAI-018). Its text comes only from
 * config/red-flags.json via core; the number is a tap-to-call link.
 */
export function EmergencyBanner() {
  const styles = useStyles(makeStyles);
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

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    banner: {
      alignSelf: "stretch",
      backgroundColor: colors.dangerFill,
      padding: 16,
      gap: 8,
      borderRadius: 18,
    },
    icon: { fontSize: 28, color: colors.onDangerFill },
    text: { ...textStyle("headline"), color: colors.onDangerFill },
    call: {
      minHeight: MIN_TOUCH_TARGET,
      alignSelf: "flex-start",
      justifyContent: "center",
      paddingHorizontal: 24,
      borderRadius: 8,
      backgroundColor: colors.onDangerFill,
    },
    callText: {
      ...textStyle("headline"),
      fontSize: 24,
      lineHeight: 30,
      color: colors.dangerFill,
    },
  });
