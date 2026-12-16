import { DEFAULT_WINDOW_DAYS } from "core";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../components/Button";
import { deviceTimezone } from "../features/log/form";
import { usePreferences } from "../profile";
import { colors, spacing, typography } from "../theme/tokens";
import { checkInStore } from "./store";

type Status = "idle" | "saving" | "saved" | "failed";

/**
 * AAI-044: one tap for "I feel fine right now". Uses the home location from Settings,
 * if set, so the check-in gets the same weather/pollen context as an episode.
 */
export function CheckInCard({ now = () => new Date() }: { now?: () => Date }) {
  const { t } = useTranslation();
  const { profile } = usePreferences();
  const [status, setStatus] = useState<Status>("idle");
  const [recent, setRecent] = useState<number | null>(null);

  const count = useCallback(() => {
    void checkInStore()
      .list()
      .then((r) => {
        if (!r.ok) return;
        const since = now().getTime() - DEFAULT_WINDOW_DAYS * 86_400_000;
        setRecent(
          r.value.filter((c) => Date.parse(c.checked_at) >= since).length,
        );
      });
  }, [now]);
  useEffect(count, [count]);

  const save = async () => {
    setStatus("saving");
    const r = await checkInStore().create({
      checked_at: now().toISOString(),
      timezone: deviceTimezone(),
      exposures: [],
      location: profile.home
        ? { lat: profile.home.lat, lon: profile.home.lon, source: "home" }
        : null,
    });
    setStatus(r.ok ? "saved" : "failed");
    count();
  };

  return (
    <View style={styles.card} testID="checkin-card">
      <Text style={styles.title} role="heading" aria-level={2}>
        {t("checkin.title")}
      </Text>
      <Text style={styles.body}>
        {t(profile.home ? "checkin.hintHome" : "checkin.hintNoHome")}
      </Text>
      <Button
        label={t("checkin.save")}
        variant="secondary"
        disabled={status === "saving"}
        onPress={() => void save()}
        testID="checkin-save"
      />
      {status === "saved" && (
        <Text style={styles.success} role="status" testID="checkin-saved">
          {`✓ ${t("checkin.saved")}`}
        </Text>
      )}
      {status === "failed" && (
        <Text style={styles.error} role="alert" testID="checkin-failed">
          {`⚠ ${t("checkin.failed")}`}
        </Text>
      )}
      {recent !== null && (
        <Text style={styles.muted} testID="checkin-count">
          {t("checkin.count", { count: recent, days: DEFAULT_WINDOW_DAYS })}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: { ...typography.title, fontSize: 18, color: colors.text },
  body: { ...typography.body, color: colors.text },
  muted: { ...typography.body, fontSize: 14, color: colors.textMuted },
  success: { ...typography.body, color: colors.success, fontWeight: "600" },
  error: { ...typography.body, color: colors.danger, fontWeight: "600" },
});
