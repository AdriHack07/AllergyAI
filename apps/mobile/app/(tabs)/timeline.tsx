import type { CheckIn } from "core";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { isOnDevice, useBackend, type StoredEpisode } from "../../src/backend";
import { checkInStore } from "../../src/checkins/store";
import { AppState } from "../../src/components/AppState";
import { Button } from "../../src/components/Button";
import { Icon } from "../../src/components/Icon";
import { fitTitleSize } from "../../src/components/LargeTitle";
import { Screen } from "../../src/components/Screen";
import { StateMessage } from "../../src/components/StateMessage";
import { Text } from "../../src/components/Text";
import { useEntries } from "../../src/features/analysis/useEntries";
import { dayLabel, localDayKey } from "../../src/features/episodes/format";
import { MonthGrid, WeekStrip } from "../../src/features/history/Calendar";
import {
  addDays,
  addMonths,
  dateOfKey,
  dayKeyIn,
  dayLevel,
  entriesByDay,
  monthOf,
  weekOf,
} from "../../src/features/history/calendar";
import { EpisodeCard, FineCard } from "../../src/features/history/EntryCard";
import { deviceTimezone } from "../../src/features/log/form";
import { LogSheet } from "../../src/features/log/LogSheet";
import type { SaveState } from "../../src/features/log/saver";
import { isLocale } from "../../src/i18n";
import { dateTag } from "../../src/i18n/region";
import { usePreferences } from "../../src/profile";
import { focusRing } from "../../src/theme/focusRing";
import { haptics } from "../../src/theme/motion";
import {
  MIN_TOUCH_TARGET,
  type PressState,
  type Theme,
} from "../../src/theme/tokens";
import { useStyles } from "../../src/theme/useStyles";
import { useTheme } from "../../src/theme/useTheme";
import { track } from "../../src/usage";

/** How far back a fine day can still be filled in; older ones are guesses. */
const FILL_IN_DAYS = 7;

/** Both arrows, the chevron and the gaps between them. */
const HEADER_BUTTONS = 2 * MIN_TOUCH_TARGET + 20 + 3 * 8;

/** History (FLOW-V2.md §5): a week or month of faces, and the chosen day in full. */
export default function HistoryScreen() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const { state, reload } = useEntries();

  const retry = { label: t("common.retry"), onPress: () => void reload() };
  if (state.kind === "loading")
    return (
      <Screen title={t("nav.timeline")}>
        <Text style={styles.secondary}>{t("common.loading")}</Text>
      </Screen>
    );
  if (state.kind === "error" && state.error === "offline")
    return (
      <Screen title={t("nav.timeline")}>
        <AppState kind="offline" action={retry} testID="timeline-offline" />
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
          action={retry}
          testID="timeline-error"
        />
      </Screen>
    );
  if (state.episodes.length === 0 && state.checkIns.length === 0)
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
  return (
    <History
      episodes={state.episodes}
      checkIns={state.checkIns}
      reload={reload}
    />
  );
}

