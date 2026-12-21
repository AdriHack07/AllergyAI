import { SYMPTOMS } from "core";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { EpisodeInput } from "../../backend";
import { Chip } from "../../components/Chip";
import { LocationPicker } from "../location/LocationPicker";
import { isLocale } from "../../i18n";
import {
  MIN_TOUCH_TARGET,
  type PressState,
  type Theme,
} from "../../theme/tokens";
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
}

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
}: EpisodeFormProps) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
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

  return (
    <View style={styles.form}>
      <View style={styles.group} role="group" aria-label={t("log.symptoms")}>
        <Text style={styles.label}>{t("log.symptoms")}</Text>
        <View style={styles.chips}>
          {symptoms.map((code) => (
            <Chip
              key={code}
              role="checkbox"
              label={label(code)}
              selected={form.symptoms.includes(code)}
              onPress={() => {
                update({ symptoms: toggle(form.symptoms, code) });
              }}
              testID={`symptom-${code}`}
            />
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
        <FieldErrorText error={errors.symptoms} />
      </View>

      <View
        style={styles.group}
        role="radiogroup"
        aria-label={t("log.severity")}
      >
        <Text style={styles.label}>{t("log.severity")}</Text>
        <View style={styles.chips}>
          {[0, 1, 2, 3].map((level) => (
            <Chip
              key={level}
              role="radio"
              label={`${String(level)} · ${t(`log.severityLevel.${String(level)}`)}`}
              selected={form.severity === level}
              onPress={() => {
                update({ severity: level });
              }}
              testID={`severity-${String(level)}`}
            />
          ))}
        </View>
        <FieldErrorText error={errors.severity} />
      </View>

      <View style={styles.group} role="radiogroup" aria-label={t("log.onset")}>
        <Text style={styles.label}>{t("log.onset")}</Text>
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
        <FieldErrorText error={errors.start} />
      </View>

      <View style={styles.group}>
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

      <LocationPicker
        value={form.location}
        onChange={(location) => {
          update({ location });
        }}
      />

      <View style={styles.group} role="group" aria-label={t("log.exposures")}>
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

      <View style={styles.group}>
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

      {saveFailed && (
        <Text
          style={styles.error}
          role="alert"
        >{`⚠ ${t("log.saveFailed")}`}</Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: saving, busy: saving }}
        disabled={saving}
        onPress={() => void submit()}
        style={({ focused }: PressState) => [
          styles.save,
          focused && styles.focused,
        ]}
        testID="save-episode"
      >
        <Text style={styles.saveText}>
          {saving ? t("log.saving") : submitLabel}
        </Text>
      </Pressable>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    form: { gap: 24 },
    group: { gap: 8 },
    label: { ...textStyle("headline"), color: colors.text },
    hint: { ...textStyle("subhead"), color: colors.textSecondary },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    input: {
      ...textStyle("body"),
      minHeight: MIN_TOUCH_TARGET,
      borderWidth: 1,
      borderColor: colors.chevron,
      borderRadius: 8,
      paddingHorizontal: 16,
      color: colors.text,
      backgroundColor: colors.bg,
    },
    notes: { minHeight: 88, paddingTop: 8, textAlignVertical: "top" },
    error: { ...textStyle("headline"), color: colors.danger },
    linkButton: {
      minHeight: MIN_TOUCH_TARGET,
      justifyContent: "center",
      alignSelf: "flex-start",
    },
    link: {
      ...textStyle("subhead", { strong: true }),
      color: colors.primary,
      textDecorationLine: "underline",
    },
    save: {
      minHeight: MIN_TOUCH_TARGET + 8,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 8,
      backgroundColor: colors.primary,
    },
    focused: {
      outlineWidth: 3,
      outlineColor: colors.focus,
      outlineStyle: "solid",
    },
    saveText: { ...textStyle("headline"), color: colors.onPrimary },
  });
