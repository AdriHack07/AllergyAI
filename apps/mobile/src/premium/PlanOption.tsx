import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Icon } from "../components/Icon";
import { Text } from "../components/Text";
import { focusRing } from "../theme/focusRing";
import { radii, type PressState, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import type { Plan } from "./types";

/**
 * One plan as a radio row. The billed amount is the largest text: Apple rejects paywalls
 * that show the trial or a monthly equivalent more prominently (guideline 3.1.2(c)).
 */
export function PlanOption({
  plan,
  selected,
  disabled,
  note,
  onPress,
}: {
  plan: Plan;
  selected: boolean;
  disabled: boolean;
  /** Why this plan can't be chosen yet. */
  note?: string;
  onPress: () => void;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const name = t(`premium.plan.${plan.id}`);
  const billed = t(`premium.plan.billed.${plan.id}`, { price: plan.price });
  const small = [
    plan.trialDays === null
      ? null
      : t("premium.plan.trial", { count: plan.trialDays }),
    plan.pricePerMonth === null
      ? null
      : t("premium.plan.equals", { price: plan.pricePerMonth }),
    note ?? null,
  ].filter((s) => s !== null);
  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      aria-label={[name, billed, ...small].join(", ")}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      testID={`plan-${plan.id}`}
      style={({ focused }: PressState) => [
        styles.row,
        selected && styles.selected,
        focused && focusRing(colors.focus),
      ]}
    >
      <View style={[styles.dot, selected && styles.dotSelected]}>
        {selected && <Icon name="check" size={16} color={colors.onPrimary} />}
      </View>
      <View style={[styles.texts, { minWidth: 96 * fontScale }]}>
        <Text variant="subhead" style={selected && styles.onSelected}>
          {name}
        </Text>
        {small.map((line) => (
          <Text
            key={line}
            variant="footnote"
            style={selected ? styles.onSelected : styles.small}
          >
            {line}
          </Text>
        ))}
      </View>
      <Text
        variant="headline"
        style={[styles.price, selected && styles.onSelected]}
      >
        {billed}
      </Text>
    </Pressable>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      minHeight: 56,
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: radii.note,
      backgroundColor: colors.surface,
    },
    selected: { backgroundColor: colors.primarySoft },
    onSelected: { color: colors.onPrimarySoft },
    dot: {
      width: 24,
      height: 24,
      borderRadius: radii.full,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.fill,
    },
    dotSelected: { backgroundColor: colors.primary },
    texts: { flexGrow: 1, flexBasis: 0 },
    // Moves under the name at large text sizes instead of leaving the row.
    price: { flexShrink: 1, marginLeft: "auto", textAlign: "right" },
    small: { color: colors.textSecondary },
  });
