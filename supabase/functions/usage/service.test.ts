import type { UsageBatch } from "core";
import { describe, expect, it } from "vitest";
import { MAX_BODY_CHARS, createUsageHandler, type UsageStore } from "./service";

const now = () => new Date("2027-01-10T08:00:00Z");
const count = {
  day: "2027-01-09",
  age: "first_week",
  name: "error_shown",
  props: { where: "save" },
  n: 2,
};
const batch = {
  batch_id: "3f0b1c52-6c0e-4a53-9d3c-0f4f5a1f2b11",
  app_version: "1.0.0",
  locale: "en",
  platform: "ios",
  counts: [count],
};

function setup(result: Awaited<ReturnType<UsageStore["record"]>> = "ok") {
  const saved: UsageBatch[] = [];
  const store: UsageStore = {
    record: (b) => {
      saved.push(b);
      return Promise.resolve(result);
    },
    readout: () => Promise.resolve([]),
  };
  const handler = createUsageHandler(store, "secret", now);
  const post = (body: unknown) =>
    handler(
      new Request("http://local/usage", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.7" },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );
  const get = (token?: string) =>
    handler(
      new Request("http://local/usage", {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      }),
    );
  return { saved, post, get, store };
}

describe("usage collector", () => {
  it("stores exactly the batch, without the address or headers", async () => {
    const { saved, post } = setup();
    expect((await post(batch)).status).toBe(200);
    expect(saved).toEqual([batch]);
  });

  it.each([
    [
      "a value off the list",
      { ...batch, counts: [{ ...count, props: { where: "sneezing" } }] },
    ],
    ["an unknown event", { ...batch, counts: [{ ...count, name: "mood" }] }],
    ["an extra field", { ...batch, user_id: "1" }],
    [
      "one bad count among good ones",
      { ...batch, counts: [count, { ...count, n: 0 }] },
    ],
    [
      "a day in the future",
      { ...batch, counts: [{ ...count, day: "2027-02-01" }] },
    ],
    ["a day long ago", { ...batch, counts: [{ ...count, day: "2026-01-01" }] }],
    [
      "a step counted twice",
      {
        ...batch,
        counts: [{ ...count, name: "step", props: { step: "started" } }],
      },
    ],
    ["broken JSON", "{"],
  ])("refuses %s", async (_, body) => {
    const { saved, post } = setup();
    expect((await post(body)).status).toBe(400);
    expect(saved).toEqual([]);
  });

  it("refuses huge bodies and reports limits so the app retries later", async () => {
    expect((await setup().post("x".repeat(MAX_BODY_CHARS + 1))).status).toBe(
      413,
    );
    expect((await setup("full").post(batch)).status).toBe(503);
    expect((await setup("error").post(batch)).status).toBe(500);
    expect((await setup("repeat").post(batch)).status).toBe(200);
  });

  it("opens the readout only with the token", async () => {
    const { get, store } = setup();
    expect((await get()).status).toBe(401);
    expect((await get("wrong")).status).toBe(401);
    expect((await get("secret")).status).toBe(200);
    const closed = createUsageHandler(store, undefined, now);
    const r = new Request("http://local/usage", {
      headers: { authorization: "Bearer undefined" },
    });
    expect((await closed(r)).status).toBe(401);
  });
});
