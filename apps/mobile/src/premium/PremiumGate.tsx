import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Icon } from "../components/Icon";
import { Text } from "../components/Text";
import type { Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { usePremium } from ".";
import { MIN_EPISODES, MIN_FINE_DAYS } from "./config";

/**
 * Shows its children to subscribers and one locked card to everyone else. Locked
 * children are not rendered at all, so nothing leaks to the page or a screen reader.
 * Never put the emergency message, consent or the data export inside.
 */
export function PremiumGate({
  episodes,
  fineDays,
  children,
}: {
  /** What the person has logged, so the card can say honestly if it is enough. */
  episodes: number;
  fineDays: number;
  children: ReactNode;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { status } = usePremium();
  if (status === "unlocked") return <>{children}</>;
  if (status === "loading") return null;
  const enough = episodes >= MIN_EPISODES && fineDays >= MIN_FINE_DAYS;
  return (
    <Card testID="premium-locked">
      <View style={styles.head}>
        <Icon name="lock" size={20} color={colors.primary} />
        <Text variant="headline" role="heading" aria-level={2}>
          {t("premium.locked.title")}
        </Text>
      </View>
      <Text variant="subhead" style={styles.body}>
        {enough
          ? t("premium.locked.ready")
          : t("premium.locked.notYet", {
              episodes,
              fineDays,
              needEpisodes: MIN_EPISODES,
              needFine: MIN_FINE_DAYS,
            })}
      </Text>
      <Button
        label={t("premium.locked.open")}
        variant={enough ? "primary" : "secondary"}
        onPress={() => {
          router.push("/paywall");
        }}
        testID="premium-open"
      />
    </Card>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    head: { flexDirection: "row", alignItems: "center", gap: 8 },
    body: { color: colors.textSecondary, marginBottom: 4 },
  });
