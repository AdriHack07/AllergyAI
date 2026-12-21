import { StyleSheet, View } from "react-native";
import { radii, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export function InfoNote({
  text,
  icon = "info",
  testID,
}: {
  text: string;
  icon?: IconName;
  testID?: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View
      style={styles.note}
      accessible
      role="note"
      aria-label={text}
      testID={testID}
    >
      <Icon name={icon} size={20} color={colors.onPrimarySoft} />
      <Text variant="subhead" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    note: {
      flexDirection: "row",
      gap: 10,
      padding: 14,
      borderRadius: radii.note,
      backgroundColor: colors.primarySoft,
    },
    text: { color: colors.onPrimarySoft, flex: 1 },
  });
