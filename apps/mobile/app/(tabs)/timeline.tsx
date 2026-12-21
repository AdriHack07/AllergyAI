import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import {
  useBackend,
  type BackendError,
  type StoredEpisode,
} from "../../src/backend";
import { Screen } from "../../src/components/Screen";
import { AppState } from "../../src/components/AppState";
import { StateMessage } from "../../src/components/StateMessage";
import { EPISODE_ROW_INSET, EpisodeRow } from "../../src/components/EpisodeRow";
import { ListGroup } from "../../src/components/ListGroup";
import { SectionHeader } from "../../src/components/SectionHeader";
import { Text } from "../../src/components/Text";
import {
  dayLabel,
  formatTime,
  groupByDay,
  symptomLabel,
  topContext,
} from "../../src/features/episodes/format";
import { isLocale } from "../../src/i18n";
import type { Theme } from "../../src/theme/tokens";
import { useStyles } from "../../src/theme/useStyles";

type State =
  | { kind: "loading" }
  | { kind: "error"; error: BackendError }
  | { kind: "ready"; episodes: StoredEpisode[] };

export default function TimelineScreen() {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const backend = useBackend();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(() => {
    void backend.listEpisodes().then((r) => {
      setState(
        r.ok
          ? { kind: "ready", episodes: r.value }
          : { kind: "error", error: r.error },
      );
    });
  }, [backend]);
  useFocusEffect(load);

  if (state.kind === "loading")
    return (
      <Screen title={t("nav.timeline")} heading={t("timeline.title")}>
        <Text style={styles.muted}>{t("common.loading")}</Text>
      </Screen>
    );

  if (state.kind === "error" && state.error === "offline")
    return (
      <Screen title={t("nav.timeline")} heading={t("timeline.title")}>
        <AppState
          kind="offline"
          action={{ label: t("common.retry"), onPress: load }}
          testID="timeline-offline"
        />
      </Screen>
    );

  if (state.kind === "error")
    return (
      <Screen title={t("nav.timeline")} heading={t("timeline.title")}>
        <StateMessage
          icon="warning"
          title={t("timeline.loadFailedTitle")}
          body={t(
            state.error === "not_configured"
              ? "common.notConfigured"
              : "timeline.loadFailedBody",
          )}
          action={{ label: t("common.retry"), onPress: load }}
          testID="timeline-error"
        />
      </Screen>
    );

  if (state.episodes.length === 0)
    return (
      <Screen title={t("nav.timeline")} heading={t("timeline.title")}>
        <AppState
          kind="noEpisodes"
          action={{
            label: t("timeline.emptyAction"),
            onPress: () => {
              router.push("/log");
            },
          }}
          testID="timeline-empty"
        />
      </Screen>
    );

  const now = new Date();
  const context = (episode: StoredEpisode) => {
    const top = topContext(episode.context);
    if (!top) return undefined;
    return top.kind === "pollen"
      ? t("timeline.highPollen", {
          pollen: t(`demoReport.trigger.pollen.${top.type}`),
        })
      : `${t("context.airQuality")}: ${t("context.aqiBand.poor")}`;
  };
  return (
    <Screen title={t("nav.timeline")} heading={t("timeline.title")}>
      {state.episodes.some((e) => e.sync_failed) && (
        <AppState kind="syncFailed" testID="timeline-sync-failed" />
      )}
      {groupByDay(state.episodes).map((group) => {
        const label = dayLabel(group.dayKey, locale, now);
        return (
          <View key={group.dayKey} style={styles.group}>
            <SectionHeader
              title={
                label.kind === "date" ? label.text : t(`timeline.${label.kind}`)
              }
            />
            <ListGroup separatorInset={EPISODE_ROW_INSET}>
              {group.episodes.map((episode) => (
                <EpisodeRow
                  key={episode.id}
                  level={episode.severity}
                  symptoms={episode.symptoms
                    .map((code) => symptomLabel(code, locale))
                    .join(", ")}
                  severity={t("episode.severityValue", {
                    level: episode.severity,
                    label: t(`log.severityLevel.${String(episode.severity)}`),
                  })}
                  context={context(episode)}
                  time={formatTime(episode.started_at, locale)}
                  notSynced={
                    episode.pending_sync ? t("timeline.notSynced") : undefined
                  }
                  redFlag={
                    episode.red_flag ? t("episode.redFlagIndicator") : undefined
                  }
                  onPress={() => {
                    router.push({
                      pathname: "/episode",
                      params: { id: episode.id },
                    });
                  }}
                  testID={`timeline-item-${episode.id}`}
                />
              ))}
            </ListGroup>
          </View>
        );
      })}
      <Text variant="footnote" style={styles.footnote}>
        {t("timeline.footnote")}
      </Text>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    group: { gap: 8 },
    muted: { color: colors.textSecondary },
    footnote: { color: colors.textSecondary, paddingHorizontal: 4 },
  });
