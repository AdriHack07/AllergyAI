import type { SupabaseClient } from "@supabase/supabase-js";
import { createAccountApi } from "./account";
import { createMockBackend, memoryStore } from "./mock";
import { createOutboxBackend, OUTBOX_STORAGE_KEY } from "./outbox";
import type { AccountApi, Backend, EpisodeInput } from "./types";

const bundle = {
  format_version: "1",
  exported_at: "2026-05-20T12:00:00.000Z",
  source: "server",
  profile: null,
  episodes: [],
  check_ins: [],
  reports: [],
  consents: [],
  attribution: [],
};

function client(
  invoke: () => Promise<{ data: unknown; error: unknown }>,
  userError: { code: string } | null = null,
) {
  const signedOut: unknown[] = [];
  const api = createAccountApi({
    functions: { invoke },
    auth: {
      getUser: () => Promise.resolve({ error: userError }),
      signOut: (options: unknown) => {
        signedOut.push(options);
        return Promise.resolve({ error: null });
      },
    },
  } as unknown as SupabaseClient);
  return { api, signedOut };
}
const ok = (data: unknown) => () => Promise.resolve({ data, error: null });
const http = (status: number) => () =>
  Promise.resolve({
    data: null,
    error: { context: new Response(null, { status }) },
  });
const unreachable = () =>
  Promise.resolve({ data: null, error: { context: new TypeError("fetch") } });

describe("account API (AAI-032, AAI-033)", () => {
  it("returns a valid export and refuses anything else", async () => {
    const good = await client(ok(bundle)).api.exportData();
    expect(good.ok && good.value.source).toBe("server");
    for (const [reply, error] of [
      [ok({ ...bundle, episodes: "all" }), "unavailable"],
      [http(500), "unavailable"],
      [unreachable, "offline"],
    ] as const)
      expect(await client(reply).api.exportData()).toEqual({
        ok: false,
        error,
      });
  });

  it("signs this device out once the account is deleted", async () => {
    const { api, signedOut } = client(ok({ deleted: true }));
    expect((await api.deleteAccount()).ok).toBe(true);
    expect(signedOut).toEqual([{ scope: "local" }]);
  });

  it("stays signed in when the deletion didn't happen", async () => {
    for (const reply of [ok({}), http(500), http(401), unreachable]) {
      const { api, signedOut } = client(reply);
      expect((await api.deleteAccount()).ok).toBe(false);
      expect(signedOut).toEqual([]);
    }
  });

  it("counts an account that is already gone as deleted", async () => {
    const { api } = client(http(401), { code: "user_not_found" });
    expect((await api.deleteAccount()).ok).toBe(true);
  });
});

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

/** A queue with one entry the server couldn't be sent. */
async function queued(account: AccountApi) {
  const store = memoryStore();
  let sends = 0;
  const inner: Backend = {
    ...createMockBackend(memoryStore()),
    mode: "supabase",
    account,
    createEpisode: () => {
      sends += 1;
      return Promise.resolve({ ok: false, error: "offline" });
    },
  };
  const outbox = createOutboxBackend(inner, store);
  await outbox.createEpisode(input);
  const queue = () => store.getItem(OUTBOX_STORAGE_KEY);
  return { outbox, queue, sends: () => sends };
}

describe("account and the offline queue", () => {
  const exported = client(ok(bundle)).api;

  it("exports queued entries without sending them meanwhile", async () => {
    let during = 0;
    const q = await queued({
      ...exported,
      exportData: async () => {
        const before = q.sends();
        await q.outbox.flush();
        during = q.sends() - before;
        return exported.exportData();
      },
    });
    const r = await q.outbox.account?.exportData();
    expect(r?.ok && r.value.episodes.map((e) => e.symptoms)).toEqual([
      ["sneezing"],
    ]);
    expect(during).toBe(0);
  });

  it("drops the queue only when the account was deleted", async () => {
    let works = false;
    const q = await queued({
      ...exported,
      deleteAccount: () =>
        Promise.resolve(
          works
            ? { ok: true, value: null }
            : { ok: false, error: "unavailable" },
        ),
    });
    await q.outbox.account?.deleteAccount();
    expect(q.outbox.pendingCount()).toBe(1);
    works = true;
    await q.outbox.account?.deleteAccount();
    expect(q.queue()).toBe("[]");
  });
});