function History({
  episodes,
  checkIns,
  reload,
}: {
  episodes: StoredEpisode[];
  checkIns: CheckIn[];
  reload: () => Promise<void>;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const { width, fontScale } = useWindowDimensions();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const backend = useBackend();
  // The report links to an episode; History opens on its day.
  const { episode: linkedId } = useLocalSearchParams<{ episode?: string }>();
  const today = localDayKey(new Date());
  const days = useMemo(
    () => entriesByDay(episodes, checkIns),
    [episodes, checkIns],
  );
  const oldest = [...days.keys()].reduce((a, b) => (a < b ? a : b), today);
  // After travelling west, an entry's own day can be after today here.
  const latest = [...days.keys()].reduce((a, b) => (a > b ? a : b), today);

  const linked = episodes.find((e) => e.id === linkedId);
  // Null is today, whichever day that is: the app can stay open overnight.
  const [picked, setPicked] = useState<{ link?: string; day: string | null }>({
    day: null,
  });
  // A new link wins until the person picks another day.
  const selected =
    linked && picked.link !== linked.id
      ? dayKeyIn(linked.started_at, linked.timezone)
      : (picked.day ?? today);
  const select = useCallback(
    (day: string) => {
      setPicked({ link: linkedId, day: day === today ? null : day });
    },
    [linkedId, today],
  );

  /** Any day of the month on show, or null while the week is. */
  const [month, setMonth] = useState<string | null>(null);
  const [editing, setEditing] = useState<StoredEpisode | null>(null);

  const { profile } = usePreferences();
  const [fillFailed, setFillFailed] = useState<string | null>(null);
  const [filling, setFilling] = useState(false);
  // Check-ins are stored on the device only until the table exists (AAI-044).
  const canFillIn =
    isOnDevice(backend.mode) &&
    selected <= today &&
    selected > addDays(today, -FILL_IN_DAYS);
  const fillInFine = async () => {
    setFilling(true);
    const now = new Date();
    const [y = 0, m = 1, d = 1] = selected.split("-").map(Number);
    const noon = new Date(y, m - 1, d, 12);
    const r = await checkInStore().create({
      checked_at: (noon < now ? noon : now).toISOString(),
      timezone: deviceTimezone(),
      exposures: [],
      location: profile.home
        ? { lat: profile.home.lat, lon: profile.home.lon, source: "home" }
        : null,
    });
    setFillFailed(r.ok ? null : selected);
    if (r.ok) haptics.success();
    await reload();
    setFilling(false);
  };

  const turnWeek = useCallback(
    (weeks: 1 | -1) => {
      const next = addDays(selected, 7 * weeks);
      if (weeks < 0 && (weekOf(next)[6] ?? next) < oldest) return;
      if ((weekOf(next)[0] ?? next) > latest) return;
      select(next > latest ? latest : next);
    },
    [latest, oldest, select, selected],
  );
  const canGoBack =
    month === null
      ? (weekOf(selected)[0] ?? selected) > oldest
      : monthOf(month) > monthOf(oldest);
  const canGoOn =
    month === null
      ? (weekOf(selected)[6] ?? selected) < latest
      : monthOf(month) < monthOf(latest);
  const turn = (by: 1 | -1) => {
    if (month === null) turnWeek(by);
    else setMonth(addMonths(month, by));
  };

  const shown = month ?? selected;
  const monthName = new Intl.DateTimeFormat(dateTag(locale), {
    month: "long",
    ...(shown.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(dateOfKey(shown));
  // The arrows sit beside it, so a long month at large text gets smaller, not cut.
  const titleSize = fitTitleSize(monthName, width - HEADER_BUTTONS, fontScale);
  const label = dayLabel(selected, locale, new Date());
  const entries = days.get(selected) ?? [];
  const levelOf = (day: string) => dayLevel(days.get(day));
  const sources = new Set(
    entries.flatMap((e) =>
      e.kind === "episode" && e.episode.context?.status === "ok"
        ? [`${t("context.source")}: ${e.episode.context.attribution}`]
        : [],
    ),
  );

  const closed = async (result: Promise<SaveState>) => {
    const before = editing;
    setEditing(null);
    const saved = await result;
    await reload();
    // Moved to another day: go along, so the entry doesn't seem to vanish.
    if (
      before &&
      saved.kind === "saved" &&
      saved.episode.started_at !== before.started_at
    )
      select(dayKeyIn(saved.episode.started_at, saved.episode.timezone));
  };

  return (
    <Screen
      title={t("nav.timeline")}
      header={
        <View style={styles.header}>
          <View role="heading" aria-level={1} style={styles.heading}>
            <Pressable
              role="button"
              aria-label={t(
                month === null ? "history.showMonth" : "history.showWeek",
                { month: monthName },
              )}
              aria-expanded={month !== null}
              onPress={() => {
                if (month === null)
                  track("feature_used", { feature: "history_calendar" });
                setMonth(month === null ? selected : null);
              }}
              testID="history-title"
              style={({ focused }: PressState) => [
                styles.titleButton,
                focused && focusRing(colors.focus),
              ]}
            >
              <Text
                variant="largeTitle"
                style={[
                  styles.title,
                  { fontSize: titleSize, lineHeight: titleSize * 1.2 },
                ]}
              >
                {monthName}
              </Text>
              <View style={month !== null && styles.flipped}>
                <Icon name="chevronDown" size={20} color={colors.primary} />
              </View>
            </Pressable>
          </View>
          {([-1, 1] as const).map((by) => {
            const enabled = by < 0 ? canGoBack : canGoOn;
            const unit = month === null ? "Week" : "Month";
            return (
              <Pressable
                key={by}
                role="button"
                aria-label={t(
                  by < 0 ? `history.previous${unit}` : `history.next${unit}`,
                )}
                aria-disabled={!enabled}
                disabled={!enabled}
                onPress={() => {
                  turn(by);
                }}
                testID={by < 0 ? "history-previous" : "history-next"}
                style={({ focused }: PressState) => [
                  styles.arrow,
                  !enabled && styles.off,
                  focused && focusRing(colors.focus),
                ]}
              >
                <Icon
                  name={by < 0 ? "chevronLeft" : "chevronRight"}
                  size={20}
                  color={colors.primary}
                />
              </Pressable>
            );
          })}
        </View>
      }
    >
      {episodes.some((e) => e.sync_failed) && (
        <AppState kind="syncFailed" testID="timeline-sync-failed" />
      )}
      {month === null ? (
        <WeekStrip
          selected={selected}
          latest={latest}
          levelOf={levelOf}
          onSelect={select}
          onTurn={turnWeek}
        />
      ) : (
        <MonthGrid
          month={month}
          selected={selected}
          latest={latest}
          levelOf={levelOf}
          onSelect={(day) => {
            select(day);
            setMonth(null);
          }}
        />
      )}
      <View style={styles.day}>
        <Text
          variant="headline"
          role="heading"
          aria-level={2}
          style={styles.dayTitle}
          testID="history-day"
        >
          {label.kind === "date" ? label.text : t(`timeline.${label.kind}`)}
        </Text>
        {entries.length === 0 && (
          <Text style={[styles.secondary, styles.dayTitle]}>
            {t("history.none")}
          </Text>
        )}
        {entries.length === 0 && canFillIn && (
          <Button
            label={t("history.addFine")}
            variant="secondary"
            disabled={filling}
            onPress={() => void fillInFine()}
            testID="history-add-fine"
          />
        )}
        {fillFailed === selected && (
          <Text style={[styles.secondary, styles.dayTitle]} role="alert">
            {`⚠ ${t("today.failed")}`}
          </Text>
        )}
        {entries.map((entry) =>
          entry.kind === "episode" ? (
            <EpisodeCard
              key={entry.episode.id}
              episode={entry.episode}
              onEdit={() => {
                setEditing(entry.episode);
              }}
              onDelete={async () => {
                const r = await backend.deleteEpisode(entry.episode.id);
                if (r.ok) await reload();
                return r.ok;
              }}
            />
          ) : (
            <FineCard
              key={entry.checkIn.id}
              id={entry.checkIn.id}
              at={entry.at}
              timezone={entry.checkIn.timezone}
              exposures={entry.checkIn.exposures}
              onDelete={async () => {
                const r = await checkInStore().remove(entry.checkIn.id);
                if (r.ok) await reload();
                return r.ok;
              }}
            />
          ),
        )}
        {sources.size > 0 && (
          <Text
            variant="footnote"
            style={[styles.secondary, styles.dayTitle]}
            testID="context-attribution"
          >
            {[t("history.units"), ...sources].join(" ")}
          </Text>
        )}
      </View>
      {editing && (
        <LogSheet
          existing={editing}
          history={episodes}
          onClose={(result) => void closed(result)}
        />
      )}
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    secondary: { color: colors.textSecondary },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingLeft: 4,
    },
    heading: { flex: 1, minWidth: 0, alignItems: "flex-start" },
    titleButton: {
      maxWidth: "100%",
      minHeight: MIN_TOUCH_TARGET,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderRadius: 12,
    },
    title: { flexShrink: 1 },
    flipped: { transform: [{ rotate: "180deg" }] },
    arrow: {
      width: MIN_TOUCH_TARGET,
      height: MIN_TOUCH_TARGET,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 999,
      backgroundColor: colors.surface,
    },
    off: { opacity: 0.4 },
    day: { gap: 10 },
    dayTitle: { paddingHorizontal: 4 },
  });
