import type { Notifier } from "../reminders";

/** The phone's notifications in memory: `planned` holds id and time. */
export function fakeNotifier({ allow = true } = {}) {
  const planned = new Map<string, Date>();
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
    clearShown: () => Promise.resolve(),
  };
  return { notifier, planned, asked: () => asks };
}
