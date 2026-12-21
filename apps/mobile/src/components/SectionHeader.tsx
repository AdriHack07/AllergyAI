import { StyleSheet } from "react-native";
import type { Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { Text } from "./Text";

export function SectionHeader({ title }: { title: string }) {
  const styles = useStyles(makeStyles);
  return (
    <Text
      variant="sectionHeader"
      role="heading"
      aria-level={2}
      style={styles.header}
    >
      {title}
    </Text>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    header: { color: colors.textSecondary, paddingHorizontal: 4 },
  });
