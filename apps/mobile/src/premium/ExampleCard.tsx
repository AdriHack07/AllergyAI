import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Text } from "../components/Text";
import { illustration, radii, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";

const BAD = { n: 7, total: 9 };
const FINE = { n: 2, total: 11 };

/** What an unlocked comparison looks like. Made-up numbers, always labelled "Example". */
export function ExampleCard() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const bar = (
    label: string,
    { n, total }: { n: number; total: number },
    strong: boolean,
  ) => {
    const count = t("premium.example.of", { n, total });
    return (
      <View style={styles.row} accessible aria-label={`${label}: ${count}`}>
        <View style={styles.texts}>
          <Text variant="footnote" style={styles.label}>
            {label}
          </Text>
          <Text variant="footnote">{count}</Text>
        </View>
        <View style={styles.track}>
          <View
            style={[
              styles.fill,
              strong && styles.strong,
              {
                width:
                  `${String(Math.round((n / total) * 100))}%` as `${number}%`,
              },
            ]}
          />
        </View>
      </View>
    );
  };
  return (
    <View style={styles.card} testID="premium-example">
      <View style={styles.texts}>
        <Text variant="headline" style={styles.label}>
          {t("premium.example.factor")}
        </Text>
        <View style={styles.tag}>
          <Text variant="footnote" style={styles.tagText}>
            {t("premium.example.label")}
          </Text>
        </View>
      </View>
      {bar(t("premium.example.bad"), BAD, true)}
      {bar(t("premium.example.fine"), FINE, false)}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    card: {
      gap: 10,
      padding: 16,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    row: { gap: 4 },
    texts: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 4,
    },
    label: { flexShrink: 1 },
    tag: {
      paddingHorizontal: 10,
      paddingVertical: 2,
      borderRadius: radii.full,
      backgroundColor: colors.neutralBadge,
    },
    tagText: { color: colors.onNeutralBadge },
    track: {
      height: 10,
      borderRadius: radii.full,
      backgroundColor: colors.fill,
      overflow: "hidden",
    },
    fill: {
      height: 10,
      borderRadius: radii.full,
      backgroundColor: illustration.pollen,
    },
    strong: { backgroundColor: colors.symptoms },
  });
