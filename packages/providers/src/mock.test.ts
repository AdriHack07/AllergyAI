import { roundLocation } from "core";
import { describe, expect, it } from "vitest";
import { createMockProvider, MOCK_CITIES, type MockMode } from "./index.js";

const vienna = {
  ...roundLocation({ lat: 48.21, lon: 16.37 }),
  at: "2026-04-14T08:30:00Z",
  variables: ["weather", "pollen", "air_quality"] as const,
};

describe("mock weather provider", () => {
  it("returns the nearest fixture city's context", async () => {
    const r = await createMockProvider().getContext({
      ...vienna,
      ...roundLocation({ lat: 48.2, lon: 16.37 }),
    });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.status === "ok") {
      expect(r.value.pollen_grains_m3?.birch).toBe(310);
      expect(r.value.pollen_status).toBe("ok");
      expect(r.value.attribution).toMatch(/Mock data/);
    }
  });

  it("covers the cities the preview needs", () => {
    expect(MOCK_CITIES.map((c) => c.id)).toEqual(
      expect.arrayContaining([
        "vienna",
        "graz",
        "munich",
        "berlin",
        "london",
        "new_york",
      ]),
    );
  });

  it("reports pollen as out of coverage outside Europe", async () => {
    const r = await createMockProvider().getContext({
      ...vienna,
      ...roundLocation({ lat: 40.71, lon: -74.01 }),
    });
    expect(r.ok && r.value.status === "ok" && r.value.pollen_status).toBe(
      "out_of_coverage",
    );
    expect(
      r.ok && r.value.status === "ok" && r.value.pollen_grains_m3,
    ).toBeNull();
  });

  it.each([
    ["timeout", { kind: "timeout" }],
    ["rate_limited", { kind: "rate_limited", retryAfterSeconds: 30 }],
    ["server_error", { kind: "server_error", status: 503 }],
    ["malformed", { kind: "malformed_response" }],
  ] as [MockMode, unknown][])(
    "returns a typed error for %s and never throws",
    async (mode, error) => {
      await expect(
        createMockProvider({ mode }).getContext(vienna),
      ).resolves.toEqual({ ok: false, error });
    },
  );

  it("no_pollen_coverage mode keeps weather but drops pollen", async () => {
    const r = await createMockProvider({
      mode: "no_pollen_coverage",
    }).getContext(vienna);
    expect(r.ok && r.value.status === "ok" && r.value.pollen_status).toBe(
      "out_of_coverage",
    );
  });

  it("rejects unrounded coordinates before doing anything", async () => {
    const r = await createMockProvider().getContext({
      ...vienna,
      // @ts-expect-error a raw value: the runtime guard must still refuse it
      lat: 48.208176,
    });
    expect(r).toEqual({
      ok: false,
      error: { kind: "invalid_request", reason: "unrounded_coordinates" },
    });
  });

  it("rejects an unparseable time", async () => {
    const r = await createMockProvider().getContext({
      ...vienna,
      at: "yesterday",
    });
    expect(r.ok).toBe(false);
  });
});
