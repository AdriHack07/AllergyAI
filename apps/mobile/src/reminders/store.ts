import type { ReminderTime } from "core";
import { z } from "zod";
import { browserStore, type KeyValueStore } from "../backend/mock";

/** Starts with the app's prefix, so "Delete everything" removes it too. */
export const REMINDER_SLOT = "allergyai.reminder.v1";

const Saved = z.object({
  time: z
    .object({
      hour: z.int().min(0).max(23),
      minute: z.int().min(0).max(59),
    })
    .nullable(),
});

/** The chosen time, or null while there is no reminder. Belongs to this phone only. */
export function loadReminder(
  store: KeyValueStore = browserStore(),
): ReminderTime | null {
  try {
    const parsed = Saved.safeParse(
      JSON.parse(store.getItem(REMINDER_SLOT) ?? "null"),
    );
    return parsed.success ? parsed.data.time : null;
  } catch {
    return null;
  }
}

export function saveReminder(
  time: ReminderTime | null,
  store: KeyValueStore = browserStore(),
): boolean {
  try {
    store.setItem(REMINDER_SLOT, JSON.stringify({ time }));
    return true;
  } catch {
    return false;
  }
}
