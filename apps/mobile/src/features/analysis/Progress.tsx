import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Face, type Level } from "../../components/Face";
import { ListGroup, ListRow } from "../../components/ListGroup";
import { Text } from "../../components/Text";
import { MIN_EPISODES, MIN_FINE_DAYS } from "../../premium/config";
import { usePreferences } from "../../profile";
import type { Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";

export const enoughToCompare = (episodes: number, fineDays: number) =>
  episodes >= MIN_EPISODES && fineDays >= MIN_FINE_DAYS;

/** How far the entries are from the first comparison: a face for each one there. */
export function ProgressRows({
  episodes,
  fineDays,
}: {
  episodes: number;
  fineDays: number;
}) {
  const { t } = useTranslation();
  return (
    <>
      <Row
        label={t("progress.symptoms")}
        have={episodes}
        need={MIN_EPISODES}
        level={2}
        testID="progress-symptoms"
      />
      <Row
        label={t("progress.fine")}
        have={fineDays}
        need={MIN_FINE_DAYS}
        level={0}
        testID="progress-fine"
      />
    </>
  );
}

function Row({
  label,
  have,
  need,
  level,
  testID,
}: {
  label: string;
  have: number;
  need: number;
  level: Level;
  testID: string;
}) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const count = Math.min(have, need);
  const value = t("progress.of", { count, need });
  return (
    <View
      style={styles.row}
      accessible
      role="img"
      aria-label={`${label}: ${value}`}
      testID={testID}
    >
      <View style={styles.texts}>
        <Text variant="body" style={styles.label}>
          {label}
        </Text>
        <Text variant="footnote" style={styles.secondary}>
          {value}
        </Text>
      </View>
      <View style={styles.faces}>
        {Array.from({ length: need }, (_, i) =>
          i < count ? (
            <Face key={i} level={level} size={SIZE} />
          ) : (
            <View key={i} style={styles.empty} />
          ),
        )}
      </View>
    </View>
  );
}

/** Fine days take their weather from home; without it they can't be compared. */
export function HomeMissing() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const { profile } = usePreferences();
  if (profile.home !== null) return null;
  return (
    <View style={styles.group}>
      <ListGroup>
        <ListRow
          icon="home"
          label={t("settings.homeShort")}
          value={t("settings.notSet")}
          onPress={() => {
            router.push({
              pathname: "/profile/[page]",
              params: { page: "home" },
            });
          }}
          testID="progress-home"
        />
      </ListGroup>
      <Text variant="footnote" style={styles.hint}>
        {t("progress.homeHint")}
      </Text>
    </View>
  );
}

const SIZE = 28;

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { gap: 6, marginBottom: 6 },
    texts: { flexDirection: "row", alignItems: "baseline", gap: 8 },
    label: { flex: 1 },
    faces: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    secondary: { color: colors.textSecondary },
    empty: {
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      backgroundColor: colors.fill,
    },
    group: { gap: 7 },
    hint: { color: colors.textSecondary, paddingHorizontal: 4 },
  });
