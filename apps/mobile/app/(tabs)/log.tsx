import type { CheckIn } from "core";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { isOnDevice, useBackend, type StoredEpisode } from "../../src/backend";
import { checkInStore } from "../../src/checkins/store";
import { Button } from "../../src/components/Button";
import { EmergencyBanner } from "../../src/components/EmergencyBanner";
import { Face, toLevel, type Level } from "../../src/components/Face";
import { FacePicker } from "../../src/components/FacePicker";
import { Flower } from "../../src/components/Flower";
import { Screen } from "../../src/components/Screen";
import { Text } from "../../src/components/Text";
import { startText, symptomLabel } from "../../src/features/episodes/format";
import { episodeInputOf } from "../../src/features/episodes/input";
import { FirstGoal } from "../../src/features/firstDays/FirstGoal";
import { AroundYou, type Around } from "../../src/features/log/AroundYou";
import { deviceTimezone } from "../../src/features/log/form";
import { LogSheet } from "../../src/features/log/LogSheet";
import { findOngoing } from "../../src/features/log/ongoing";
import type { SaveState } from "../../src/features/log/saver";
import { isLocale } from "../../src/i18n";
import { usePreferences } from "../../src/profile";
import { haptics } from "../../src/theme/motion";
import { radii, type Theme } from "../../src/theme/tokens";
import { useStyles } from "../../src/theme/useStyles";
import { useReturn } from "../../src/useReturn";
import { track } from "../../src/usage";
import { useWidgetImport } from "../../src/widgets/imported";

export function greetingKey(hour: number) {
  if (hour >= 5 && hour < 12) return "log.greeting.morning";
  if (hour >= 12 && hour < 18) return "log.greeting.afternoon";
  return "log.greeting.evening";
}

/** After this long a new tap is a new entry, not a correction of the last one. */
const OUTCOME_MS = 10 * 60_000;

/** What the last tap led to; the title says it. */
type Outcome = { at: number } & Result;
type Result =
  | { kind: "none" }
  | { kind: "fine"; checkIn: CheckIn | null }
  | { kind: "logged"; episode: StoredEpisode }
  | { kind: "over" }
  | { kind: "failed" };

