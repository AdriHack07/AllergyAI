import { createClient } from "@supabase/supabase-js";
import { roundLocation } from "core";
import { describe, expect, it } from "vitest";
import { createSupabaseProfileStore } from "../../apps/mobile/src/profile/supabase";
import { localSupabase, signInFreshUser } from "./local";

// AAI-014: the app's profile store against local Supabase with real RLS.
describe("Supabase profile store (local)", () => {
  it(
    "creates and updates the signed-in user's profile only",
    { timeout: 90_000 },
    async () => {
      const { apiUrl, anonKey, mailpitUrl } = localSupabase();
      const client = () =>
        createClient(apiUrl, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

      const a = client();
      await signInFreshUser(a, mailpitUrl);
      const storeA = createSupabaseProfileStore(a);
      expect(await storeA.load()).toEqual({ ok: true, value: null });

      const profile = {
        locale: "de" as const,
        units: "metric" as const,
        timezone: "Europe/Vienna",
        home: {
          ...roundLocation({ lat: 48.21, lon: 16.37 }),
          placeName: "Wien",
        },
      };
      expect((await storeA.save(profile)).ok).toBe(true);
      expect((await storeA.save({ ...profile, units: "imperial" })).ok).toBe(
        true,
      );
      expect(await storeA.load()).toEqual({
        ok: true,
        value: { ...profile, units: "imperial" },
      });

      const b = client();
      await signInFreshUser(b, mailpitUrl);
      expect(await createSupabaseProfileStore(b).load()).toEqual({
        ok: true,
        value: null,
      });
    },
  );
});
