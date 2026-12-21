import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useBackend } from "../src/backend";
import { Button } from "../src/components/Button";
import { EmergencyBanner } from "../src/components/EmergencyBanner";
import { Screen } from "../src/components/Screen";
import { StateMessage } from "../src/components/StateMessage";
import { ContextCard } from "../src/features/episodes/ContextCard";
import { formatDateTime, symptomLabel } from "../src/features/episodes/format";
import { useEpisode } from "../src/features/episodes/useEpisode";
import { isLocale } from "../src/i18n";
import { type Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";
import { textStyle } from "../src/theme/typography";
import { ConsentGate } from "../src/consent/ConsentGate";

function Field({ label, value }: { label: string; value: string }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function EpisodeDetail() {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const backend = useBackend();
  const { state, reload } = useEpisode(id);
  const [confirming, setConfirming] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const toTimeline = () => {
    router.replace("/timeline");
  };

  if (state.kind === "loading")
    return (
      <Screen title={t("episode.title")}>
        <Text style={styles.value}>{t("common.loading")}</Text>
      </Screen>
    );

  if (state.kind === "error")
    return (
      <Screen title={t("episode.title")}>
        {state.error === "not_found" ? (
          <StateMessage
            icon="search"
            title={t("episode.notFoundTitle")}
            body={t("episode.notFoundBody")}
            action={{ label: t("episode.backToTimeline"), onPress: toTimeline }}
            testID="episode-not-found"
          />
        ) : (
          <StateMessage
            icon="warning"
            title={t("episode.loadFailedTitle")}
            body={t(
              state.error === "not_configured"
                ? "common.notConfigured"
                : "episode.loadFailedBody",
            )}
            action={{ label: t("common.retry"), onPress: reload }}
          />
        )}
      </Screen>
    );

  const { episode } = state;
  const remove = async () => {
    const r = await backend.deleteEpisode(episode.id);
    if (r.ok) toTimeline();
    else setDeleteFailed(true);
  };

  return (
    <Screen
      title={t("episode.title")}
      banner={episode.red_flag ? <EmergencyBanner /> : null}
    >
      <Field
        label={t("episode.startedAt")}
        value={formatDateTime(episode.started_at, locale)}
      />
      <Field
        label={t("log.symptoms")}
        value={episode.symptoms.map((c) => symptomLabel(c, locale)).join(", ")}
      />
      <Field
        label={t("log.severity")}
        value={t("episode.severityValue", {
          level: episode.severity,
          label: t(`log.severityLevel.${String(episode.severity)}`),
        })}
      />
      <Field
        label={t("episode.duration")}
        value={
          episode.duration_minutes === null
            ? t("episode.notRecorded")
            : t("episode.minutes", { count: episode.duration_minutes })
        }
      />
      <Field
        label={t("episode.exposures")}
        value={
          episode.exposures.length === 0
            ? t("episode.notRecorded")
            : episode.exposures
                .map((e) =>
                  t(`log.exposure.${e.item}`, { defaultValue: e.item }),
                )
                .join(", ")
        }
      />
      <Field
        label={t("episode.notes")}
        value={episode.notes === "" ? t("episode.notRecorded") : episode.notes}
      />

      <ContextCard
        context={episode.context}
        hasLocation={episode.location !== null}
        startedAt={episode.started_at}
      />

      <View style={styles.actions}>
        <Button
          label={t("episode.edit")}
          onPress={() => {
            router.push({ pathname: "/edit", params: { id: episode.id } });
          }}
          testID="episode-edit"
        />
        {confirming ? (
          <View style={styles.confirm} role="alert">
            <Text style={styles.value}>{t("episode.deleteConfirm")}</Text>
            <Button
              label={t("common.cancel")}
              variant="secondary"
              onPress={() => {
                setConfirming(false);
              }}
              testID="delete-cancel"
            />
            <Button
              label={t("episode.deleteYes")}
              variant="danger"
              onPress={() => void remove()}
              testID="delete-confirm"
            />
          </View>
        ) : (
          <Button
            label={t("episode.delete")}
            variant="secondary"
            onPress={() => {
              setConfirming(true);
            }}
            testID="episode-delete"
          />
        )}
        {deleteFailed && (
          <Text
            style={styles.error}
            role="alert"
          >{`⚠ ${t("episode.deleteFailed")}`}</Text>
        )}
        <Button
          label={t("episode.backToTimeline")}
          variant="secondary"
          onPress={toTimeline}
        />
      </View>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    field: { gap: 4 },
    label: {
      ...textStyle("subhead", { strong: true }),
      color: colors.textSecondary,
    },
    value: { ...textStyle("body"), color: colors.text },
    actions: { gap: 8, marginTop: 16 },
    confirm: {
      gap: 8,
      padding: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.danger,
    },
    error: { ...textStyle("headline"), color: colors.danger },
  });

/** Health data: needs consent (AAI-013). */
export default function GatedEpisodeDetail() {
  return (
    <ConsentGate>
      <EpisodeDetail />
    </ConsentGate>
  );
}
