import { createClient } from "@supabase/supabase-js";
import { roundLocation } from "core";
import { createMockProvider } from "providers";
import { describe, expect, it } from "vitest";
import { createSupabaseBackend } from "../../apps/mobile/src/backend/supabase";
import type { EpisodeInput } from "../../apps/mobile/src/backend/types";
import { createSupabaseConsentStore } from "../../apps/mobile/src/consent/supabase";
import {
  createPostgresCache,
  snapshotEpisode,
} from "../functions/context-snapshot/service";
import { localServiceRoleKey, localSupabase, signInFreshUser } from "./local";

// AAI-023: the context-snapshot service against local Supabase with the mock provider.
const input = (lat: number | null): EpisodeInput => ({
  started_at: "2026-04-14T07:30:00.000Z",
  timezone: "Europe/Vienna",
  severity: 1,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  location:
    lat === null
      ? null
      : { ...roundLocation({ lat, lon: 16.37 }), source: "manual_place" },
  context: null,
  red_flag_rules: [],
});

const options = { auth: { persistSession: false, autoRefreshToken: false } };

describe("context snapshot service (local)", () => {
  it(
    "one snapshot per episode, idempotent, failures stored as unavailable, owner-only",
    { timeout: 90_000 },
    async () => {
      const { apiUrl, anonKey, mailpitUrl } = localSupabase();
      const admin = createClient(apiUrl, localServiceRoleKey(), options);
      const user = createClient(apiUrl, anonKey, options);
      await signInFreshUser(user, mailpitUrl);
      const backend = createSupabaseBackend(user);
      // Episodes need health-data consent (AAI-013).
      expect(
        (await createSupabaseConsentStore(user).grant(["health_data"])).ok,
      ).toBe(true);

      const created = await backend.createEpisode(input(48.21));
      if (!created.ok) throw new Error(`setup: ${created.error}`);
      const id = created.value.id;

      const first = await snapshotEpisode(admin, createMockProvider(), id);
      expect(first).toEqual({
        ok: true,
        value: { created: true, status: "ok" },
      });
      const again = await snapshotEpisode(admin, createMockProvider(), id);
      expect(again).toEqual({
        ok: true,
        value: { created: false, status: "ok" },
      });

      // The app's backend now returns the context with the episode (AAI-024 display).
      const withContext = await backend.getEpisode(id);
      expect(withContext.ok && withContext.value.context?.status).toBe("ok");

      const rows = await user
        .from("context_snapshots")
        .select("episode_id, status, request_hash, attribution");
      expect(rows.data).toHaveLength(1);
      expect(rows.data?.[0]?.attribution).toBeTruthy();

      // Provider down: snapshot "unavailable" with a reason; the episode is unchanged.
      const second = await backend.createEpisode(input(48.21));
      if (!second.ok) throw new Error("setup");
      const failed = await snapshotEpisode(
        admin,
        createMockProvider({ mode: "server_error" }),
        second.value.id,
      );
      expect(failed.ok && failed.value.status).toBe("unavailable");
      const reread = await backend.getEpisode(second.value.id);
      expect(reread.ok && reread.value.updated_at).toBe(
        second.value.updated_at,
      );
      const reason = await user
        .from("context_snapshots")
        .select("reason")
        .eq("episode_id", second.value.id)
        .single<{ reason: string }>();
      expect(reason.data?.reason).toBe("provider_unavailable");

      // Same inputs -> same request_hash.
      const hashes = await admin
        .from("context_snapshots")
        .select("request_hash")
        .in("episode_id", [id, second.value.id]);
      const [h1, h2] = (hashes.data ?? []).map(
        (r: { request_hash: string }) => r.request_hash,
      );
      expect(h1).toBeTruthy();
      expect(h1).toBe(h2);

      // A failed lookup is tried again; an edited time is looked up again. Still one row.
      const retried = await snapshotEpisode(
        admin,
        createMockProvider(),
        second.value.id,
      );
      expect(retried).toEqual({
        ok: true,
        value: { created: true, status: "ok" },
      });
      const edited = await backend.updateEpisode(id, {
        ...input(48.21),
        started_at: "2026-04-15T07:30:00.000Z",
      });
      expect(edited.ok).toBe(true);
      const redone = await snapshotEpisode(admin, createMockProvider(), id);
      expect(redone.ok && redone.value.created).toBe(true);
      const all = await user.from("context_snapshots").select("episode_id");
      expect(all.data).toHaveLength(2);

      expect(
        await snapshotEpisode(admin, createMockProvider(), crypto.randomUUID()),
      ).toEqual({ ok: false, error: "not_found" });

      // Another user sees nothing.
      const other = createClient(apiUrl, anonKey, options);
      await signInFreshUser(other, mailpitUrl);
      const none = await other.from("context_snapshots").select("episode_id");
      expect(none.data).toEqual([]);
    },
  );

  it("provider cache round-trips and honours expiry", async () => {
    const { apiUrl } = localSupabase();
    const admin = createClient(apiUrl, localServiceRoleKey(), options);
    let t = Date.parse("2026-04-14T08:00:00Z");
    const cache = createPostgresCache(admin, () => t);
    const key = `test|${crypto.randomUUID()}`;
    const value = { status: "unavailable", reason: "out_of_coverage" } as const;
    expect(await cache.get(key)).toBeNull();
    await cache.set(key, value, 60_000);
    expect(await cache.get(key)).toEqual(value);
    t += 61_000;
    expect(await cache.get(key)).toBeNull();
  });
});
