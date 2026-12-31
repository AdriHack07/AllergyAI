import type { SupabaseClient } from "@supabase/supabase-js";
import { CONSENT_VERSION, ConsentRecord, err, ok } from "core";
import { z } from "zod";
import { allRows } from "../backend/pages";
import type { ConsentStore } from "./types";

const Rows = z.array(ConsentRecord);
const iso = (v: unknown) =>
  typeof v === "string" ? new Date(v).toISOString() : v;
/** Postgres returns "+00:00" offsets; the schema wants ISO "Z" strings. */
const normalise = (r: Record<string, unknown>) => ({
  ...r,
  granted_at: iso(r.granted_at),
  withdrawn_at: r.withdrawn_at === null ? null : iso(r.withdrawn_at),
});

/** public.consents (owner-only RLS; only withdrawn_at can change). No React Native imports. */
export function createSupabaseConsentStore(
  client: SupabaseClient | null,
): ConsentStore {
  if (!client) {
    const notConfigured = () => Promise.resolve(err("not_configured" as const));
    return {
      list: notConfigured,
      grant: notConfigured,
      withdraw: notConfigured,
    };
  }
  return {
    async list() {
      const { data, error } = await allRows((from, to) =>
        client
          .from("consents")
          .select("consent_type, version, granted_at, withdrawn_at", {
            count: "exact",
          })
          .order("granted_at")
          .order("id")
          .range(from, to)
          .overrideTypes<Record<string, unknown>[], { merge: false }>(),
      );
      if (error) return err("storage_unavailable");
      const parsed = Rows.safeParse(data.map(normalise));
      return parsed.success ? ok(parsed.data) : err("storage_unavailable");
    },
    async grant(types) {
      const { error } = await client.from("consents").insert(
        types.map((consent_type) => ({
          consent_type,
          version: CONSENT_VERSION,
        })),
      );
      return error ? err("storage_unavailable") : ok(null);
    },
    async withdraw(type) {
      const { error } = await client
        .from("consents")
        .update({ withdrawn_at: new Date().toISOString() })
        .eq("consent_type", type)
        .is("withdrawn_at", null);
      return error ? err("storage_unavailable") : ok(null);
    },
  };
}