/** Today (FLOW-V2.md §4): four faces, and a card while symptoms last. */
export default function TodayScreen() {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const backend = useBackend();
  const { profile } = usePreferences();
  const { fontScale } = useWindowDimensions();
  const [episodes, setEpisodes] = useState<StoredEpisode[]>([]);
  const [outcome, setStored] = useState<Outcome>({ kind: "none", at: 0 });
  const setOutcome = useCallback((result: Result) => {
    setStored({ ...result, at: Date.now() });
  }, []);
  const [logging, setLogging] = useState<{
    level: Level;
    existing?: StoredEpisode;
  } | null>(null);

  const saving = useRef<Promise<unknown>>(Promise.resolve());

  const load = useCallback(async () => {
    const r = await backend.listEpisodes();
    // Without the list the faces still work; History reports load errors.
    if (r.ok) setEpisodes(r.value);
  }, [backend]);
  useFocusEffect(
    useCallback(() => {
      setOutcome({ kind: "none" });
      void load();
    }, [load, setOutcome]),
  );
  const isOld = () => Date.now() - outcome.at > OUTCOME_MS;
  // Coming back hours later is a new visit: a new greeting, and "Fine" is a new check-in.
  useReturn(() => {
    if (isOld()) setOutcome({ kind: "none" });
    void load();
  });

  useWidgetImport(load);

  // The widget opens /log?level=3 for "Awful" and "Other": go straight to the popup.
  const router = useRouter();
  const { level: asked } = useLocalSearchParams<{ level?: string }>();
  useEffect(() => {
    if (asked !== undefined && /^[123]$/.test(asked))
      setLogging({ level: toLevel(Number(asked)) });
  }, [asked]);

  const ongoing = findOngoing(episodes, new Date());

  const removeCheckIn = async () => {
    if (outcome.kind === "fine" && outcome.checkIn !== null)
      await checkInStore().remove(outcome.checkIn.id);
  };

  const pick = async (level: Level) => {
    if (level > 0) {
      setLogging({ level });
      return;
    }
    if (outcome.kind === "fine" && !isOld()) {
      await removeCheckIn();
      setOutcome({ kind: "none" });
      return;
    }
    // Check-ins are stored on the device only until the table exists (AAI-044).
    if (!isOnDevice(backend.mode)) {
      setOutcome({ kind: "fine", checkIn: null });
      return;
    }
    const r = await checkInStore().create({
      checked_at: new Date().toISOString(),
      timezone: deviceTimezone(),
      exposures: [],
      location: profile.home
        ? { lat: profile.home.lat, lon: profile.home.lon, source: "home" }
        : null,
    });
    if (r.ok) {
      haptics.success();
      track("entry_saved", {});
    } else track("error_shown", { where: "save" });
    setOutcome(r.ok ? { kind: "fine", checkIn: r.value } : { kind: "failed" });
  };

  const closed = async (result: Promise<SaveState>) => {
    const edited = logging?.existing !== undefined;
    setLogging(null);
    // Cleared here, not on opening: a cold start can't navigate yet. The same face works again.
    if (asked !== undefined) router.setParams({ level: undefined });
    const state = await result;
    if (state.kind === "failed") {
      track("error_shown", { where: "save" });
      setOutcome({ kind: "failed" });
    } else if (state.kind === "saved" && !edited) {
      // The same event as for "Fine", on purpose: see packages/core/src/usage.ts.
      track("entry_saved", {});
      let { episode } = state;
      // A symptom right after "Fine" corrects that tap. What was around stays true.
      if (!isOld()) {
        const around = outcome.kind === "fine" ? outcome.checkIn : null;
        if (around?.exposures_noted && episode.exposures.length === 0) {
          const r = await backend.updateEpisode(episode.id, {
            ...episodeInputOf(episode),
            exposures: around.exposures,
            exposures_noted: true,
          });
          if (r.ok) episode = r.value;
        }
        await removeCheckIn();
      }
      setOutcome({ kind: "logged", episode });
    } else if (state.kind === "saved") {
      // "What was around" writes the entry back; with the old one it would undo the edit.
      const { episode } = state;
      setStored((now) =>
        now.kind === "logged" && now.episode.id === episode.id
          ? { ...now, episode }
          : now,
      );
    }
    await load();
  };

  /** What was around; only entries that were just saved ask for it. */
  const setAround = async (around: Around) => {
    if (outcome.kind === "fine" && outcome.checkIn) {
      const { checkIn } = outcome;
      setOutcome({ kind: "fine", checkIn: { ...checkIn, ...around } });
      const r = await checkInStore().setAround(checkIn.id, around);
      if (!r.ok) setOutcome({ kind: "failed" });
    } else if (outcome.kind === "logged") {
      const { episode } = outcome;
      setOutcome({ kind: "logged", episode: { ...episode, ...around } });
      // One after the other, so a slow save can't undo a later tap.
      const save = saving.current.then(() =>
        backend.updateEpisode(episode.id, {
          ...episodeInputOf(episode),
          ...around,
        }),
      );
      saving.current = save;
      const r = await save;
      if (!r.ok) setOutcome({ kind: "failed" });
      await load();
    }
  };
  const asks =
    outcome.kind === "fine"
      ? outcome.checkIn
      : outcome.kind === "logged"
        ? outcome.episode
        : null;

  const endOngoing = async (episode: StoredEpisode) => {
    const minutes = Math.max(
      1,
      Math.round((Date.now() - Date.parse(episode.started_at)) / 60_000),
    );
    const r = await backend.updateEpisode(episode.id, {
      ...episodeInputOf(episode),
      duration_minutes: minutes,
    });
    if (r.ok) haptics.success();
    setOutcome({ kind: r.ok ? "over" : "failed" });
    await load();
  };

  const shown: Level =
    outcome.kind !== "fine" && ongoing ? toLevel(ongoing.severity) : 0;
  const [eyebrow, heading] =
    outcome.kind === "fine"
      ? [
          outcome.checkIn === null ? "" : t("log.savedTitle"),
          t("today.fineTitle"),
        ]
      : outcome.kind === "logged"
        ? [t("log.savedTitle"), t("today.loggedTitle")]
        : [
            outcome.kind === "over"
              ? t("today.over")
              : t(greetingKey(new Date().getHours())),
            t("log.title"),
          ];

  return (
    <Screen
      title={t("nav.log")}
      heading={heading}
      eyebrow={eyebrow || undefined}
      banner={ongoing?.red_flag ? <EmergencyBanner /> : null}
      fill
    >
      {outcome.kind === "failed" && (
        <Text variant="subhead" style={styles.error} role="alert">
          {`⚠ ${t("today.failed")}`}
        </Text>
      )}
      {/* With the card and the question, the flower would push the page into scrolling. */}
      {!(asks && ongoing && outcome.kind === "logged") && (
        <Flower level={shown} />
      )}
      <FacePicker
        label={t("log.title")}
        value={outcome.kind === "fine" ? 0 : null}
        onChange={(level) => void pick(level)}
      />
      {ongoing && (
        <View style={styles.card} testID="ongoing">
          <Face level={toLevel(ongoing.severity)} size={40} />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setLogging({
                level: toLevel(ongoing.severity),
                existing: ongoing,
              });
            }}
            style={[styles.cardText, { minWidth: 120 * fontScale }]}
            testID="ongoing-open"
          >
            <Text variant="headline" numberOfLines={3}>
              {ongoing.symptoms.map((s) => symptomLabel(s, locale)).join(", ")}
            </Text>
            <Text variant="subhead" style={styles.muted}>
              {t("today.since", {
                time: startText(
                  new Date(ongoing.started_at),
                  new Date(),
                  locale,
                ),
              })}
            </Text>
          </Pressable>
          <Button
            label={t("today.end")}
            onPress={() => void endOngoing(ongoing)}
            testID="ongoing-end"
          />
        </View>
      )}
      {asks && <FirstGoal version={outcome.at} />}
      {asks && <AroundYou value={asks} onChange={(a) => void setAround(a)} />}
      {logging && (
        <LogSheet
          level={logging.level}
          existing={logging.existing}
          history={episodes}
          onClose={(result) => void closed(result)}
        />
      )}
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 12,
      padding: 12,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    // Too narrow beside the face and the button, it moves to its own line.
    cardText: {
      flexGrow: 1,
      flexBasis: 0,
      minHeight: 44,
      justifyContent: "center",
    },
    muted: { color: colors.textSecondary },
    error: { color: colors.danger },
  });
