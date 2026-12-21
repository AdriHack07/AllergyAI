import { StyleSheet, View } from "react-native";
import { radii, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

interface StateMessageProps {
  icon: IconName;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
  testID?: string;
}

/** Honest empty / error / not-found state (AAI-022): icon + text + one next step. */
export function StateMessage({
  icon,
  title,
  body,
  action,
  testID,
}: StateMessageProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.box} testID={testID}>
      <Icon name={icon} size={32} color={colors.textSecondary} />
      <Text
        variant="headline"
        style={styles.title}
        role="heading"
        aria-level={2}
      >
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
      {action && <Button label={action.label} onPress={action.onPress} />}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    box: {
      gap: 8,
      padding: 24,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    title: { color: colors.text },
    body: { color: colors.textSecondary },
  });
