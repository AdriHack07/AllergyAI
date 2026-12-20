import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useBackend, type StoredEpisode } from "../../src/backend";
import { CheckInCard } from "../../src/checkins/CheckInCard";
import { EmergencyBanner } from "../../src/components/EmergencyBanner";
import { Screen } from "../../src/components/Screen";
import { EpisodeForm } from "../../src/features/log/EpisodeForm";
import { emptyForm } from "../../src/features/log/form";
import {
  colors,
  MIN_TOUCH_TARGET,
  spacing,
  typography,
} from "../../src/theme/tokens";

export default function LogScreen() {
  const { t } = useTranslation();
  const backend = useBackend();
  const router = useRouter();
  const [saved, setSaved] = useState<StoredEpisode | null>(null);
  const [formKey, setFormKey] = useState(0);

  if (saved) {
    return (
      <Screen
        title={t("nav.log")}
        banner={saved.red_flag ? <EmergencyBanner /> : null}
      >
        <Text style={styles.success} role="status" testID="save-success">
          {`✓ ${t("log.saved")}`}
        </Text>
        {saved.pending_sync && (
          <Text style={styles.pending} testID="save-pending">
            {t("log.savedOffline")}
          </Text>
        )}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              router.push("/timeline");
            }}
            style={styles.primary}
          >
            <Text style={styles.primaryText}>{t("log.viewTimeline")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setSaved(null);
              setFormKey((k) => k + 1);
            }}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>{t("log.logAnother")}</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  return (
    <Screen title={t("nav.log")}>
      {/* Demo build only until the Supabase check_ins table exists (AAI-044). */}
      {backend.mode === "mock" && <CheckInCard />}
      <EpisodeForm
        key={formKey}
        initial={emptyForm()}
        submitLabel={t("log.save")}
        onSubmit={async (episode) => {
          const result = await backend.createEpisode(episode);
          if (result.ok) setSaved(result.value);
          return result.ok;
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  success: { ...typography.title, fontSize: 20, color: colors.success },
  pending: { ...typography.body, color: colors.text },
  actions: { gap: spacing.sm },
  primary: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  primaryText: { ...typography.label, fontSize: 16, color: colors.onPrimary },
  secondary: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  secondaryText: { ...typography.label, fontSize: 16, color: colors.primary },
});
