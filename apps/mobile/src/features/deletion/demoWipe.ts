import { reloadAppAsync } from "expo";
import { Platform } from "react-native";

/** Every key the app writes starts with this (episodes, outbox, profile, report). */
export const APP_STORAGE_PREFIX = "allergyai.";
/** Set for one page load after a wipe, so the next screen can confirm it. */
export const WIPED_FLAG = "allergyai.wiped";

/** The parts of the Web Storage API a wipe needs. */
export interface ListableStore {
  readonly length: number;
  key(index: number): string | null;
  removeItem(key: string): void;
}

/**
 * AAI-033 on the demo build: removes every app key from this browser's or phone's storage and
 * returns how many were removed. Keys of other sites or apps are left alone.
 */
export function wipeAppStorage(store: ListableStore): number {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key?.startsWith(APP_STORAGE_PREFIX)) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
  return keys.length;
}

type FlagStore = ListableStore & {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
};
type Globals = {
  localStorage?: FlagStore;
  /** Web only: iOS and Android keep the flag in localStorage. */
  sessionStorage?: FlagStore;
  location?: { reload(): void };
};

/**
 * Wipes local and session storage, marks the wipe and restarts the app, which also drops
 * everything held in memory (profile, last report). False if it couldn't.
 */
export function deleteEverythingOnDevice(
  g: Globals = globalThis,
  restart: (() => void) | undefined = restartApp(g),
): boolean {
  try {
    if (!g.localStorage || !restart) return false;
    wipeAppStorage(g.localStorage);
    if (g.sessionStorage) wipeAppStorage(g.sessionStorage);
    (g.sessionStorage ?? g.localStorage).setItem(WIPED_FLAG, "1");
    restart();
    return true;
  } catch {
    return false;
  }
}

function restartApp(g: Globals): (() => void) | undefined {
  if (Platform.OS !== "web")
    return () => void reloadAppAsync("Everything deleted");
  const { location } = g;
  return (
    location &&
    (() => {
      location.reload();
    })
  );
}

/** True once after a wipe (the flag is removed when read). */
export function consumeWipedFlag(g: Globals = globalThis): boolean {
  try {
    const s = g.sessionStorage ?? g.localStorage;
    if (!s || s.getItem(WIPED_FLAG) === null) return false;
    s.removeItem(WIPED_FLAG);
    return true;
  } catch {
    return false;
  }
}
