import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Caller } from "../_shared/auth";
import { createDeleteEndpoint } from "./endpoint";

const request = (
  method = "POST",
  token: string | null = "t",
  body: unknown = { confirm: "delete" },
) =>
  new Request("http://x.test/delete-account", {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });

type DeleteReply = { error: { status: number } | null };

function endpoint(reply: () => DeleteReply = () => ({ error: null })) {
  const deleted: string[] = [];
  const folders: string[] = [];
  const events: unknown[] = [];
  const admin = {
    storage: {
      from: () => ({
        list: (folder: string) => {
          folders.push(folder);
          return Promise.resolve({ data: [], error: null });
        },
      }),
    },
    auth: {
      admin: {
        deleteUser: (id: string) => {
          deleted.push(id);
          return Promise.resolve(reply());
        },
      },
    },
  } as unknown as SupabaseClient;
  const serve = createDeleteEndpoint({
    admin,
    authenticate: (token) =>
      Promise.resolve(token === "t" ? ({ userId: "u1" } as Caller) : null),
    log: (e) => events.push(e),
  });
  return { serve, deleted, folders, events };
}

describe("delete-account endpoint", () => {
  it("answers the preflight and refuses everything but a confirmed POST", async () => {
    const { serve, deleted } = endpoint();
    expect((await serve(request("OPTIONS"))).status).toBe(204);
    const get = await serve(request("GET"));
    expect(get.status).toBe(405);
    expect(get.headers.get("access-control-allow-origin")).toBe("*");
    expect((await serve(request("POST", null))).status).toBe(401);
    expect((await serve(request("POST", "other"))).status).toBe(401);
    expect((await serve(request("POST", "t", {}))).status).toBe(400);
    expect(deleted).toEqual([]);
  });

  it("deletes the token's user, never one named in the body", async () => {
    const { serve, deleted, folders } = endpoint();
    const reply = await serve(
      request("POST", "t", { confirm: "delete", user_id: "u2" }),
    );
    expect(await reply.json()).toEqual({ deleted: true });
    expect(deleted).toEqual(["u1"]);
    expect(folders).toEqual(["u1"]);
  });

  it("can be repeated after a failure, and logs a code only", async () => {
    let status = 500;
    const { serve, events } = endpoint(() => ({ error: { status } }));
    expect((await serve(request())).status).toBe(500);
    status = 404; // gone by now
    expect((await serve(request())).status).toBe(200);
    expect(events).toEqual([{ function: "delete-account", error: "http_500" }]);
  });

  it("turns a crash into a code", async () => {
    const { serve, events } = endpoint(() => {
      throw new Error("secret note");
    });
    const reply = await serve(request());
    expect(await reply.json()).toEqual({ error: "internal" });
    expect(JSON.stringify(events)).not.toContain("secret");
  });
});
