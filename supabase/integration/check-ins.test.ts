import { createClient } from "@supabase/supabase-js";
import { roundLocation, safeFallbackReport, type EvidenceRecord } from "core";
import type { LlmClient } from "llm";
import { createMockProvider } from "providers";
import { describe, expect, it, vi } from "vitest";
import { memoryStore } from "../../apps/mobile/src/backend/mock";
import { createSupabaseBackend } from "../../apps/mobile/src/backend/supabase";
import {
  createMockCheckInStore,
  DEMO_CHECKINS_KEY,
} from "../../apps/mobile/src/checkins/store";
import { createSyncedCheckInStore } from "../../apps/mobile/src/checkins/supabase";
import { createSupabaseConsentStore } from "../../apps/mobile/src/consent/supabase";
import { createSupabaseReportRepo } from "../functions/generate-report/repo";
import { generateReport } from "../functions/generate-report/service";
import { localServiceRoleKey, localSupabase, signInFreshUser } from "./local";

// The app's store module also wires up the phone's client, which needs Expo.
vi.mock("../../apps/mobile/src/supabase/client", () => ({
  getSupabaseClient: () => null,
}));

// AAI-044 with accounts: saved on the device first, sent once, read from check_ins.
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const cat = [{ category: "animal" as const, item: "cat" }];

/** A signed-in client whose database requests can be cut off, or lose their reply. */
async function setUp() {
  const { apiUrl, anonKey, mailpitUrl } = localSupabase();
  const net = { offline: false, loseReply: false };
  const client = createClient(apiUrl, anonKey, {
    ...options,
    global: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        if (!url.includes("/rest/v1/")) return fetch(input, init);
        if (net.offline) throw new TypeError("fetch failed");
        const reply = await fetch(input, init);
        if (net.loseReply && init?.method === "POST") {
          net.loseReply = false;
          throw new TypeError("fetch failed");
        }
        return reply;
      },
    },
  });
  await signInFreshUser(client, mailpitUrl);
  const device = memoryStore();
  const local = createMockCheckInStore(device);
  const store = createSyncedCheckInStore({
    client,
    device,
    local,
    localKey: DEMO_CHECKINS_KEY,
    provider: createMockProvider(),
  });
  const onServer = async () => {
    const { data, error } = await client
      .from("check_ins")
      .select("*")
      .order("checked_at")
      .overrideTypes<Record<string, unknown>[], { merge: false }>();
    expect(error).toBeNull();
    return data ?? [];
  };
  const listed = async () => {
    const r = await store.list();
    if (!r.ok) throw new Error(r.error);
    return r.value;
  };
  const create = async (location = false) => {
    const r = await store.create({
      checked_at: new Date(Date.now() - 1_800_000).toISOString(),
      timezone: "Europe/Vienna",
      exposures: [],
      location: location
        ? { ...roundLocation({ lat: 48.21, lon: 16.37 }), source: "home" }
        : null,
    });
    await store.contextSettled?.();
    if (!r.ok) throw new Error(r.error);
    return r.value.id;
  };
  const consents = createSupabaseConsentStore(client);
  return {
    client,
    net,
    device,
    local,
    store,
    onServer,
    listed,
    create,
    consents,
  };
}

