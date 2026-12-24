import type { ContextSnapshot } from "core";
import { StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { Text } from "../../components/Text";
import type { Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";

/** True for triggers that come from weather, pollen or air data, not from what was logged. */
export const fromContext = (triggerId: string) =>
  /^(pollen|air_quality|weather)\./.test(triggerId);

/**
 * One quiet line crediting the data source. Render it only where a context value, or a
 * count made from one, is on screen.
 */
export function Attribution({
  entries,
}: {
  entries: readonly { context: ContextSnapshot | null }[];
}) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const lines = new Set(
    entries.flatMap(({ context }) =>
      context?.status === "ok" ? [context.attribution] : [],
    ),
  );
  if (lines.size === 0) return null;
  return (
    <Text variant="footnote" style={styles.text} testID="context-attribution">
      {`${t("context.source")}: ${[...lines].join(" ")}`}
    </Text>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    text: {
      color: colors.textSecondary,
      textAlign: "center",
      paddingHorizontal: 8,
    },
  });
