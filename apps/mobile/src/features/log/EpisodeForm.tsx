import { SYMPTOMS } from "core";
import { useState, type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useTranslation } from "react-i18next";
import type { EpisodeInput } from "../../backend";
import { Chip } from "../../components/Chip";
import type { IconName } from "../../components/Icon";
import { PrimaryButton } from "../../components/PrimaryButton";
import { SectionHeader } from "../../components/SectionHeader";
import { SeverityPicker } from "../../components/SeverityPicker";
import { SymptomCard } from "../../components/SymptomCard";
import {
  LocationPicker,
  type ChosenLocation,
} from "../location/LocationPicker";
import { isLocale } from "../../i18n";
import { MIN_TOUCH_TARGET, radii, type Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { textStyle } from "../../theme/typography";
import {
  COMMON_SYMPTOMS,
  EARLIER_OPTIONS_MIN,
  EXPOSURE_CHIPS,
  validateLogForm,
  type FieldError,
  type FieldErrors,
  type LogForm,
} from "./form";

interface EpisodeFormProps {
  initial: LogForm;
  submitLabel: string;
  /** Returns true when saved; false keeps the form as it is and shows an error. */
  onSubmit: (episode: EpisodeInput) => Promise<boolean>;
  /** Shown above the symptoms; gets the location chosen in the form. */
  note?: (location: ChosenLocation | null) => ReactNode;
  /** Places the fields and the save action; by default the action follows them. */
  layout?: (fields: ReactNode, action: ReactNode) => ReactNode;
}

const SYMPTOM_ICONS: Partial<Record<string, IconName>> = {
  sneezing: "wind",
  runny_nose: "drop",
  blocked_nose: "blocked",
  itchy_nose: "wind",
  itchy_eyes: "eye",
  watery_eyes: "watery",
  red_eyes: "eye",
  cough: "cough",
  hives: "sun",
  itchy_skin: "sun",
  rash: "sun",
};

const toggle = <T,>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

function FieldErrorText({ error }: { error: FieldError | undefined }) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <Text style={styles.error} accessibilityLiveRegion="polite" role="alert">
      {`⚠ ${t(`log.errors.${error}`)}`}
    </Text>
  );
}

