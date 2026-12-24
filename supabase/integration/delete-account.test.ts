import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { createSupabaseBackend } from "../../apps/mobile/src/backend/supabase";
import { createSupabaseConsentStore } from "../../apps/mobile/src/consent/supabase";
import { createSupabaseProfileStore } from "../../apps/mobile/src/profile/supabase";
import {
  createDeleteHandler,
  deleteAccount,
} from "../functions/delete-account/service";
import { localServiceRoleKey, localSupabase, signInFreshUser } from "./local";

// AAI-033: after deletion no user-owned table holds a row for the user.
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const USER_TABLES = [
  "episodes",
  "context_snapshots",
  "profiles",
  "consents",
  "check_ins",
  "reports",
  "inference_audit",
] as const;
// No user_id column: these rows belong to the user through their episode.
const EPISODE_TABLES = ["episode_symptoms", "episode_exposures"] as const;

describe("delete-account on local Supabase", () => {
  it(
    "removes every row, keeps the audit without the user id, and can be repeated",
    { timeout: 90_000 },
    async () => {
      const { apiUrl, anonKey, mailpitUrl } = localSupabase();
      const admin = createClient(apiUrl, localServiceRoleKey(), options);
      const user = createClient(apiUrl, anonKey, options);
      await signInFreshUser(user, mailpitUrl);
      const id = (await user.auth.getUser()).data.user?.id ?? "";
      await createSupabaseConsentStore(user).grant(["health_data"]);
      const created = await createSupabaseBackend(user).createEpisode({
        started_at: "2026-04-14T07:30:00.000Z",
        timezone: "Europe/Vienna",
        severity: 1,
        duration_minutes: null,
        onset_to_peak_minutes: null,
        symptoms: ["sneezing"],
        exposures: [{ category: "animal", item: "cat" }],
        notes: "",
        location: null,
        context: null,
        red_flag_rules: [],
      });
      if (!created.ok) throw new Error(`setup: ${created.error}`);
      const episodeId = created.value.id;
      const profile = await createSupabaseProfileStore(user).save({
        locale: "en",
        units: "metric",
        timezone: "Europe/Vienna",
        home: null,
      });
      expect(profile.ok).toBe(true);
      const checkIn = await user.from("check_ins").insert({
        checked_at: "2026-04-14T18:00:00.000Z",
        timezone: "Europe/Vienna",
        exposures: [{ category: "animal", item: "cat" }],
      });
      expect(checkIn.error).toBeNull();
      const snapshot = await admin.from("context_snapshots").insert({
        episode_id: episodeId,
        user_id: id,
        status: "unavailable",
        variables: { status: "unavailable", reason: "no_location" },
        fetched_at: "2026-04-14T07:30:00.000Z",
        provider_version: "test",
        request_hash: "test",
      });
      expect(snapshot.error).toBeNull();
      await admin.from("reports").insert({ user_id: id, report: {} });
      const audit = await admin
        .from("inference_audit")
        .insert({ user_id: id })
        .select("id")
        .single<{ id: string }>();

      const handler = createDeleteHandler(admin, () => Promise.resolve(id));
      const post = (body: unknown) =>
        handler(
          new Request("http://local/delete-account", {
            method: "POST",
            headers: { authorization: "Bearer token" },
            body: JSON.stringify(body),
          }),
        );
      // Every table has a row first, so "empty afterwards" means something.
      for (const table of USER_TABLES) {
        const rows = await admin.from(table).select("*").eq("user_id", id);
        expect([table, rows.error, rows.data?.length]).toEqual([
          table,
          null,
          1,
        ]);
      }
      for (const table of EPISODE_TABLES) {
        const rows = await admin
          .from(table)
          .select("*")
          .eq("episode_id", episodeId);
        expect([table, rows.error, rows.data?.length]).toEqual([
          table,
          null,
          1,
        ]);
      }
      expect((await post({})).status).toBe(400);
      expect((await post({ confirm: "delete" })).status).toBe(200);

      for (const table of USER_TABLES) {
        const rows = await admin.from(table).select("*").eq("user_id", id);
        expect([table, rows.error, rows.data]).toEqual([table, null, []]);
      }
      for (const table of EPISODE_TABLES) {
        const rows = await admin
          .from(table)
          .select("*")
          .eq("episode_id", episodeId);
        expect([table, rows.error, rows.data]).toEqual([table, null, []]);
      }
      const kept = await admin
        .from("inference_audit")
        .select("user_id")
        .eq("id", audit.data?.id ?? "")
        .single();
      expect(kept.data).toEqual({ user_id: null });
      expect((await deleteAccount(admin, id)).ok).toBe(true);
    },
  );
});
