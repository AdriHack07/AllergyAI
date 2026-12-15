import { StyleSheet, Text, View } from "react-native";
import { colors, spacing, typography } from "../theme/tokens";
import { Button } from "./Button";

interface StateMessageProps {
  icon: string;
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
  return (
    <View style={styles.box} testID={testID}>
      <Text style={styles.icon} aria-hidden>
        {icon}
      </Text>
      <Text style={styles.title} role="heading" aria-level={2}>
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
      {action && <Button label={action.label} onPress={action.onPress} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  icon: { fontSize: 32 },
  title: { ...typography.title, fontSize: 20, color: colors.text },
  body: { ...typography.body, color: colors.textMuted },
});
