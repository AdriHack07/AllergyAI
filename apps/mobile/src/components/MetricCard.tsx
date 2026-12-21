import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { radii, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { Text } from "./Text";

/** Health-style card: icon and category, a large number with its unit, then details. */
export function MetricCard({
  icon,
  title,
  hero,
  heroLabel,
  children,
}: {
  icon: ReactNode;
  title: string;
  hero?: { value: string; unit: string };
  /** What the large number measures. */
  heroLabel?: string;
  children?: ReactNode;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        {icon}
        <Text
          variant="headline"
          role="heading"
          aria-level={3}
          style={styles.title}
        >
          {title}
        </Text>
      </View>
      {hero && (
        <View>
          <Text variant="heroNumber">
            {hero.value}
            <Text variant="headline" style={styles.secondary}>
              {hero.unit}
            </Text>
          </Text>
          {heroLabel !== undefined && (
            <Text variant="subhead" style={styles.secondary}>
              {heroLabel}
            </Text>
          )}
        </View>
      )}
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
    header: { flexDirection: "row", alignItems: "center", gap: 8 },
    title: { color: colors.primary, flexShrink: 1 },
    secondary: { color: colors.textSecondary },
  });
