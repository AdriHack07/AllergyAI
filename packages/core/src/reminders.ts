/**
 * The daily reminder (AAI-150, DECISIONS D60). Each day is planned on its own, so a day that
 * already has an entry stays quiet, and the reminders end by themselves when the app isn't
 * opened any more: only the next REMINDER_DAYS days are ever planned.
 */
export const REMINDER_DAYS = 14;

/** Clock time on the phone, wherever the person is. */
export interface ReminderTime {
  hour: number;
  minute: number;
}

/** Instants of the coming reminders, in the time zone of the device this runs on. */
export function planReminders(
  now: Date,
  time: ReminderTime,
  loggedToday: boolean,
  days: number = REMINDER_DAYS,
): Date[] {
  const plan: Date[] = [];
  for (let day = loggedToday ? 1 : 0; day < days; day++) {
    // Built from the calendar date, so the clock time survives daylight-saving changes.
    const at = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + day,
      time.hour,
      time.minute,
    );
    if (at.getTime() > now.getTime()) plan.push(at);
  }
  return plan;
}
