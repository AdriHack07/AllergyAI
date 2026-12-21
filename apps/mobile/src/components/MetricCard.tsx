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
  meta,
  headingLevel = 3,
  children,
}: {
  icon: ReactNode;
  title: string;
  hero?: { value: string; unit: string };
  /** What the large number measures. */
  heroLabel?: string;
  /** Secondary text at the end of the header, such as the time window. */
  meta?: string;
  headingLevel?: 2 | 3;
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
          aria-level={headingLevel}
          style={styles.title}
        >
          {title}
        </Text>
        {meta !== undefined && (
          <Text variant="subhead" style={[styles.secondary, styles.meta]}>
            {meta}
          </Text>
        )}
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
    header: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    meta: { marginLeft: "auto" },
    title: { color: colors.primary, flexShrink: 1 },
    secondary: { color: colors.textSecondary },
  });
