import type { Factor } from "core";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { StoredEpisode } from "../../backend";
import { Icon } from "../../components/Icon";
import { Text } from "../../components/Text";
import { focusRing } from "../../theme/focusRing";
import {
  MIN_TOUCH_TARGET,
  radii,
  type PressState,
  type Theme,
} from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { useTheme } from "../../theme/useTheme";
import { triggerLabel } from "../report/demoReport";
import { ShareBar } from "./ShareBar";
import { episodesText, otherDaysText, type Weeks } from "./texts";

/** Factors shown before "Show all". */
const FIRST_FACTORS = 3;

/** Possible triggers with both counts and the band (FLOW-V2.md §6). Paid: keep it inside PremiumGate. */
export function FactorList({
  factors,
  withUnlogged,
  episodes,
  weeks,
  symptom,
}: {
  factors: readonly Factor[];
  /** Days without an entry were compared with too. */
  withUnlogged: boolean;
  episodes: readonly StoredEpisode[];
  weeks: Weeks;
  symptom: string | null;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? factors : factors.slice(0, FIRST_FACTORS);
  return (
    <View style={styles.card}>
      <Text variant="headline" role="heading" aria-level={2}>
        {t("analysis.factors")}
      </Text>
      {factors.length === 0 && (
        <Text variant="subhead" style={styles.secondary}>
          {t("analysis.noFactors")}
        </Text>
      )}
      {shown.map((f) => (
        <Pressable
          key={f.triggerId}
          role="link"
          onPress={() => {
            router.push({
              pathname: "/trigger",
              params: {
                id: f.triggerId,
                weeks: String(weeks),
                ...(symptom === null ? {} : { symptom }),
              },
            });
          }}
          testID={`factor-${f.triggerId}`}
          style={({ focused }: PressState) => [
            styles.factor,
            focused && focusRing(colors.focus),
          ]}
        >
          <View style={styles.factorText}>
            <View style={styles.between}>
              <Text variant="headline" style={styles.shrink}>
                {triggerLabel(f.triggerId, episodes, t)}
              </Text>
              <Text variant="footnote" style={styles.secondary}>
                {t(`analysis.band.${f.band}`)}
              </Text>
            </View>
            <ShareBar
              share={f.episodes}
              text={episodesText(f.episodes, t)}
              tone="episodes"
            />
            <ShareBar
              share={f.otherDays}
              text={otherDaysText(f, withUnlogged, t)}
              tone="fine"
            />
          </View>
          <Icon name="chevronRight" size={16} color={colors.chevron} />
        </Pressable>
      ))}
      {!showAll && factors.length > FIRST_FACTORS && (
        <Pressable
          role="button"
          onPress={() => {
            setShowAll(true);
          }}
          testID="factors-all"
          style={({ focused }: PressState) => [
            styles.showAll,
            focused && focusRing(colors.focus),
          ]}
        >
          <Text variant="headline" style={styles.action}>
            {t("analysis.showAll", { count: factors.length })}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    secondary: { color: colors.textSecondary },
    card: {
      gap: 10,
      padding: 16,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    between: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      columnGap: 8,
    },
    shrink: { flexShrink: 1 },
    action: { color: colors.primary },
    factor: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.separator,
    },
    factorText: { flex: 1, gap: 4 },
    showAll: {
      minHeight: MIN_TOUCH_TARGET,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
    },
  });