describe("check-ins with an account (local Supabase)", () => {
  it(
    "queues offline, sends once, keeps edits and deletions, respects consent",
    { timeout: 90_000 },
    async () => {
      const t = await setUp();
      // Left on the phone by the build without accounts.
      t.device.setItem(
        DEMO_CHECKINS_KEY,
        JSON.stringify([
          {
            id: "checkin-1-1",
            checked_at: "2026-04-14T18:00:00.000Z",
            timezone: "Europe/Vienna",
            exposures: cat,
            exposures_noted: true,
            location: null,
            context: null,
          },
        ]),
      );
      await t.store.flush?.();
      expect(await t.onServer()).toEqual([]);
      expect(await t.listed()).toHaveLength(1);

      await t.consents.grant(["health_data"]);
      await t.store.flush?.();
      await t.store.flush?.();
      expect(await t.onServer()).toMatchObject([
        { exposures: cat, exposures_noted: true },
      ]);
      expect(t.device.getItem(DEMO_CHECKINS_KEY)).toBe("[]");

      // Offline: kept and editable on the device; then the server's reply gets lost.
      t.net.offline = true;
      const id = await t.create(true);
      expect((await t.store.setAround(id, { exposures: cat })).ok).toBe(true);
      expect((await t.listed()).map((c) => c.id)).toContain(id);
      t.net.offline = false;
      t.net.loseReply = true;
      await t.store.flush?.();
      await t.store.flush?.();
      let rows = await t.onServer();
      expect(rows).toHaveLength(2);
      const sent = rows.find((r) => r.id === id);
      expect(sent).toMatchObject({ exposures: cat, location_source: "home" });
      expect(sent?.context).toMatchObject({ status: "ok" });
      expect(await t.listed()).toHaveLength(2);

      // An edit of a sent one goes straight to the server.
      const edited = await t.store.setAround(id, {
        exposures: [],
        exposures_noted: true,
      });
      expect(edited.ok && edited.value.exposures_noted).toBe(true);
      expect((await t.onServer()).find((r) => r.id === id)?.exposures).toEqual(
        [],
      );
      expect((await t.store.remove(id)).ok).toBe(true);
      expect(await t.onServer()).toHaveLength(1);

      // Removed before it was ever confirmed: never on the server.
      t.net.offline = true;
      const gone = await t.create();
      expect((await t.store.remove(gone)).ok).toBe(true);
      expect((await t.store.flush?.())?.remaining).toBe(1);
      t.net.offline = false;
      expect((await t.store.flush?.())?.remaining).toBe(0);
      expect(await t.onServer()).toHaveLength(1);

      // Without consent nothing new is sent; deleting still works.
      await t.consents.withdraw("health_data");
      await t.create();
      await t.store.retryContext?.();
      rows = await t.onServer();
      expect(rows).toHaveLength(1);
      expect((await t.store.remove(String(rows[0]?.id))).ok).toBe(true);
      expect(await t.onServer()).toEqual([]);
    },
  );

  it(
    "a saved check-in is counterevidence in the server's report",
    { timeout: 90_000 },
    async () => {
      const t = await setUp();
      await t.consents.grant(["health_data", "ai_processing"]);
      const episode = await createSupabaseBackend(t.client).createEpisode({
        started_at: new Date(Date.now() - 3_600_000).toISOString(),
        timezone: "Europe/Vienna",
        severity: 1,
        duration_minutes: null,
        onset_to_peak_minutes: null,
        symptoms: ["sneezing"],
        exposures: cat,
        notes: "",
        location: null,
        context: null,
        red_flag_rules: [],
      });
      expect(episode.ok).toBe(true);
      const id = await t.create();
      await t.store.setAround(id, { exposures: cat, exposures_noted: true });

      let evidence: EvidenceRecord | undefined;
      const llm: LlmClient = {
        generateReport: (given) => {
          evidence = given;
          return Promise.resolve({
            ok: true,
            value: {
              report: safeFallbackReport(given, {
                present: false,
                matched_rules: [],
              }),
              usage: {
                model: "stand-in",
                inputTokens: 1,
                outputTokens: 1,
                cacheReadInputTokens: 0,
                estimatedCostUsd: 0,
              },
              answeredBy: "stand-in",
            },
          });
        },
      };
      const admin = createClient(
        localSupabase().apiUrl,
        localServiceRoleKey(),
        options,
      );
      const userId = (await t.client.auth.getUser()).data.user?.id ?? "";
      const repo = createSupabaseReportRepo(t.client, admin, userId);
      expect((await generateReport({ repo, llm }, "en")).ok).toBe(true);
      expect(
        evidence?.candidates.find((c) => c.trigger_id.includes("cat"))
          ?.exposure_without_symptom_count,
      ).toBe(1);
    },
  );
});
