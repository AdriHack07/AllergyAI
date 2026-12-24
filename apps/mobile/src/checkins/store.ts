import { CheckIn, err, ok, type Result } from "core";
import type { WeatherProvider } from "providers";
import { z } from "zod";
import { browserStore, type KeyValueStore } from "../backend/mock";
import { contextProvider } from "../backend/provider";

export const DEMO_CHECKINS_KEY = "allergyai.demo.v1.checkins";

export type CheckInInput = Omit<CheckIn, "id" | "context">;
export type CheckInError =
  "storage_unavailable" | "storage_corrupt" | "invalid_input";

/** Symptom-free check-ins (AAI-044). Demo build: this browser; Supabase table later. */
export interface CheckInStore {
  list(): Promise<Result<CheckIn[], CheckInError>>;
  /** `context`: keep this (sample) context instead of fetching one. */
  create(
    input: CheckInInput,
    context?: CheckIn["context"],
  ): Promise<Result<CheckIn, CheckInError>>;
  /** Adds what was around (AAI-142); the rest of a check-in never changes. */
  setAround(
    id: string,
    around: Pick<CheckIn, "exposures" | "exposures_noted">,
  ): Promise<Result<CheckIn, CheckInError>>;
  /** Deleting an id that is already gone succeeds (idempotent). */
  remove(id: string): Promise<Result<null, CheckInError>>;
}

const List = z.array(CheckIn);

let counter = 0;
const newId = (): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  counter += 1;
  return `checkin-${String(Date.now())}-${String(counter)}`;
};

export function createMockCheckInStore(
  store: KeyValueStore = browserStore(),
  /** Adds weather/pollen/air-quality context when the check-in has a location. */
  provider: WeatherProvider | null = null,
): CheckInStore {
  const read = (): Result<CheckIn[], CheckInError> => {
    let raw: string | null;
    try {
      raw = store.getItem(DEMO_CHECKINS_KEY);
    } catch {
      return err("storage_unavailable");
    }
    if (raw === null) return ok([]);
    try {
      const parsed = List.safeParse(JSON.parse(raw));
      return parsed.success ? ok(parsed.data) : err("storage_corrupt");
    } catch {
      return err("storage_corrupt");
    }
  };
  return {
    list() {
      const r = read();
      return Promise.resolve(
        r.ok
          ? ok(
              [...r.value].sort((a, b) =>
                b.checked_at.localeCompare(a.checked_at),
              ),
            )
          : r,
      );
    },
    async create(input, given) {
      let context: CheckIn["context"] = given ?? null;
      if (!given && input.location && provider) {
        const c = await provider.getContext({
          lat: input.location.lat,
          lon: input.location.lon,
          at: input.checked_at,
          variables: ["weather", "pollen", "air_quality"],
        });
        context = c.ok ? c.value : null;
      }
      const parsed = CheckIn.safeParse({ ...input, id: newId(), context });
      if (!parsed.success) return err("invalid_input");
      const r = read();
      if (!r.ok) return r;
      try {
        store.setItem(
          DEMO_CHECKINS_KEY,
          JSON.stringify([...r.value, parsed.data]),
        );
      } catch {
        return err("storage_unavailable");
      }
      return ok(parsed.data);
    },
    setAround(id, { exposures, exposures_noted }) {
      const r = read();
      if (!r.ok) return Promise.resolve(r);
      const old = r.value.find((c) => c.id === id);
      const parsed = CheckIn.safeParse({ ...old, exposures, exposures_noted });
      if (!parsed.success)
        return Promise.resolve(err("invalid_input" as const));
      try {
        store.setItem(
          DEMO_CHECKINS_KEY,
          JSON.stringify(r.value.map((c) => (c.id === id ? parsed.data : c))),
        );
      } catch {
        return Promise.resolve(err("storage_unavailable" as const));
      }
      return Promise.resolve(ok(parsed.data));
    },
    remove(id) {
      const r = read();
      if (!r.ok) return Promise.resolve(r);
      try {
        store.setItem(
          DEMO_CHECKINS_KEY,
          JSON.stringify(r.value.filter((c) => c.id !== id)),
        );
      } catch {
        return Promise.resolve(err("storage_unavailable" as const));
      }
      return Promise.resolve(ok(null));
    },
  };
}

let current: CheckInStore | null = null;

/** The store the app uses (demo build). */
export function checkInStore(): CheckInStore {
  current ??= createMockCheckInStore(browserStore(), contextProvider());
  return current;
}

/** Tests only. */
export function setCheckInStore(store: CheckInStore | null): void {
  current = store;
}
