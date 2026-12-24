import { createClient } from "@supabase/supabase-js";
import { roundLocation } from "core";
import { describe, expect, it } from "vitest";
import { createSupabaseBackend } from "../../apps/mobile/src/backend/supabase";
import type { EpisodeInput } from "../../apps/mobile/src/backend/types";
import { createSupabaseConsentStore } from "../../apps/mobile/src/consent/supabase";
import { localSupabase, signInFreshUser } from "./local";

// AAI-017 (Supabase part): the app's Supabase backend against local Supabase with real RLS.
const input: EpisodeInput = {
  started_at: "2026-04-14T07:30:00.000Z",
  timezone: "Europe/Vienna",
  severity: 2,
  duration_minutes: 45,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing", "itchy_eyes"],
  exposures: [{ category: "outdoors", item: "park", free_text: "windy" }],
  notes: "",
  location: {
    ...roundLocation({ lat: 48.21, lon: 16.37 }),
    source: "gps_rounded",
  },
  context: null,
  red_flag_rules: [],
};

const client = () => {
  const { apiUrl, anonKey } = localSupabase();
  return createClient(apiUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
};

describe("Supabase episodes backend (local)", () => {
  it(
    "creates, reads, updates and deletes the owner's episodes; others see nothing",
    { timeout: 90_000 },
    async () => {
      const { mailpitUrl } = localSupabase();
      const a = client();
      await signInFreshUser(a, mailpitUrl);
      const backendA = createSupabaseBackend(a);

      // AAI-013: no episode before health-data consent.
      expect((await backendA.createEpisode(input)).ok).toBe(false);
      expect(
        (await createSupabaseConsentStore(a).grant(["health_data"])).ok,
      ).toBe(true);

      const created = await backendA.createEpisode(input);
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      const id = created.value.id;
      expect(created.value.symptoms).toEqual(["itchy_eyes", "sneezing"]);
      expect(created.value.exposures).toEqual(input.exposures);
      expect(created.value.location).toEqual(input.location);
      expect(created.value.red_flag).toBe(false);

      const updated = await backendA.updateEpisode(id, {
        ...input,
        severity: 3,
        symptoms: ["throat_swelling"],
        exposures: [],
        red_flag_rules: ["throat_tongue_swelling"],
      });
      expect(updated.ok).toBe(true);
      if (!updated.ok) return;
      expect(updated.value.symptoms).toEqual(["throat_swelling"]);
      expect(updated.value.exposures).toEqual([]);
      expect(updated.value.red_flag).toBe(true);
      expect(updated.value.red_flag_rules.length).toBeGreaterThan(0);

      const list = await backendA.listEpisodes();
      expect(list.ok && list.value.map((e) => e.id)).toEqual([id]);

      const bad = await backendA.createEpisode({ ...input, severity: 4 });
      expect(bad).toEqual({ ok: false, error: "invalid_input" });

      // Another user: no rows, no updates, no deletes.
      const b = client();
      await signInFreshUser(b, mailpitUrl);
      const backendB = createSupabaseBackend(b);
      expect(await backendB.listEpisodes()).toEqual({ ok: true, value: [] });
      expect(await backendB.getEpisode(id)).toEqual({
        ok: false,
        error: "not_found",
      });
      expect(await backendB.updateEpisode(id, input)).toEqual({
        ok: false,
        error: "not_found",
      });
      expect(await backendB.deleteEpisode(id)).toEqual({
        ok: false,
        error: "not_found",
      });

      expect(await backendA.deleteEpisode(id)).toEqual({
        ok: true,
        value: null,
      });
      expect(await backendA.getEpisode(id)).toEqual({
        ok: false,
        error: "not_found",
      });
    },
  );
});
