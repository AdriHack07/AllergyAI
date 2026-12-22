import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { createSupabaseBackend } from "../../apps/mobile/src/backend/supabase";
import { createSupabaseConsentStore } from "../../apps/mobile/src/consent/supabase";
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
      expect(created.ok).toBe(true);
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
      expect((await post({})).status).toBe(400);
      expect((await post({ confirm: "delete" })).status).toBe(200);

      for (const table of USER_TABLES) {
        const rows = await admin.from(table).select("*").eq("user_id", id);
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
