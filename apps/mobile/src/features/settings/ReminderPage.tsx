import type { ReminderTime } from "core";
import { Redirect } from "expo-router";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button";
import { ListGroup, ListRow } from "../../components/ListGroup";
import { Text } from "../../components/Text";
import { isLocale } from "../../i18n";
import { useReminders, type SetReminderResult } from "../../reminders";
import {
  REMINDER_TIMES,
  reminderTimeText,
  sameTime,
} from "../../reminders/times";
import type { Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";

/** The daily reminder: off, or one of a few times. */
export function ReminderPage() {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const { available, demo, time, blocked, set } = useReminders();
  const [result, setResult] = useState<SetReminderResult>("ok");
  if (!available) return <Redirect href="/settings" />;
  const choose = async (next: ReminderTime | null) => {
    setResult(await set(next));
  };
  return (
    <View style={styles.group}>
      <View role="radiogroup" aria-label={t("reminder.title")}>
        <ListGroup>
          {[null, ...REMINDER_TIMES].map((option) => (
            <ListRow
              key={option?.hour ?? "off"}
              label={
                option ? reminderTimeText(option, locale) : t("reminder.off")
              }
              selected={sameTime(option, time)}
              radio
              onPress={() => void choose(option)}
              testID={`reminder-${String(option?.hour ?? "off")}`}
            />
          ))}
        </ListGroup>
      </View>
      {blocked || result === "denied" ? (
        <>
          <Text variant="subhead" style={styles.text} role="alert">
            {`⚠ ${t("reminder.blocked")}`}
          </Text>
          <Button
            label={t("reminder.openSettings")}
            variant="secondary"
            onPress={() => void Linking.openSettings()}
            testID="reminder-open-settings"
          />
        </>
      ) : result === "failed" ? (
        <Text variant="subhead" style={styles.text} role="alert">
          {`⚠ ${t("settings.saveFailed")}`}
        </Text>
      ) : (
        <Text variant="subhead" style={styles.hint}>
          {t(demo ? "reminder.demo" : "reminder.hint")}
        </Text>
      )}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    group: { gap: 12 },
    text: { color: colors.text, paddingHorizontal: 4 },
    hint: { color: colors.textSecondary, paddingHorizontal: 4 },
  });