export function EpisodeForm({
  initial,
  submitLabel,
  onSubmit,
  note,
  layout,
}: EpisodeFormProps) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const { width, fontScale } = useWindowDimensions();
  // One column when two would break long words.
  const column = width < 360 || fontScale > 1.3 ? "100%" : "50%";
  const [form, setForm] = useState<LogForm>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [showAll, setShowAll] = useState(
    initial.symptoms.some(
      (s) => !(COMMON_SYMPTOMS as readonly string[]).includes(s),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const update = (patch: Partial<LogForm>) => {
    setForm((f) => ({ ...f, ...patch }));
  };

  const symptoms = showAll
    ? [
        ...COMMON_SYMPTOMS,
        ...SYMPTOMS.map((s) => s.code).filter(
          (c) => !(COMMON_SYMPTOMS as readonly string[]).includes(c),
        ),
      ]
    : COMMON_SYMPTOMS;
  const label = (code: string) =>
    SYMPTOMS.find((s) => s.code === code)?.label[locale] ?? code;

  const submit = async () => {
    const result = validateLogForm(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    const saved = await onSubmit(result.episode);
    setSaving(false);
    setSaveFailed(!saved);
  };

  const fields = (
    <View style={styles.form}>
      {note?.(form.location)}
      <View style={styles.group} role="group" aria-label={t("log.symptoms")}>
        <View style={styles.grid}>
          {symptoms.map((code) => (
            <View key={code} style={[styles.cell, { width: column }]}>
              <SymptomCard
                label={label(code)}
                icon={SYMPTOM_ICONS[code] ?? "plus"}
                selected={form.symptoms.includes(code)}
                onPress={() => {
                  update({ symptoms: toggle(form.symptoms, code) });
                }}
                testID={`symptom-${code}`}
              />
            </View>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setShowAll((v) => !v);
          }}
          style={styles.linkButton}
        >
          <Text style={styles.link}>
            {showAll ? t("log.fewerSymptoms") : t("log.moreSymptoms")}
          </Text>
        </Pressable>
      </View>

      <View
        style={styles.group}
        role="radiogroup"
        aria-label={t("log.severity")}
      >
        <SectionHeader title={t("log.severity")} />
        <SeverityPicker
          value={form.severity}
          labels={[
            t("log.severityLevel.0"),
            t("log.severityLevel.1"),
            t("log.severityLevel.2"),
            t("log.severityLevel.3"),
          ]}
          onChange={(severity) => {
            update({ severity });
          }}
        />
      </View>

      <View style={styles.group} role="radiogroup" aria-label={t("log.onset")}>
        <SectionHeader title={t("log.onset")} />
        <View style={styles.inset}>
          <View style={styles.chips}>
            <Chip
              role="radio"
              label={t("log.onsetNow")}
              selected={form.onset === "now"}
              onPress={() => {
                update({ onset: "now" });
              }}
              testID="onset-now"
            />
            <Chip
              role="radio"
              label={t("log.onsetEarlier")}
              selected={form.onset === "earlier"}
              onPress={() => {
                update({ onset: "earlier" });
              }}
              testID="onset-earlier"
            />
          </View>
          {form.onset === "earlier" && (
            <>
              <View style={styles.chips}>
                {EARLIER_OPTIONS_MIN.map((min) => (
                  <Chip
                    key={min}
                    role="radio"
                    label={
                      min < 60
                        ? t("log.minutesAgo", { count: min })
                        : t("log.hoursAgo", { count: min / 60 })
                    }
                    selected={form.earlierMinutes === min}
                    onPress={() => {
                      update({ earlierMinutes: min, customStart: "" });
                    }}
                    testID={`earlier-${String(min)}`}
                  />
                ))}
              </View>
              <Text style={styles.hint} nativeID="custom-start-label">
                {t("log.customStart")}
              </Text>
              <TextInput
                accessibilityLabel={t("log.customStart")}
                aria-labelledby="custom-start-label"
                value={form.customStart}
                onChangeText={(text) => {
                  update({ customStart: text, earlierMinutes: null });
                }}
                placeholder="2026-04-14 08:30"
                style={styles.input}
                testID="custom-start"
              />
            </>
          )}
        </View>
        <FieldErrorText error={errors.start} />
      </View>

      <View style={styles.inset}>
        <Text style={styles.label} nativeID="duration-label">
          {t("log.duration")}
        </Text>
        <TextInput
          accessibilityLabel={t("log.duration")}
          aria-labelledby="duration-label"
          value={form.durationMinutes}
          onChangeText={(text) => {
            update({ durationMinutes: text });
          }}
          inputMode="numeric"
          style={styles.input}
          testID="duration"
        />
        <FieldErrorText error={errors.duration} />
      </View>

      <View style={styles.inset}>
        <LocationPicker
          value={form.location}
          onChange={(location) => {
            update({ location });
          }}
        />
      </View>

      <View style={styles.inset} role="group" aria-label={t("log.exposures")}>
        <Text style={styles.label}>{t("log.exposures")}</Text>
        <View style={styles.chips}>
          {EXPOSURE_CHIPS.map((chip) => (
            <Chip
              key={chip.key}
              role="checkbox"
              label={t(`log.exposure.${chip.key}`)}
              selected={form.exposures.includes(chip.key)}
              onPress={() => {
                update({ exposures: toggle(form.exposures, chip.key) });
              }}
              testID={`exposure-${chip.key}`}
            />
          ))}
        </View>
      </View>

      <View style={styles.inset}>
        <Text style={styles.label} nativeID="notes-label">
          {t("log.notes")}
        </Text>
        <Text style={styles.hint}>{t("log.notesHint")}</Text>
        <TextInput
          accessibilityLabel={t("log.notes")}
          aria-labelledby="notes-label"
          value={form.notes}
          onChangeText={(text) => {
            update({ notes: text });
          }}
          multiline
          numberOfLines={3}
          maxLength={2000}
          style={[styles.input, styles.notes]}
          testID="notes"
        />
        <FieldErrorText error={errors.notes} />
      </View>
    </View>
  );

  const action = (
    <>
      {/* Next to the button, so a floating Save never fails out of sight. */}
      {(errors.symptoms !== undefined || errors.severity !== undefined) && (
        <View style={styles.inset}>
          <FieldErrorText error={errors.symptoms} />
          <FieldErrorText error={errors.severity} />
        </View>
      )}
      {saveFailed && (
        <Text
          style={[styles.error, styles.inset]}
          role="alert"
        >{`⚠ ${t("log.saveFailed")}`}</Text>
      )}
      <PrimaryButton
        label={saving ? t("log.saving") : submitLabel}
        icon="check"
        disabled={saving}
        onPress={() => void submit()}
        testID="save-episode"
      />
    </>
  );

  return layout ? (
    layout(fields, action)
  ) : (
    <View style={styles.form}>
      {fields}
      {action}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    form: { gap: 26 },
    group: { gap: 7 },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      marginHorizontal: -5,
      rowGap: 10,
    },
    cell: { paddingHorizontal: 5 },
    inset: {
      gap: 8,
      padding: 16,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    label: { ...textStyle("headline"), color: colors.text },
    hint: { ...textStyle("subhead"), color: colors.textSecondary },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    input: {
      ...textStyle("body"),
      minHeight: MIN_TOUCH_TARGET,
      borderRadius: 12,
      paddingHorizontal: 16,
      color: colors.text,
      backgroundColor: colors.bg,
    },
    notes: { minHeight: 88, paddingTop: 8, textAlignVertical: "top" },
    error: { ...textStyle("headline"), color: colors.danger },
    linkButton: {
      minHeight: MIN_TOUCH_TARGET,
      justifyContent: "center",
      alignSelf: "center",
    },
    link: {
      ...textStyle("subhead", { strong: true }),
      color: colors.primary,
      textDecorationLine: "underline",
    },
  });
