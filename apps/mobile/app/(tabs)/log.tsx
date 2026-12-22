import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { isOnDevice, useBackend, type StoredEpisode } from "../../src/backend";
import { CheckInCard } from "../../src/checkins/CheckInCard";
import { Button } from "../../src/components/Button";
import { EmergencyBanner } from "../../src/components/EmergencyBanner";
import { Screen } from "../../src/components/Screen";
import { EpisodeForm } from "../../src/features/log/EpisodeForm";
import { emptyForm } from "../../src/features/log/form";
import { PollenNote } from "../../src/features/log/PollenNote";
import type { Theme } from "../../src/theme/tokens";
import { useStyles } from "../../src/theme/useStyles";
import { haptics } from "../../src/theme/motion";
import { textStyle } from "../../src/theme/typography";

export function greetingKey(hour: number) {
  if (hour >= 5 && hour < 12) return "log.greeting.morning";
  if (hour >= 12 && hour < 18) return "log.greeting.afternoon";
  return "log.greeting.evening";
}

export default function LogScreen() {
  const styles = useStyles(makeStyles);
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
          <Button
            label={t("log.viewTimeline")}
            onPress={() => {
              router.push("/timeline");
            }}
          />
          <Button
            label={t("log.logAnother")}
            variant="secondary"
            onPress={() => {
              setSaved(null);
              setFormKey((k) => k + 1);
            }}
          />
        </View>
      </Screen>
    );
  }

  return (
    <EpisodeForm
      key={formKey}
      initial={emptyForm()}
      submitLabel={t("log.save")}
      onSubmit={async (episode) => {
        const result = await backend.createEpisode(episode);
        if (result.ok) {
          haptics.success();
          setSaved(result.value);
        }
        return result.ok;
      }}
      note={(location) => <PollenNote location={location} />}
      layout={(fields, action) => (
        <Screen
          title={t("nav.log")}
          heading={t("log.title")}
          eyebrow={t(greetingKey(new Date().getHours()))}
          subtitle={t("log.subtitle")}
          footer={action}
        >
          {fields}
          {/* Not with Supabase until the app uses its check_ins table (AAI-044). */}
          {isOnDevice(backend.mode) && <CheckInCard />}
        </Screen>
      )}
    />
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    success: { ...textStyle("headline"), color: colors.primary },
    pending: { ...textStyle("body"), color: colors.text },
    actions: { gap: 8 },
  });
