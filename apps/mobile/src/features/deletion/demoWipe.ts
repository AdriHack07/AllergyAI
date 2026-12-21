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
 * AAI-033 on the demo build: removes every app key from this browser's storage and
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

type WebGlobals = {
  localStorage?: ListableStore;
  sessionStorage?: ListableStore & {
    getItem(k: string): string | null;
    setItem(k: string, v: string): void;
  };
  location?: { reload(): void };
};

/** Wipes local and session storage, marks the wipe and reloads. False if it couldn't. */
export function deleteEverythingInBrowser(g: WebGlobals = globalThis): boolean {
  try {
    if (!g.localStorage || !g.location) return false;
    wipeAppStorage(g.localStorage);
    if (g.sessionStorage) {
      wipeAppStorage(g.sessionStorage);
      g.sessionStorage.setItem(WIPED_FLAG, "1");
    }
    // A fresh page load also drops everything held in memory (profile, last report).
    g.location.reload();
    return true;
  } catch {
    return false;
  }
}

/** True once after a wipe (the flag is removed when read). */
export function consumeWipedFlag(g: WebGlobals = globalThis): boolean {
  try {
    const s = g.sessionStorage as
      (ListableStore & { getItem(k: string): string | null }) | undefined;
    if (!s || s.getItem(WIPED_FLAG) === null) return false;
    s.removeItem(WIPED_FLAG);
    return true;
  } catch {
    return false;
  }
}
