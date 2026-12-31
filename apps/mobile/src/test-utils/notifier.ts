import type { Notifier } from "../reminders";

/** The phone's notifications in memory: `planned` holds id and time. */
export function fakeNotifier({ allow = true } = {}) {
  const planned = new Map<string, Date>();
  const listeners = new Set<() => void>();
  let asks = 0;
  const notifier: Notifier = {
    ask: () => {
      asks += 1;
      return Promise.resolve(allow);
    },
    allowed: () => Promise.resolve(allow),
    scheduled: () => Promise.resolve([...planned.keys()]),
    schedule: (id, at) => {
      planned.set(id, at);
      return Promise.resolve();
    },
    cancel: (id) => {
      planned.delete(id);
      return Promise.resolve();
    },
    onOpened: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    clearShown: () => Promise.resolve(),
  };
  /** The person taps a reminder. */
  const tap = () => {
    for (const listener of listeners) listener();
  };
  return { notifier, planned, asked: () => asks, tap };
}
