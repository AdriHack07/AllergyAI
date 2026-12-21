import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import {
  useBackend,
  type BackendError,
  type StoredEpisode,
} from "../../src/backend";
import { Screen } from "../../src/components/Screen";
import { AppState } from "../../src/components/AppState";
import { StateMessage } from "../../src/components/StateMessage";
import {
  dayLabel,
  formatTime,
  groupByDay,
  symptomLabel,
} from "../../src/features/episodes/format";
import { isLocale } from "../../src/i18n";
import {
  MIN_TOUCH_TARGET,
  type PressState,
  type Theme,
} from "../../src/theme/tokens";
import { useStyles } from "../../src/theme/useStyles";
import { textStyle } from "../../src/theme/typography";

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
      <Screen title={t("nav.timeline")}>
        <Text style={styles.muted}>{t("common.loading")}</Text>
      </Screen>
    );

  if (state.kind === "error" && state.error === "offline")
    return (
      <Screen title={t("nav.timeline")}>
        <AppState
          kind="offline"
          action={{ label: t("common.retry"), onPress: load }}
          testID="timeline-offline"
        />
      </Screen>
    );

  if (state.kind === "error")
    return (
      <Screen title={t("nav.timeline")}>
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
      <Screen title={t("nav.timeline")}>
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
  return (
    <Screen title={t("nav.timeline")}>
      {state.episodes.some((e) => e.sync_failed) && (
        <AppState kind="syncFailed" testID="timeline-sync-failed" />
      )}
      {groupByDay(state.episodes).map((group) => {
        const label = dayLabel(group.dayKey, locale, now);
        return (
          <View key={group.dayKey} style={styles.group}>
            <Text style={styles.day} role="heading" aria-level={2}>
              {label.kind === "date" ? label.text : t(`timeline.${label.kind}`)}
            </Text>
            {group.episodes.map((episode) => {
              const symptoms = episode.symptoms
                .map((code) => symptomLabel(code, locale))
                .join(", ");
              const severity = t("episode.severityValue", {
                level: episode.severity,
                label: t(`log.severityLevel.${String(episode.severity)}`),
              });
              const time = formatTime(episode.started_at, locale);
              return (
                <Pressable
                  key={episode.id}
                  role="link"
                  onPress={() => {
                    router.push({
                      pathname: "/episode",
                      params: { id: episode.id },
                    });
                  }}
                  style={({ focused }: PressState) => [
                    styles.item,
                    focused && styles.focused,
                  ]}
                  testID={`timeline-item-${episode.id}`}
                >
                  <Text style={styles.time}>{time}</Text>
                  <View style={styles.itemBody}>
                    <Text style={styles.symptoms}>{symptoms}</Text>
                    <Text style={styles.muted}>{severity}</Text>
                    {episode.pending_sync && (
                      <Text style={styles.muted}>
                        {`⟳ ${t("timeline.notSynced")}`}
                      </Text>
                    )}
                    {episode.red_flag && (
                      <Text style={styles.redFlag}>
                        {`⚠ ${t("episode.redFlagIndicator")}`}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    group: { gap: 8 },
    day: { ...textStyle("headline"), color: colors.text },
    item: {
      minHeight: MIN_TOUCH_TARGET,
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
      padding: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.chevron,
      backgroundColor: colors.bg,
    },
    focused: {
      outlineWidth: 3,
      outlineColor: colors.focus,
      outlineStyle: "solid",
    },
    time: { ...textStyle("headline"), color: colors.text },
    itemBody: { flex: 1, gap: 4 },
    symptoms: { ...textStyle("headline"), color: colors.text },
    muted: { ...textStyle("body"), color: colors.textSecondary },
    redFlag: {
      ...textStyle("subhead", { strong: true }),
      color: colors.danger,
    },
  });
