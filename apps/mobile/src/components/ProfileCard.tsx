import { StyleSheet, View } from "react-native";
import { radii, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon } from "./Icon";
import { Text } from "./Text";

/** Settings top card: who is using the app (sign-in or demo state). */
export function ProfileCard({
  title,
  subtitle,
  testID,
}: {
  title: string;
  subtitle: string;
  testID?: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View
      style={styles.card}
      accessible
      aria-label={`${title}, ${subtitle}`}
      testID={testID}
    >
      <View style={styles.avatar}>
        <Icon name="person" size={28} color={colors.onPrimarySoft} />
      </View>
      <View style={styles.texts}>
        <Text variant="headline" style={styles.title}>
          {title}
        </Text>
        <Text variant="subhead" style={styles.subtitle}>
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 14,
      padding: 16,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    avatar: {
      width: 56,
      height: 56,
      borderRadius: radii.full,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primarySoft,
    },
    texts: { flex: 1, minWidth: 120 },
    title: { color: colors.text, fontSize: 19, lineHeight: 24 },
    subtitle: { color: colors.textSecondary },
  });
