import { planReminders, type ReminderTime } from "core";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth";
import { isOnDevice, useBackend, type Backend } from "../backend";
import { checkInStore } from "../checkins/store";
import { useConsent } from "../consent";
import { localDayKey } from "../features/episodes/format";
import { createNotifier } from "./notifier";
import { loadReminder, saveReminder } from "./store";
import { syncReminders } from "./sync";
import type { Notifier } from "./types";

export type { Notifier } from "./types";

export type SetReminderResult = "ok" | "denied" | "failed";

interface RemindersValue {
  /** False where the phone can't be asked to remind (the web app). */
  available: boolean;
  /** The web demo shows the setting, but nothing will ring. */
  demo: boolean;
  time: ReminderTime | null;
  /** A time is chosen, but notifications are switched off in the phone's settings. */
  blocked: boolean;
  set: (time: ReminderTime | null) => Promise<SetReminderResult>;
  /** Runs `listener` when a reminder is tapped. Returns the way to stop. */
  onOpened: (listener: () => void) => () => void;
}

const OFF: RemindersValue = {
  available: false,
  demo: false,
  time: null,
  blocked: false,
  set: () => Promise.resolve("failed"),
  onOpened: () => () => undefined,
};

const RemindersContext = createContext<RemindersValue>(OFF);

export const useReminders = (): RemindersValue => useContext(RemindersContext);

async function hasEntryToday(backend: Backend, now: Date): Promise<boolean> {
  const [episodes, checkIns] = await Promise.all([
    backend.listEpisodes(),
    isOnDevice(backend.mode) ? checkInStore().list() : null,
  ]);
  const today = localDayKey(now);
  const isToday = (iso: string) => localDayKey(new Date(iso)) === today;
  // An unreadable list counts as nothing logged: one reminder too many beats none.
  return (
    (episodes.ok &&
      episodes.value.some(
        (e) => isToday(e.started_at) || isToday(e.created_at),
      )) ||
    (checkIns?.ok === true && checkIns.value.some((c) => isToday(c.checked_at)))
  );
}

/**
 * Keeps the phone's planned reminders right: at every start, whenever the app comes to the
 * front or leaves it (so an entry just made keeps today quiet), and when the time, the
 * language or the consent changes. Without health consent nothing is planned.
 */
export function RemindersProvider({
  notifier: given,
  children,
}: {
  notifier?: Notifier | null;
  children: ReactNode;
}) {
  const notifier = useMemo(
    () => (given === undefined ? createNotifier() : given),
    [given],
  );
  const { t } = useTranslation();
  const backend = useBackend();
  const { state: auth } = useAuth();
  const { state: consent } = useConsent();
  const [time, setTime] = useState(() => loadReminder());
  const [blocked, setBlocked] = useState(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const known =
    auth.status === "signedIn"
      ? consent.status === "ready"
      : auth.status === "signedOut";
  const consented =
    auth.status === "signedIn" &&
    consent.status === "ready" &&
    consent.active.has("health_data");

  useEffect(() => {
    if (!notifier || !known) return undefined;
    const run = (inFront: boolean) => {
      // One at a time: two runs at once could cancel each other's reminders.
      queue.current = queue.current
        .then(async () => {
          const wanted = consented ? time : null;
          const allowed = wanted !== null && (await notifier.allowed());
          setBlocked(wanted !== null && !allowed);
          const now = new Date();
          await syncReminders(
            notifier,
            wanted && allowed
              ? planReminders(now, wanted, await hasEntryToday(backend, now))
              : [],
            { title: t("log.title"), body: t("reminder.body") },
          );
          if (inFront) await notifier.clearShown();
        })
        // An extra: a failure must never reach the app. The next run tries again.
        .catch(() => undefined);
    };
    run(AppState.currentState !== "background");
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" || state === "background") run(state === "active");
    });
    return () => {
      subscription.remove();
    };
  }, [notifier, known, consented, time, backend, t]);

  const set = useCallback(
    async (next: ReminderTime | null): Promise<SetReminderResult> => {
      if (next && notifier) {
        const allowed = await notifier.ask().catch(() => false);
        if (!allowed) return "denied";
      }
      if (!saveReminder(next)) return "failed";
      setTime(next);
      return "ok";
    },
    [notifier],
  );

  const onOpened = useCallback(
    (listener: () => void) =>
      notifier?.onOpened(listener) ?? OFF.onOpened(listener),
    [notifier],
  );

  const demo = !notifier && backend.mode === "mock";
  const value = useMemo(
    () => ({
      available: notifier !== null || demo,
      demo,
      time,
      blocked,
      set,
      onOpened,
    }),
    [notifier, demo, time, blocked, set, onOpened],
  );
  return (
    <RemindersContext.Provider value={value}>
      {children}
    </RemindersContext.Provider>
  );
}
