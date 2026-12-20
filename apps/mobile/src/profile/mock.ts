import { err, ok } from "core";
import { browserStore, type KeyValueStore } from "../backend/mock";
import { Profile, type ProfileStore } from "./types";

export const DEMO_PROFILE_KEY = "allergyai.demo.v1.profile";

/** Demo preferences in this browser only. */
export function createMockProfileStore(
  store: KeyValueStore = browserStore(),
): ProfileStore {
  return {
    load() {
      try {
        const raw = store.getItem(DEMO_PROFILE_KEY);
        if (raw === null) return Promise.resolve(ok(null));
        const parsed = Profile.safeParse(JSON.parse(raw));
        return Promise.resolve(ok(parsed.success ? parsed.data : null));
      } catch {
        return Promise.resolve(err("storage_unavailable" as const));
      }
    },
    save(profile) {
      const parsed = Profile.safeParse(profile);
      if (!parsed.success)
        return Promise.resolve(err("invalid_input" as const));
      try {
        store.setItem(DEMO_PROFILE_KEY, JSON.stringify(parsed.data));
        return Promise.resolve(ok(parsed.data));
      } catch {
        return Promise.resolve(err("storage_unavailable" as const));
      }
    },
  };
}
