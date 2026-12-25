import { roundLocation } from "core";
import { describe, expect, it } from "vitest";
import { createProxyPlaceSearch, createProxyProvider } from "./proxy.js";

const url = "https://example.test/weather";
const request = {
  ...roundLocation({ lat: 48.208176, lon: 16.373819 }),
  at: "2026-04-14T07:42:31.000Z",
  variables: ["weather"] as const,
};

function fake(status: number, body: unknown) {
  const sent: { url: string; body: unknown }[] = [];
  return {
    sent,
    fetch: (to: string, init: { body: string }) => {
      sent.push({ url: to, body: JSON.parse(init.body) as unknown });
      return Promise.resolve({ status, json: () => Promise.resolve(body) });
    },
  };
}

describe("createProxyProvider", () => {
  it("sends rounded coordinates and the hour in the body, never in the address", async () => {
    const context = { status: "unavailable", reason: "out_of_coverage" };
    const { sent, fetch } = fake(200, { context });
    const result = await createProxyProvider({ url, fetch }).getContext(
      request,
    );
    expect(result).toEqual({ ok: true, value: context });
    expect(sent).toEqual([
      {
        url,
        body: {
          kind: "context",
          lat: 48.21,
          lon: 16.37,
          at: "2026-04-14T07:00:00.000Z",
        },
      },
    ]);
  });

  it.each([
    [429, {}, { kind: "rate_limited", retryAfterSeconds: null }],
    [502, {}, { kind: "server_error", status: 502 }],
    [200, { context: { status: "ok" } }, { kind: "malformed_response" }],
  ])("reads status %i as an error", async (status, body, error) => {
    const provider = createProxyProvider({ url, ...fake(status, body) });
    expect(await provider.getContext(request)).toEqual({ ok: false, error });
  });

  it("asks for whole days (AAI-153)", async () => {
    const span = {
      lat: request.lat,
      lon: request.lon,
      from: "2026-04-13",
      to: "2026-04-14",
      timezone: "Europe/Vienna",
    };
    const { sent, fetch } = fake(200, { days: [] });
    const provider = createProxyProvider({ url, fetch });
    expect(await provider.getDays?.(span)).toEqual({ ok: true, value: [] });
    expect(sent).toEqual([{ url, body: { kind: "days", ...span } }]);
    const backwards = { ...span, from: "2026-04-15" };
    expect((await provider.getDays?.(backwards))?.ok).toBe(false);
    expect(sent).toHaveLength(1);
    const broken = createProxyProvider({ url, ...fake(200, {}) });
    expect(await broken.getDays?.(span)).toEqual({
      ok: false,
      error: { kind: "malformed_response" },
    });
  });

  it("refuses unrounded coordinates and gives up after the timeout", async () => {
    const provider = createProxyProvider({
      url,
      timeoutMs: 5,
      fetch: (_, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
    });
    const raw = { ...request, lat: 48.208176 as typeof request.lat };
    expect(await provider.getContext(raw)).toMatchObject({
      error: { kind: "invalid_request" },
    });
    expect(await provider.getContext(request)).toEqual({
      ok: false,
      error: { kind: "timeout" },
    });
  });
});

describe("createProxyPlaceSearch", () => {
  const place = { id: "1", name: "Wien", country: "Österreich" };

  it("returns rounded places", async () => {
    const { sent, fetch } = fake(200, {
      places: [{ ...place, coords: { lat: 48.20849, lon: 16.37208 } }],
    });
    const search = createProxyPlaceSearch({ url, fetch, language: "de-AT" });
    expect(await search.search(" Wie ")).toEqual([
      { ...place, coords: { lat: 48.21, lon: 16.37 } },
    ]);
    expect(sent[0]?.body).toEqual({
      kind: "places",
      query: "Wie",
      language: "de",
    });
  });

  it("finds nothing on a failure or a too short query", async () => {
    const { sent, fetch } = fake(500, {});
    const search = createProxyPlaceSearch({ url, fetch });
    expect(await search.search("W")).toEqual([]);
    expect(sent).toEqual([]);
    expect(await search.search("Wien")).toEqual([]);
  });
});
