import type { SupabaseClient } from "@supabase/supabase-js";
import { err, ok } from "core";
import { describe, expect, it, vi } from "vitest";
import { createContextSnapshotHandler, type SnapshotDeps } from "./handler";
import { mockProviderAllowed } from "./provider";

const ID = "7f3c1e9a-1b2d-4c5e-8f90-123456789abc";

/** The two queries the handler makes as the caller. */
function userClient({
  consent = true,
  owns = true,
  broken = false,
} = {}): SupabaseClient {
  const error = broken ? { message: "secret detail" } : null;
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: () =>
      Promise.resolve({ data: owns ? { id: ID } : null, error }),
  };
  return {
    rpc: () => Promise.resolve({ data: consent, error }),
    from: () => query,
  } as unknown as SupabaseClient;
}

function setup(client = userClient(), over: Partial<SnapshotDeps> = {}) {
  const snapshot = vi.fn<SnapshotDeps["snapshot"]>(() =>
    Promise.resolve(ok({ created: true, status: "ok" })),
  );
  const log = vi.fn();
  const handler = createContextSnapshotHandler({
    authenticate: (token) =>
      Promise.resolve(token === "good" ? { userId: "u1", client } : null),
    takeQuota: () => Promise.resolve(true),
    snapshot,
    log,
    ...over,
  });
  return { handler, snapshot, log };
}

const post = (body: unknown = { episode_id: ID }, token = "good") =>
  new Request("http://x/context-snapshot", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });

async function status(
  run: ReturnType<typeof setup>,
  request = post(),
): Promise<[number, unknown]> {
  const response = await run.handler(request);
  expect(response.headers.get("access-control-allow-origin")).toBe("*");
  return [response.status, await response.json()];
}

describe("context-snapshot handler", () => {
  it("snapshots the caller's own episode", async () => {
    const run = setup();
    expect(await status(run)).toEqual([200, { created: true, status: "ok" }]);
    expect(run.snapshot).toHaveBeenCalledWith(ID);
  });

  it("answers the browser's preflight", async () => {
    const response = await setup().handler(
      new Request("http://x", { method: "OPTIONS" }),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-headers")).toContain(
      "authorization",
    );
  });

  it.each([
    ["no token", new Request("http://x", { method: "POST" }), 401],
    ["a bad token", post(undefined, "bad"), 401],
    [
      "another method",
      new Request("http://x", { headers: { authorization: "Bearer good" } }),
      405,
    ],
    ["a bad id", post({ episode_id: "1" }), 400],
    ["extra fields", post({ episode_id: ID, user_id: "u2" }), 400],
  ])("refuses %s", async (_name, request, expected) => {
    const run = setup();
    expect((await status(run, request))[0]).toBe(expected);
    expect(run.snapshot).not.toHaveBeenCalled();
  });

  it.each([
    ["without consent", userClient({ consent: false }), 403],
    ["for an episode of someone else", userClient({ owns: false }), 404],
    ["when the database is down", userClient({ broken: true }), 500],
  ])("does nothing %s", async (_name, client, expected) => {
    const run = setup(client);
    expect((await status(run))[0]).toBe(expected);
    expect(run.snapshot).not.toHaveBeenCalled();
  });

  it("limits calls per user", async () => {
    const run = setup(undefined, {
      takeQuota: () => Promise.resolve(false),
    });
    expect((await status(run))[0]).toBe(429);
    expect(run.snapshot).not.toHaveBeenCalled();
  });

  it("returns codes only, also in the log", async () => {
    const down = setup(undefined, {
      snapshot: () => Promise.resolve(err("storage_unavailable")),
    });
    expect(await status(down)).toEqual([500, { error: "storage_unavailable" }]);
    const thrown = setup(undefined, {
      snapshot: () => Promise.reject(new Error("secret detail")),
    });
    expect(await status(thrown)).toEqual([500, { error: "internal" }]);
    expect(thrown.log).toHaveBeenCalledWith({
      function: "context-snapshot",
      error: "internal",
    });
  });
});

describe("mock provider switch", () => {
  it("needs the switch and a local address", () => {
    expect(mockProviderAllowed("mock", "http://kong:8000")).toBe(true);
    expect(mockProviderAllowed("mock", "http://127.0.0.1:54321")).toBe(true);
    expect(mockProviderAllowed(null, "http://kong:8000")).toBe(false);
    expect(mockProviderAllowed("mock", "https://abc.supabase.co")).toBe(false);
    expect(mockProviderAllowed("mock", "https://kong.example.com")).toBe(false);
    expect(mockProviderAllowed("mock", "not a url")).toBe(false);
  });
});
