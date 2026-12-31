import type { ReminderTime } from "core";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../src/components/Button";
import { Flower } from "../src/components/Flower";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { Screen } from "../src/components/Screen";
import { Segments } from "../src/components/Segments";
import { Text } from "../src/components/Text";
import { ConsentGate } from "../src/consent/ConsentGate";
import {
  LocationPicker,
  type ChosenLocation,
} from "../src/features/location/LocationPicker";
import { isLocale } from "../src/i18n";
import { usePreferences } from "../src/profile";
import { useReminders } from "../src/reminders";
import {
  DEFAULT_REMINDER_TIME,
  REMINDER_TIMES,
  reminderTimeText,
} from "../src/reminders/times";
import type { Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";

/**
 * Two optional questions after consent (FLOW-V2.md §8). Home comes first: a "Fine" tap has no
 * place of its own, so without it fine days have no pollen or weather to compare with.
 */
export default function SetupScreen() {
  return (
    <ConsentGate>
      <Setup />
    </ConsentGate>
  );
}

type Step = "home" | "reminder";

function Setup() {
  const router = useRouter();
  const { profile } = usePreferences();
  const { available, time } = useReminders();
  // Fixed at the start: answering a question must not change which ones are asked.
  const [steps] = useState<Step[]>(() => [
    ...(profile.home === null ? (["home"] as const) : []),
    ...(available && time === null ? (["reminder"] as const) : []),
  ]);
  const [index, setIndex] = useState(0);
  const step = steps[index];
  if (step === undefined) return <Redirect href="/log" />;
  const next = () => {
    if (index + 1 < steps.length) setIndex(index + 1);
    else router.replace("/log");
  };
  return step === "home" ? (
    <HomeStep onDone={next} />
  ) : (
    <ReminderStep onDone={next} />
  );
}

function HomeStep({ onDone }: { onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const { update } = usePreferences();
  const [failed, setFailed] = useState(false);
  const choose = async (place: ChosenLocation | null) => {
    if (!place) return;
    const saved = await update({
      home: {
        lat: place.coords.lat,
        lon: place.coords.lon,
        placeName: place.placeName,
      },
    });
    if (saved) onDone();
    else setFailed(true);
  };
  return (
    <Screen
      title={t("setup.home.title")}
      subtitle={t("setup.home.subtitle")}
      fill
    >
      <LocationPicker
        label={null}
        value={null}
        onChange={(place) => void choose(place)}
        main
      />
      <Text variant="footnote" style={styles.note}>
        {t("log.location.privacy")}
      </Text>
      {failed && (
        <Text variant="subhead" style={styles.error} role="alert">
          {`⚠ ${t("settings.saveFailed")}`}
        </Text>
      )}
      <Flower level={0} />
      <Button
        label={t("setup.skip")}
        variant="plain"
        onPress={onDone}
        testID="setup-skip"
      />
    </Screen>
  );
}

const timeKey = (time: ReminderTime) => time.hour * 60 + time.minute;

function ReminderStep({ onDone }: { onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const { set, demo } = useReminders();
  const [time, setTime] = useState(DEFAULT_REMINDER_TIME);
  const [failed, setFailed] = useState(false);
  const remind = async () => {
    // "No" to the system's question is an answer too; Profile can change it later.
    if ((await set(time)) === "failed") setFailed(true);
    else onDone();
  };
  return (
    <Screen
      title={t("setup.reminder.title")}
      subtitle={t("setup.reminder.subtitle")}
      fill
    >
      <Segments
        label={t("reminder.title")}
        options={REMINDER_TIMES.map((option) => ({
          value: timeKey(option),
          label: reminderTimeText(option, locale),
        }))}
        value={timeKey(time)}
        onChange={(key) => {
          setTime(REMINDER_TIMES.find((o) => timeKey(o) === key) ?? time);
        }}
        testID="setup-time"
      />
      {demo && (
        <Text variant="footnote" style={styles.note}>
          {t("reminder.demo")}
        </Text>
      )}
      {failed && (
        <Text variant="subhead" style={styles.error} role="alert">
          {`⚠ ${t("settings.saveFailed")}`}
        </Text>
      )}
      <Flower level={0} />
      <View style={styles.buttons}>
        <PrimaryButton
          label={t("setup.reminder.set", {
            time: reminderTimeText(time, locale),
          })}
          onPress={() => void remind()}
          testID="setup-remind"
        />
        <Button
          label={t("setup.skip")}
          variant="plain"
          onPress={onDone}
          testID="setup-skip"
        />
      </View>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    note: { color: colors.textSecondary, paddingHorizontal: 4 },
    error: { color: colors.danger, paddingHorizontal: 4 },
    buttons: { gap: 10 },
  });
