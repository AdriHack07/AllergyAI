import { describe, expect, it } from "vitest";
import { createExportEndpoint } from "./endpoint";

const request = (method: string, token: string | null = "t") =>
  new Request("http://x.test/export-data", {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

describe("export-data endpoint", () => {
  const events: unknown[] = [];
  const serve = createExportEndpoint({
    authenticate: (token) =>
      token === "broken"
        ? Promise.reject(new Error("secret note"))
        : Promise.resolve(null),
    log: (e) => events.push(e),
  });

  it("answers the preflight and refuses unknown tokens", async () => {
    expect((await serve(request("OPTIONS"))).status).toBe(204);
    const refused = await serve(request("POST", null));
    expect(refused.status).toBe(401);
    expect(refused.headers.get("access-control-allow-origin")).toBe("*");
    expect((await serve(request("POST", "other"))).status).toBe(401);
  });

  it("answers a crash with a code, uncached, and logs nothing else", async () => {
    const reply = await serve(request("POST", "broken"));
    expect(reply.status).toBe(500);
    expect(reply.headers.get("cache-control")).toBe("no-store");
    expect(await reply.json()).toEqual({ error: "internal" });
    expect(events).toEqual([{ function: "export-data", error: "http_500" }]);
  });
});
