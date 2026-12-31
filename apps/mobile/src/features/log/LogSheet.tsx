import { detectRedFlags, roundLocation, SYMPTOMS } from "core";
import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useTranslation } from "react-i18next";
import {
  useBackend,
  type EpisodeInput,
  type StoredEpisode,
} from "../../backend";
import { Button } from "../../components/Button";
import { Chip } from "../../components/Chip";
import { DoneButton } from "../../components/DoneButton";
import { EmergencyBanner } from "../../components/EmergencyBanner";
import { toLevel, type Level } from "../../components/Face";
import { FacePicker } from "../../components/FacePicker";
import { Flower } from "../../components/Flower";
import { Icon, type IconName } from "../../components/Icon";
import { Sheet } from "../../components/Sheet";
import { SymptomPill } from "../../components/SymptomPill";
import { Text } from "../../components/Text";
import { isLocale } from "../../i18n";
import { usePreferences } from "../../profile";
import { focusRing } from "../../theme/focusRing";
import { haptics } from "../../theme/motion";
import {
  MIN_TOUCH_TARGET,
  type PressState,
  type Theme,
} from "../../theme/tokens";
import { textStyle } from "../../theme/typography";
import { useStyles } from "../../theme/useStyles";
import { useTheme } from "../../theme/useTheme";
import { durationText, startText, symptomLabel } from "../episodes/format";
import {
  LocationPicker,
  locationName,
  type ChosenLocation,
} from "../location/LocationPicker";
import {
  EARLIER_OPTIONS_MIN,
  emptyForm,
  EXPOSURE_CHIPS,
  formatLocalDateTime,
  formFromEpisode,
  parseLocalDateTime,
  validateLogForm,
  type FieldErrors,
  type LogForm,
} from "./form";
import { EpisodeSaver, type SaveState } from "./saver";
import { StartPicker } from "./StartPicker";
import { quickSymptoms, symptomIcon } from "./symptoms";

/** Narrower than this (times the text size) Location, Time and Note wrap. */
const ADD_MIN_WIDTH = 88;
const DURATIONS_MIN = [15, 30, 60, 120, 240, 480, 1440] as const;
type Part = "other" | "location" | "time" | "note";

/** Keeps what the popup doesn't edit when an episode is changed (AAI-019). */
function withStored(input: EpisodeInput, stored: StoredEpisode): EpisodeInput {
  const sameSpot =
    input.location?.lat === stored.location?.lat &&
    input.location?.lon === stored.location?.lon;
  // The form shows minutes only. An untouched time keeps its seconds, or every edit would
  // count as a new time and drop the weather already stored.
  const minute = (iso: string) => formatLocalDateTime(new Date(iso));
  const sameTime = minute(input.started_at) === minute(stored.started_at);
  const exposures = [
    ...input.exposures,
    ...stored.exposures.filter(
      (e) => !EXPOSURE_CHIPS.some((c) => c.key === e.item),
    ),
  ];
  return {
    ...input,
    started_at: sameTime ? stored.started_at : input.started_at,
    timezone: stored.timezone,
    onset_to_peak_minutes: stored.onset_to_peak_minutes,
    location: sameSpot ? stored.location : input.location,
    exposures,
    // "None of these" stays answered unless something was added or taken away here.
    exposures_noted:
      exposures.length > 0 ||
      (stored.exposures.length === 0 && stored.exposures_noted === true),
  };
}

interface LogSheetProps {
  /** Strength chosen on Today; ignored when editing. */
  level?: Level;
  /** Edit this episode instead of starting a new one. */
  existing?: StoredEpisode;
  /** Past episodes, to offer the person's usual symptoms first. */
  history: readonly StoredEpisode[];
  /** Called at once on closing, with the outcome once every write is done. */
  onClose: (outcome: Promise<SaveState>) => void;
}

