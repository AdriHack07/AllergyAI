import type { Notifier, ReminderText } from "./types";
import { localDayKey } from "../features/episodes/format";

const PREFIX = "reminder-";

/** One reminder a day, so planning the same day again replaces it. */
export const reminderId = (at: Date): string => `${PREFIX}${localDayKey(at)}`;

/** Makes the phone hold exactly the planned reminders. */
export async function syncReminders(
  notifier: Notifier,
  plan: readonly Date[],
  text: ReminderText,
): Promise<void> {
  const wanted = new Set(plan.map(reminderId));
  for (const id of await notifier.scheduled())
    if (id.startsWith(PREFIX) && !wanted.has(id)) await notifier.cancel(id);
  for (const at of plan) await notifier.schedule(reminderId(at), at, text);
}
