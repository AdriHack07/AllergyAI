import { createClient } from "@supabase/supabase-js";
import { activeConsents } from "core";
import { describe, expect, it } from "vitest";
import { createSupabaseConsentStore } from "../../apps/mobile/src/consent/supabase";
import { localSupabase, signInFreshUser } from "./local";

// AAI-013: the app's consent store against local Supabase with real RLS.
describe("Supabase consent store (local)", () => {
  it(
    "grants and withdraws the signed-in user's consents only",
    { timeout: 90_000 },
    async () => {
      const { apiUrl, anonKey, mailpitUrl } = localSupabase();
      const client = () =>
        createClient(apiUrl, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

      const a = client();
      await signInFreshUser(a, mailpitUrl);
      const storeA = createSupabaseConsentStore(a);
      expect(await storeA.list()).toEqual({ ok: true, value: [] });

      expect((await storeA.grant(["health_data", "ai_processing"])).ok).toBe(
        true,
      );
      expect((await storeA.withdraw("ai_processing")).ok).toBe(true);
      const listed = await storeA.list();
      if (!listed.ok) throw new Error("list failed");
      expect([...activeConsents(listed.value)]).toEqual(["health_data"]);
      expect(listed.value).toHaveLength(2);

      const b = client();
      await signInFreshUser(b, mailpitUrl);
      expect(await createSupabaseConsentStore(b).list()).toEqual({
        ok: true,
        value: [],
      });
    },
  );
});
