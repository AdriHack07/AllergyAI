import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { radii, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";

/** One `surface` layer for free content: no border, never inside another card. */
export function Card({
  children,
  testID,
}: {
  children: ReactNode;
  testID?: string;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.card} testID={testID}>
      {children}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    card: {
      gap: 8,
      padding: 16,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
  });