/** The logging popup: the first symptom saves, everything else is optional. */
export function LogSheet({
  level = 1,
  existing,
  history,
  onClose,
}: LogSheetProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const backend = useBackend();
  const { profile } = usePreferences();
  const home: ChosenLocation | null = profile.home
    ? {
        coords: roundLocation(profile.home),
        source: "home",
        placeName: profile.home.placeName,
      }
    : null;
  // "Now" means when the popup opened, however long the person takes.
  const [openedAt] = useState(() => new Date());
  const [form, setForm] = useState<LogForm>(() =>
    existing
      ? formFromEpisode(existing)
      : {
          ...emptyForm(),
          severity: level,
          location: home,
        },
  );
  const [quick] = useState(() => quickSymptoms(history, existing?.symptoms));
  const [part, setPart] = useState<Part | null>(null);
  // "Trouble breathing or swelling?" was tapped: show the message, store nothing.
  const [askedForHelp, setAskedForHelp] = useState(false);
  const [keepOne, setKeepOne] = useState(false);
  const [save, setSave] = useState<SaveState>(
    existing ? { kind: "saved", episode: existing } : { kind: "empty" },
  );
  // One saver per opening: a new one would create a second episode.
  const [saver] = useState(() => new EpisodeSaver(backend, setSave, existing));

  /** Applies a change and saves it; returns the errors when it can't be saved. */
  const change = (patch: Partial<LogForm>): FieldErrors | null => {
    const next = { ...form, ...patch };
    if (next.symptoms.length === 0) {
      setForm(next);
      saver.set(null);
      return null;
    }
    const result = validateLogForm(next, openedAt);
    if (!result.ok) return result.errors;
    setForm(next);
    saver.set(existing ? withStored(result.episode, existing) : result.episode);
    return null;
  };

  const pickLevel = (severity: Level) => {
    // Before the first symptom there is nothing to save yet.
    if (form.symptoms.length === 0) setForm((f) => ({ ...f, severity }));
    else change({ severity });
  };

  const toggleSymptom = (code: string) => {
    const had = form.symptoms.includes(code);
    if (had && existing && form.symptoms.length === 1) {
      setKeepOne(true);
      return;
    }
    setKeepOne(false);
    if (form.symptoms.length === 0) haptics.success();
    change({
      symptoms: had
        ? form.symptoms.filter((s) => s !== code)
        : [...form.symptoms, code],
    });
  };

  const close = () => {
    onClose(saver.settled());
  };

  // Checked on what is on screen, so the message never waits for a save.
  const isFlagged = (notes: string) =>
    askedForHelp ||
    detectRedFlags({
      symptoms: form.symptoms,
      severity: form.severity ?? 0,
      onset_to_peak_minutes: existing?.onset_to_peak_minutes ?? null,
      notes,
    }).red_flag;
  const flagged = isFlagged(form.notes);

  const others = form.symptoms.filter((s) => !quick.includes(s));
  const otherLabel =
    others.length === 0
      ? t("log.other")
      : others.length === 1
        ? symptomLabel(others[0] ?? "", locale)
        : t("log.moreCount", { count: others.length });
  const startedAt =
    form.onset === "now"
      ? null
      : form.earlierMinutes !== null
        ? new Date(openedAt.getTime() - form.earlierMinutes * 60_000)
        : parseLocalDateTime(form.customStart);
  const start = startedAt && startText(startedAt, openedAt, locale);
  const exposureNames = form.exposures.map((e) => t(`log.exposure.${e}`));
  const atHome = form.location?.source === "home";
  const place =
    form.location === null || atHome ? null : locationName(form.location, t);
  const minutes = form.durationMinutes
    ? durationText(Number(form.durationMinutes), t)
    : null;

  const inBook = save.kind !== "empty" && form.symptoms.length > 0;
  const title =
    existing !== undefined
      ? t("log.editTitle")
      : inBook && save.kind === "saved"
        ? t("log.savedTitle")
        : t("log.what");

  return (
    <Sheet
      open
      title={title}
      titleIcon={
        inBook && save.kind === "saved" && !existing ? (
          <Icon name="check" size={24} color={colors.primary} strokeWidth={3} />
        ) : null
      }
      banner={flagged ? <EmergencyBanner /> : null}
      above={
        flagged ? <View /> : <Flower level={toLevel(form.severity ?? 1)} />
      }
      covered={part !== null}
      onClose={close}
      testID="log-sheet"
    >
      <FacePicker
        label={t("log.severity")}
        levels={[1, 2, 3]}
        value={toLevel(form.severity ?? 1)}
        size={54}
        onChange={pickLevel}
      />
      <View style={styles.grid} role="group" aria-label={t("log.symptoms")}>
        {quick.map((code) => (
          <SymptomPill
            key={code}
            label={symptomLabel(code, locale)}
            icon={symptomIcon(code)}
            selected={form.symptoms.includes(code)}
            onPress={() => {
              toggleSymptom(code);
            }}
            testID={`symptom-${code}`}
          />
        ))}
        <SymptomPill
          role="button"
          label={otherLabel}
          icon="plus"
          selected={others.length > 0}
          onPress={() => {
            setPart("other");
          }}
          testID="symptom-other"
        />
      </View>
      <View style={styles.adds}>
        <AddButton
          icon="pin"
          name={t("log.add.location")}
          value={
            [place, ...exposureNames].filter((x) => x !== null).join(", ") ||
            null
          }
          onPress={() => {
            setPart("location");
          }}
          testID="add-location"
        />
        <AddButton
          icon="clock"
          name={t("log.add.time")}
          value={[start, minutes].filter((x) => x !== null).join(", ") || null}
          onPress={() => {
            setPart("time");
          }}
          testID="add-time"
        />
        <AddButton
          icon="pencil"
          name={t("log.add.note")}
          value={form.notes || null}
          onPress={() => {
            setPart("note");
          }}
          testID="add-note"
        />
      </View>
      <View style={styles.status} aria-live="polite">
        {save.kind === "failed" ? (
          <>
            <Text variant="subhead" style={styles.error} role="alert">
              {`⚠ ${t("log.saveFailed")}`}
            </Text>
            <Button
              label={t("common.retry")}
              variant="secondary"
              onPress={() => {
                saver.retry();
              }}
              testID="save-retry"
            />
          </>
        ) : keepOne ? (
          <Text variant="subhead" style={styles.hint}>
            {t("log.keepOne")}
          </Text>
        ) : save.kind === "saved" && save.episode.pending_sync ? (
          <Text variant="subhead" style={styles.hint} testID="save-pending">
            {t("log.savedOffline")}
          </Text>
        ) : form.severity === 3 && !flagged ? (
          <Button
            label={t("log.troubleBreathing")}
            variant="danger"
            onPress={() => {
              setAskedForHelp(true);
            }}
            testID="ask-help"
          />
        ) : inBook ? (
          <Text variant="subhead" style={styles.hint} testID="save-state">
            {save.kind === "saving" ? t("log.saving") : " "}
          </Text>
        ) : (
          <Text variant="subhead" style={styles.hint}>
            {t("log.tapHint")}
          </Text>
        )}
      </View>

      <Sheet
        open={part === "other"}
        title={t("log.otherTitle")}
        onClose={() => {
          setPart(null);
        }}
      >
        <View style={styles.chips} role="group" aria-label={t("log.symptoms")}>
          {SYMPTOMS.filter((s) => !quick.includes(s.code)).map((s) => (
            <Chip
              key={s.code}
              role="checkbox"
              label={s.label[locale]}
              selected={form.symptoms.includes(s.code)}
              onPress={() => {
                toggleSymptom(s.code);
                setPart(null);
              }}
              testID={`symptom-${s.code}`}
            />
          ))}
        </View>
      </Sheet>

      <Sheet
        open={part === "location"}
        title={t("log.add.location")}
        onClose={() => {
          setPart(null);
        }}
      >
        <LocationPicker
          label={null}
          home={home}
          value={form.location}
          onChange={(location) => {
            // Without a symptom there is nothing to save yet, only to remember.
            if (form.symptoms.length === 0)
              setForm((f) => ({ ...f, location }));
            else change({ location });
          }}
        />
        <Text variant="headline">{t("log.around")}</Text>
        <View style={styles.chips} role="group" aria-label={t("log.around")}>
          {EXPOSURE_CHIPS.map((chip) => (
            <Chip
              key={chip.key}
              role="checkbox"
              label={t(`log.exposure.${chip.key}`)}
              selected={form.exposures.includes(chip.key)}
              onPress={() => {
                const exposures = form.exposures.includes(chip.key)
                  ? form.exposures.filter((e) => e !== chip.key)
                  : [...form.exposures, chip.key];
                if (form.symptoms.length === 0)
                  setForm((f) => ({ ...f, exposures }));
                else change({ exposures });
              }}
              testID={`exposure-${chip.key}`}
            />
          ))}
        </View>
        <DoneButton />
      </Sheet>

      {part === "time" && (
        <TimeSheet
          form={form}
          openedAt={openedAt}
          onApply={(patch) => {
            if (form.symptoms.length === 0) {
              setForm((f) => ({ ...f, ...patch }));
              return;
            }
            change(patch);
          }}
          onClose={() => {
            setPart(null);
          }}
        />
      )}
      {part === "note" && (
        <NoteSheet
          initial={form.notes}
          onSave={(notes) => {
            if (notes === form.notes) return;
            if (form.symptoms.length === 0) setForm((f) => ({ ...f, notes }));
            else change({ notes });
            // The emergency message is under this sheet: no animation in its way.
            if (isFlagged(notes)) setPart(null);
          }}
          onClose={() => {
            setPart(null);
          }}
        />
      )}
    </Sheet>
  );
}

