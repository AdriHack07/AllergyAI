import type { Share } from "core";
import { StyleSheet, View } from "react-native";
import { Text } from "../../components/Text";
import { illustration, type Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";

/** One count as a bar with its words: "14 of 23 episodes". Never a bare percentage. */
export function ShareBar({
  share,
  text,
  tone,
}: {
  share: Share;
  text: string;
  tone: "episodes" | "fine";
}) {
  const styles = useStyles(makeStyles);
  const part = share.known === 0 ? 0 : share.with / share.known;
  return (
    <View style={styles.row}>
      <View style={styles.track} aria-hidden>
        <View
          style={[
            styles.fill,
            tone === "fine" && styles.fine,
            { width: `${String(Math.round(part * 100))}%` },
          ]}
        />
      </View>
      <Text variant="footnote" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: 10 },
    track: {
      flex: 1,
      height: 8,
      borderRadius: 4,
      overflow: "hidden",
      backgroundColor: colors.fill,
    },
    fill: { height: "100%", borderRadius: 4, backgroundColor: colors.symptoms },
    fine: { backgroundColor: illustration.pollen },
    text: { width: 132, color: colors.textSecondary },
  });
