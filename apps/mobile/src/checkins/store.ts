import { CheckIn, err, ok, type Result } from "core";
import { createProxyProvider, type WeatherProvider } from "providers";
import { z } from "zod";
import {
  ContextLookup,
  isWaiting,
  sameSpot,
  type Spot,
} from "../backend/contextLookup";
import { browserStore, type KeyValueStore } from "../backend/mock";
import { contextProvider, weatherUrl } from "../backend/provider";
import { buildMode } from "../backend/types";
import { getSupabaseClient } from "../supabase/client";
import { createSyncedCheckInStore } from "./supabase";

export const DEMO_CHECKINS_KEY = "allergyai.demo.v1.checkins";

export type CheckInInput = Omit<CheckIn, "id" | "context">;
export type CheckInError =
  "storage_unavailable" | "storage_corrupt" | "invalid_input";

/**
 * Symptom-free check-ins (AAI-044). Demo and on-phone builds: this device. With accounts:
 * the `check_ins` table, saved on the device first (./supabase.ts).
 */
export interface CheckInStore {
  list(): Promise<Result<CheckIn[], CheckInError>>;
  /** `context`: keep this (sample) context instead of fetching one. */
  create(
    input: CheckInInput,
    context?: CheckIn["context"],
  ): Promise<Result<CheckIn, CheckInError>>;
  /** Adds what was around (AAI-152), the only thing a person can change. */
  setAround(
    id: string,
    around: Pick<CheckIn, "exposures" | "exposures_noted">,
  ): Promise<Result<CheckIn, CheckInError>>;
  /** Deleting an id that is already gone succeeds (idempotent). */
  remove(id: string): Promise<Result<null, CheckInError>>;
  /** Looks up weather for check-ins that have a place but no weather yet. */
  retryContext?(): Promise<void>;
  /** Runs `listener` when a lookup completed a check-in. Returns the way to stop. */
  onContextChange?(listener: () => void): () => void;
  /** Resolves once no lookup is running (tests). */
  contextSettled?(): Promise<void>;
  /** Accounts only: sends what is waiting on this device; says how much still is. */
  flush?(): Promise<{ remaining: number }>;
}

const spotOf = (c: CheckIn): Spot => ({
  at: c.checked_at,
  location: c.location,
});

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
  const lookup =
    provider &&
    new ContextLookup(provider, (id, spot, context) => {
      const r = read();
      const found = r.ok ? r.value.find((c) => c.id === id) : undefined;
      if (!r.ok || !found || !sameSpot(spotOf(found), spot)) return false;
      try {
        store.setItem(
          DEMO_CHECKINS_KEY,
          JSON.stringify(
            r.value.map((c) => (c.id === id ? { ...c, context } : c)),
          ),
        );
        return true;
      } catch {
        return false;
      }
    });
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
    create(input, given) {
      const parsed = CheckIn.safeParse({
        ...input,
        id: newId(),
        context: given ?? null,
      });
      if (!parsed.success) return Promise.resolve(err("invalid_input"));
      const r = read();
      if (!r.ok) return Promise.resolve(r);
      try {
        store.setItem(
          DEMO_CHECKINS_KEY,
          JSON.stringify([...r.value, parsed.data]),
        );
      } catch {
        return Promise.resolve(err("storage_unavailable" as const));
      }
      if (isWaiting(parsed.data))
        void lookup?.start(parsed.data.id, spotOf(parsed.data));
      return Promise.resolve(ok(parsed.data));
    },
    async retryContext() {
      const r = read();
      if (!lookup || !r.ok) return;
      await lookup.catchUp(
        r.value.filter(isWaiting).map((c) => ({ id: c.id, spot: spotOf(c) })),
      );
    },
    contextSettled: () => lookup?.settled() ?? Promise.resolve(),
    onContextChange: (listener) => lookup?.onChange(listener) ?? (() => {}),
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

/** With accounts the app asks our weather function for a check-in's air itself. */
function accountProvider(): WeatherProvider | null {
  const url = weatherUrl();
  return (
    contextProvider() ??
    (url ? createProxyProvider({ url, timeoutMs: 4000 }) : null)
  );
}

function createAppStore(): CheckInStore {
  const client = buildMode() === "supabase" ? getSupabaseClient() : null;
  if (!client) return createMockCheckInStore(browserStore(), contextProvider());
  const device = browserStore();
  return createSyncedCheckInStore({
    client,
    device,
    local: createMockCheckInStore(device),
    localKey: DEMO_CHECKINS_KEY,
    provider: accountProvider(),
  });
}

/** The store the app uses. */
export function checkInStore(): CheckInStore {
  current ??= createAppStore();
  return current;
}

/** Tests only. */
export function setCheckInStore(store: CheckInStore | null): void {
  current = store;
}
