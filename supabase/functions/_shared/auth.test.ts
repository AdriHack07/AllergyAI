import { afterEach, describe, expect, it, vi } from "vitest";
import { createAuthenticate } from "./auth";

describe("createAuthenticate", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks for the user once with the caller's token", async () => {
    const sent: (string | null)[] = [];
    vi.stubGlobal("fetch", (_url: unknown, init?: RequestInit) => {
      sent.push(new Headers(init?.headers).get("authorization"));
      return Promise.resolve(Response.json({ id: "u1" }));
    });
    const authenticate = createAuthenticate("http://x.test", "anon-key");
    expect((await authenticate("user-token"))?.userId).toBe("u1");
    // Sent twice, the header reads "Bearer t, Bearer t" and every caller is refused.
    expect(sent).toEqual(["Bearer user-token"]);
  });

  it("refuses a token the auth service rejects", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(Response.json({ msg: "bad" }, { status: 401 })),
    );
    const authenticate = createAuthenticate("http://x.test", "anon-key");
    expect(await authenticate("user-token")).toBeNull();
  });
});
