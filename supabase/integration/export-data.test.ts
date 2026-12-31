import { createClient } from "@supabase/supabase-js";
import { Ajv2020 } from "ajv/dist/2020.js";
import { safeFallbackReport, extractFeatures } from "core";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createSupabaseBackend } from "../../apps/mobile/src/backend/supabase";
import { createSupabaseConsentStore } from "../../apps/mobile/src/consent/supabase";
import { createExportHandler } from "../functions/export-data/service";
import { localServiceRoleKey, localSupabase, signInFreshUser } from "./local";

// AAI-032: the export holds every row of the caller and none of anyone else's.
const options = { auth: { persistSession: false, autoRefreshToken: false } };

describe("export-data on local Supabase", () => {
  it(
    "exports own rows only, valid against the export schema",
    { timeout: 90_000 },
    async () => {
      const { apiUrl, anonKey, mailpitUrl } = localSupabase();
      const admin = createClient(apiUrl, localServiceRoleKey(), options);
      const seed = async (note: string) => {
        const user = createClient(apiUrl, anonKey, options);
        await signInFreshUser(user, mailpitUrl);
        await createSupabaseConsentStore(user).grant(["health_data"]);
        const created = await createSupabaseBackend(user).createEpisode({
          started_at: "2026-04-14T07:30:00.000Z",
          timezone: "Europe/Vienna",
          severity: 1,
          duration_minutes: null,
          onset_to_peak_minutes: null,
          symptoms: ["sneezing"],
          exposures: [{ category: "animal", item: "cat" }],
          notes: note,
          location: null,
          context: null,
          red_flag_rules: [],
        });
        expect(created.ok).toBe(true);
        const id = (await user.auth.getUser()).data.user?.id ?? "";
        const report = safeFallbackReport(
          extractFeatures({
            episodes: [],
            locale: "en",
            asOf: "2026-04-15T00:00:00Z",
          }),
          { present: false, matched_rules: [] },
        );
        await admin.from("reports").insert({ user_id: id, report });
        const checkIn = await user.from("check_ins").insert({
          checked_at: "2026-04-14T18:00:00.000Z",
          timezone: "Europe/Vienna",
          exposures: [{ category: "food", item: `${note}-checkin` }],
        });
        expect(checkIn.error).toBeNull();
        return user;
      };
      const mine = await seed("mine-note");
      await seed("other-note");

      const handler = createExportHandler(() => Promise.resolve(mine));
      const get = (query: string) =>
        handler(
          new Request(`http://local/export-data${query}`, {
            headers: { authorization: "Bearer token" },
          }),
        );
      // A copy of one's data must not need consent (AAI-032).
      expect(
        (await createSupabaseConsentStore(mine).withdraw("health_data")).ok,
      ).toBe(true);
      const body = (await (await get("")).json()) as Record<string, unknown[]>;
      const ajv = new Ajv2020({ strict: false });
      ajv.addFormat("date-time", (s: string) => !Number.isNaN(Date.parse(s)));
      const validate = ajv.compile(
        JSON.parse(
          readFileSync(
            new URL("../../schemas/export.schema.json", import.meta.url),
            "utf8",
          ),
        ) as object,
      );
      expect(validate(body)).toBe(true);
      expect(body.episodes).toHaveLength(1);
      expect(body.reports).toHaveLength(1);
      expect(body.consents).toHaveLength(1);
      expect(body.check_ins).toEqual([
        expect.objectContaining({
          checked_at: "2026-04-14T18:00:00.000Z",
          exposures: [{ category: "food", item: "mine-note-checkin" }],
        }),
      ]);
      expect(JSON.stringify(body)).not.toContain("other-note");
      const csv = await (await get("?format=csv")).text();
      expect(csv).toContain("mine-note");
      expect(csv).not.toContain("other-note");
    },
  );
});