function AddButton({
  icon,
  name,
  value,
  onPress,
  testID,
}: {
  icon: IconName;
  name: string;
  value: string | null;
  onPress: () => void;
  testID: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${name}: ${value}` : name}
      onPress={onPress}
      testID={testID}
      style={({ focused }: PressState) => [
        styles.add,
        { minWidth: ADD_MIN_WIDTH * fontScale },
        value !== null && styles.addSet,
        focused && focusRing(colors.focus),
      ]}
    >
      <Icon name={icon} size={18} color={colors.onPrimarySoft} />
      <Text variant="subhead" numberOfLines={1} style={styles.addText}>
        {value ?? name}
      </Text>
    </Pressable>
  );
}

/** Quick choices apply at once; another start time and the duration on closing. */
function TimeSheet({
  form,
  openedAt,
  onApply,
  onClose,
}: {
  form: LogForm;
  openedAt: Date;
  onApply: (patch: Partial<LogForm>) => void;
  onClose: () => void;
}) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const [start, setStart] = useState(form.customStart);
  const [duration, setDuration] = useState(form.durationMinutes);
  const [errors, setErrors] = useState<FieldErrors>({});
  // "It's over" stores any number of minutes; that one is offered as well.
  const [durations] = useState(() =>
    [...new Set([...DURATIONS_MIN, Number(form.durationMinutes)])]
      .filter((min) => min > 0)
      .sort((a, b) => a - b),
  );

  const chosen = (): { patch: Partial<LogForm>; errors: FieldErrors } => {
    const patch: Partial<LogForm> = {
      durationMinutes: duration,
      ...(start.trim() !== ""
        ? {
            onset: "earlier" as const,
            earlierMinutes: null,
            customStart: start,
          }
        : {}),
    };
    // Only the time fields matter here; a stand-in symptom satisfies the rest.
    const r = validateLogForm(
      { ...form, ...patch, symptoms: ["sneezing"] },
      openedAt,
    );
    return { patch, errors: r.ok ? {} : r.errors };
  };

  return (
    <Sheet
      open
      title={t("log.add.time")}
      onDismiss={() => {
        // The x keeps a valid time and drops one that can't be saved.
        const r = chosen();
        if (Object.keys(r.errors).length === 0) onApply(r.patch);
      }}
      onClose={onClose}
    >
      <Text variant="headline">{t("log.onset")}</Text>
      <View style={styles.chips} role="radiogroup" aria-label={t("log.onset")}>
        <Chip
          role="radio"
          label={t("log.onsetNow")}
          selected={form.onset === "now" && start === ""}
          onPress={() => {
            setStart("");
            setErrors({});
            onApply({ onset: "now", earlierMinutes: null, customStart: "" });
          }}
          testID="onset-now"
        />
        {EARLIER_OPTIONS_MIN.map((min) => (
          <Chip
            key={min}
            role="radio"
            label={
              min < 60
                ? t("log.minutesAgo", { count: min })
                : t("log.hoursAgo", { count: min / 60 })
            }
            selected={form.earlierMinutes === min && start === ""}
            onPress={() => {
              setStart("");
              setErrors({});
              onApply({
                onset: "earlier",
                earlierMinutes: min,
                customStart: "",
              });
            }}
            testID={`earlier-${String(min)}`}
          />
        ))}
      </View>
      <StartPicker
        value={start}
        shown={
          parseLocalDateTime(start) ??
          new Date(openedAt.getTime() - (form.earlierMinutes ?? 0) * 60_000)
        }
        onChange={(value) => {
          setStart(value);
          setErrors({});
        }}
      />
      {errors.start && (
        <Text variant="subhead" style={styles.error} role="alert">
          {`⚠ ${t(`log.errors.${errors.start}`)}`}
        </Text>
      )}
      <Text variant="headline">{t("log.howLong")}</Text>
      <View
        style={styles.chips}
        role="radiogroup"
        aria-label={t("log.howLong")}
      >
        {durations.map((min) => (
          <Chip
            key={min}
            role="radio"
            label={durationText(min, t)}
            selected={duration === String(min)}
            onPress={() => {
              setDuration(duration === String(min) ? "" : String(min));
            }}
            testID={`duration-${String(min)}`}
          />
        ))}
      </View>
      <DoneButton
        ready={() => {
          const r = chosen();
          setErrors(r.errors);
          return Object.keys(r.errors).length === 0;
        }}
      />
    </Sheet>
  );
}

function NoteSheet({
  initial,
  onSave,
  onClose,
}: {
  initial: string;
  /** At once on closing: a red flag in the note must not wait for the sheet. */
  onSave: (notes: string) => void;
  onClose: () => void;
}) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const [notes, setNotes] = useState(initial);
  return (
    <Sheet
      open
      title={t("log.add.note")}
      onDismiss={() => {
        onSave(notes.trim());
      }}
      onClose={onClose}
    >
      <TextInput
        accessibilityLabel={t("log.notes")}
        value={notes}
        onChangeText={setNotes}
        multiline
        numberOfLines={4}
        maxLength={2000}
        style={[styles.input, styles.notes]}
        testID="notes"
      />
      <Text variant="subhead" style={styles.hint}>
        {t("log.notesHint")}
      </Text>
      <DoneButton />
    </Sheet>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    adds: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    add: {
      flexGrow: 1,
      flexBasis: 0,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      minHeight: MIN_TOUCH_TARGET,
      paddingHorizontal: 8,
      borderRadius: 999,
      backgroundColor: colors.primarySoft,
      borderWidth: 2,
      borderColor: colors.primarySoft,
    },
    addSet: { borderColor: colors.primary },
    addText: {
      flexShrink: 1,
      fontWeight: "600",
      color: colors.onPrimarySoft,
    },
    status: { minHeight: 24, gap: 8 },
    hint: { color: colors.textSecondary, textAlign: "center" },
    error: { color: colors.danger },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    input: {
      ...textStyle("body"),
      minHeight: 48,
      borderRadius: 14,
      paddingHorizontal: 16,
      color: colors.text,
      backgroundColor: colors.surface,
    },
    notes: { minHeight: 110, paddingTop: 12, textAlignVertical: "top" },
  });
