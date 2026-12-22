import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import type { Theme } from "../theme/tokens";
import { typeScale } from "../theme/typography";
import { useStyles } from "../theme/useStyles";
import { Text } from "./Text";

/** Rough advance width of one title character, as a share of the font size. */
const CHAR_WIDTH = 0.58;
const SCREEN_PADDING = 40;

/**
 * Title size at which the longest word still fits on one line, so long German words
 * are not broken mid-word at large text sizes or on narrow screens.
 */
export function fitTitleSize(
  title: string,
  width: number,
  fontScale: number,
): number {
  const { fontSize } = typeScale.largeTitle;
  const longest = Math.max(1, ...title.split(/\s+/).map((w) => w.length));
  const fit = (width - SCREEN_PADDING) / (longest * CHAR_WIDTH * fontScale);
  return Math.min(fontSize, Math.max(17, Math.floor(fit)));
}

export function LargeTitle({
  title,
  eyebrow,
  subtitle,
}: {
  title: string;
  eyebrow?: string;
  subtitle?: string;
}) {
  const styles = useStyles(makeStyles);
  const { width, fontScale } = useWindowDimensions();
  const { fontSize, lineHeight } = typeScale.largeTitle;
  // The static web export renders with width 0, and hydration keeps that markup: fit
  // only after mount, so a screen opened directly does not stay at the smallest size.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const size = mounted ? fitTitleSize(title, width, fontScale) : fontSize;
  return (
    <View style={styles.wrap}>
      {eyebrow !== undefined && (
        <Text variant="subhead" style={styles.secondary}>
          {eyebrow}
        </Text>
      )}
      <Text
        variant="largeTitle"
        accessibilityRole="header"
        style={[
          styles.title,
          size < fontSize && {
            fontSize: size,
            lineHeight: Math.ceil((size * lineHeight) / fontSize),
          },
        ]}
      >
        {title}
      </Text>
      {subtitle !== undefined && (
        <Text variant="callout" style={styles.secondary}>
          {subtitle}
        </Text>
      )}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    // Titles sit 20 from the edge, surfaces 16 (DESIGN-SYSTEM.md §3).
    wrap: { gap: 4, paddingHorizontal: 4 },
    title: { color: colors.text },
    secondary: { color: colors.textSecondary },
  });
