import {
  CONSENT_VERSION,
  ConsentRecord,
  err,
  ok,
  type ConsentType,
} from "core";
import { z } from "zod";
import { browserStore, memoryStore, type KeyValueStore } from "../backend/mock";
import type { ConsentStore } from "./types";

export const DEMO_CONSENT_KEY = "allergyai.demo.v1.consents";
const Records = z.array(ConsentRecord);

/** Demo consent records in this browser only. */
export function createMockConsentStore(
  store: KeyValueStore = browserStore(),
  now: () => Date = () => new Date(),
): ConsentStore {
  const read = (): ConsentRecord[] => {
    const raw = store.getItem(DEMO_CONSENT_KEY);
    if (raw === null) return [];
    const parsed = Records.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  };
  const write = (records: ConsentRecord[]) => {
    store.setItem(DEMO_CONSENT_KEY, JSON.stringify(records));
  };
  const attempt = <T>(fn: () => T) => {
    try {
      return Promise.resolve(ok(fn()));
    } catch {
      return Promise.resolve(err("storage_unavailable" as const));
    }
  };
  return {
    list: () => attempt(read),
    grant: (types) =>
      attempt(() => {
        const at = now().toISOString();
        write([
          ...read(),
          ...types.map((consent_type) => ({
            consent_type,
            version: CONSENT_VERSION,
            granted_at: at,
            withdrawn_at: null,
          })),
        ]);
        return null;
      }),
    withdraw: (type) =>
      attempt(() => {
        const at = now().toISOString();
        write(
          read().map((r) =>
            r.consent_type === type && r.withdrawn_at === null
              ? { ...r, withdrawn_at: at }
              : r,
          ),
        );
        return null;
      }),
  };
}

/** Test/demo helper: an in-memory store that already holds the given consents. */
export function createGrantedMockConsentStore(
  types: readonly ConsentType[] = ["health_data", "ai_processing"],
): ConsentStore {
  const store = createMockConsentStore(memoryStore());
  void store.grant(types);
  return store;
}
