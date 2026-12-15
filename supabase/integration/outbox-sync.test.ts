import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { memoryStore } from "../../apps/mobile/src/backend/mock";
import { createOutboxBackend } from "../../apps/mobile/src/backend/outbox";
import { createSupabaseBackend } from "../../apps/mobile/src/backend/supabase";
import type { EpisodeInput } from "../../apps/mobile/src/backend/types";
import { createSupabaseConsentStore } from "../../apps/mobile/src/consent/supabase";
import { localSupabase, signInFreshUser } from "./local";

// AAI-020: idempotent creates and offline detection against local Supabase.
const input: EpisodeInput = {
  started_at: "2026-04-14T07:30:00.000Z",
  timezone: "Europe/Vienna",
  severity: 1,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  location: null,
  context: null,
  red_flag_rules: [],
};

describe("outbox sync (local Supabase)", () => {
  it(
    "same idempotency key twice -> one row; unreachable server -> offline, queued",
    { timeout: 90_000 },
    async () => {
      const { apiUrl, anonKey, mailpitUrl } = localSupabase();
      const a = createClient(apiUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await signInFreshUser(a, mailpitUrl);
      const backend = createSupabaseBackend(a);
      // Episodes need health-data consent (AAI-013).
      expect(
        (await createSupabaseConsentStore(a).grant(["health_data"])).ok,
      ).toBe(true);

      const first = await backend.createEpisode(input, {
        idempotencyKey: "k1",
      });
      const again = await backend.createEpisode(input, {
        idempotencyKey: "k1",
      });
      expect(first.ok && again.ok && first.value.id === again.value.id).toBe(
        true,
      );
      const listed = await backend.listEpisodes();
      expect(listed.ok && listed.value).toHaveLength(1);

      // Nothing listens on port 9: the request fails before reaching any server.
      const offline = createSupabaseBackend(
        createClient("http://127.0.0.1:9", anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        }),
      );
      expect(await offline.createEpisode(input)).toEqual({
        ok: false,
        error: "offline",
      });
      const outbox = createOutboxBackend(offline, memoryStore());
      const queued = await outbox.createEpisode(input);
      expect(queued.ok && queued.value.pending_sync).toBe(true);
      expect(outbox.pendingCount()).toBe(1);
    },
  );
});
