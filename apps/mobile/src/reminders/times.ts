import type { ReminderTime } from "core";
import type { Locale } from "../i18n";

export const REMINDER_TIMES: readonly ReminderTime[] = [
  { hour: 8, minute: 0 },
  { hour: 13, minute: 0 },
  { hour: 18, minute: 0 },
  { hour: 21, minute: 0 },
];
/** Late enough to know how the day was. */
export const DEFAULT_REMINDER_TIME: ReminderTime = { hour: 18, minute: 0 };

export const sameTime = (a: ReminderTime | null, b: ReminderTime | null) =>
  a?.hour === b?.hour && a?.minute === b?.minute;

/** "6 PM", "8 Uhr". Any day does; mid-January has no clock change. */
export const reminderTimeText = (time: ReminderTime, locale: Locale): string =>
  new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    ...(time.minute === 0 ? {} : { minute: "2-digit" }),
  })
    .format(new Date(2026, 0, 15, time.hour, time.minute))
    // German pads the hour, which reads oddly without minutes.
    .replace(/^0/, "");
