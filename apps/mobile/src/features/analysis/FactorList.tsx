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

interface FactorContext {
  /** Days without an entry were compared with too. */
  withUnlogged: boolean;
  episodes: readonly StoredEpisode[];
  weeks: Weeks;
  symptom: string | null;
}

/** The first factor with enough evidence to say anything, or null. */
export const answerOf = (factors: readonly Factor[]): Factor | null =>
  factors.find((f) => f.band !== "insufficient") ?? null;

/** What fits best, first on the page (FLOW-V2.md §6). Paid: keep it inside PremiumGate. */
export function Answer({
  factor,
  period,
  fixed,
  ...context
}: {
  factor: Factor;
  period: string;
  /** Leads nowhere: the sample analysis has no page behind it. */
  fixed?: boolean;
} & FactorContext) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  return (
    <View style={styles.card} testID="answer">
      <View style={styles.between}>
        <Text variant="footnote" style={styles.secondary}>
          {t("analysis.factor")}
        </Text>
        <Text variant="footnote" style={styles.secondary}>
          {period}
        </Text>
      </View>
      <FactorLink factor={factor} large fixed={fixed} {...context} />
    </View>
  );
}

/** Possible triggers with both counts and the band (FLOW-V2.md §6). Paid: keep it inside PremiumGate. */
export function FactorList({
  factors,
  title,
  ...context
}: { factors: readonly Factor[]; title: string } & FactorContext) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? factors : factors.slice(0, FIRST_FACTORS);
  return (
    <View style={styles.card}>
      <Text variant="headline" role="heading" aria-level={2}>
        {title}
      </Text>
      {factors.length === 0 && (
        <Text variant="subhead" style={styles.secondary}>
          {t("analysis.noFactors")}
        </Text>
      )}
      {shown.map((f) => (
        <FactorLink key={f.triggerId} factor={f} {...context} />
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

/** One factor's name, band and both counts; opens its page. */
function FactorLink({
  factor,
  large = false,
  fixed = false,
  withUnlogged,
  episodes,
  weeks,
  symptom,
}: { factor: Factor; large?: boolean; fixed?: boolean } & FactorContext) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const text = (
    <View style={[styles.factorText, large && styles.largeText]}>
      <View style={styles.between}>
        <Text
          variant={large ? "largeTitle" : "headline"}
          style={[styles.shrink, large && styles.answer]}
        >
          {triggerLabel(factor.triggerId, episodes, t)}
        </Text>
        <Text variant={large ? "subhead" : "footnote"} style={styles.secondary}>
          {t(`analysis.band.${factor.band}`)}
        </Text>
      </View>
      <ShareBar
        share={factor.episodes}
        text={episodesText(factor.episodes, t)}
        tone="episodes"
      />
      <ShareBar
        share={factor.otherDays}
        text={otherDaysText(factor, withUnlogged, t)}
        tone="fine"
      />
    </View>
  );
  if (fixed) return text;
  return (
    <Pressable
      role="link"
      onPress={() => {
        router.push({
          pathname: "/trigger",
          params: {
            id: factor.triggerId,
            weeks: String(weeks),
            ...(symptom === null ? {} : { symptom }),
          },
        });
      }}
      testID={`factor-${factor.triggerId}`}
      style={({ focused }: PressState) => [
        styles.factor,
        !large && styles.divided,
        focused && focusRing(colors.focus),
      ]}
    >
      {text}
      <Icon name="chevronRight" size={16} color={colors.chevron} />
    </Pressable>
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
    },
    divided: {
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.separator,
    },
    factorText: { flexGrow: 1, flexShrink: 1, gap: 4 },
    largeText: { gap: 8 },
    answer: { fontSize: 28, lineHeight: 34 },
    showAll: {
      minHeight: MIN_TOUCH_TARGET,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
    },
  });
