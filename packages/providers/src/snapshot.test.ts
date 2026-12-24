import { roundLocation } from "core";
import { describe, expect, it } from "vitest";
import { createMockProvider } from "./mock.js";
import { buildSnapshot, requestHash, SNAPSHOT_VARIABLES } from "./snapshot.js";

const vienna = roundLocation({ lat: 48.21, lon: 16.37 });
const at = "2026-04-14T07:30:00.000Z";
const now = () => new Date("2026-04-14T08:00:00.000Z");

describe("context snapshot (AAI-023)", () => {
  it("same inputs give the same request_hash; a different hour does not", async () => {
    const req = { ...vienna, at, variables: SNAPSHOT_VARIABLES };
    const a = await requestHash(req, "mock");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(
      await requestHash({ ...req, at: "2026-04-14T07:59:00.000Z" }, "mock"),
    ).toBe(a);
    expect(
      await requestHash(
        { ...req, variables: [...SNAPSHOT_VARIABLES].reverse() },
        "mock",
      ),
    ).toBe(a);
    expect(
      await requestHash({ ...req, at: "2026-04-14T08:00:00.000Z" }, "mock"),
    ).not.toBe(a);
    expect(await requestHash(req, "open-meteo")).not.toBe(a);
  });

  it("ok snapshot carries values, source and attribution", async () => {
    const s = await buildSnapshot(
      { started_at: at, location: vienna },
      createMockProvider(),
      now,
    );
    expect(s.status).toBe("ok");
    expect(s.variables.status).toBe("ok");
    expect(s.attribution).toBeTruthy();
    expect(s.fetched_at).toBe("2026-04-14T08:00:00.000Z");
  });

  it("missing pollen coverage is partial, with a reason", async () => {
    const s = await buildSnapshot(
      { started_at: at, location: vienna },
      createMockProvider({ mode: "no_pollen_coverage" }),
      now,
    );
    expect(s.status).toBe("partial");
    expect(s.reason).toBe("pollen_out_of_coverage");
  });

  it.each([
    ["server_error", "provider_unavailable"],
    ["timeout", "provider_unavailable"],
    ["malformed", "provider_unavailable"],
    ["rate_limited", "rate_limited"],
  ] as const)(
    "provider %s -> unavailable (%s), never throws",
    async (mode, reason) => {
      const s = await buildSnapshot(
        { started_at: at, location: vienna },
        createMockProvider({ mode }),
        now,
      );
      expect(s).toMatchObject({ status: "unavailable", reason, source: null });
      expect(s.request_hash).toMatch(/^[0-9a-f]{64}$/);
    },
  );

  it("a throwing provider is unavailable too", async () => {
    const s = await buildSnapshot(
      { started_at: at, location: vienna },
      { name: "boom", getContext: () => Promise.reject(new Error("x")) },
      now,
    );
    expect(s.status).toBe("unavailable");
  });

  it("no location -> unavailable no_location without calling the provider", async () => {
    const s = await buildSnapshot(
      { started_at: at, location: null },
      { name: "never", getContext: () => Promise.reject(new Error("called")) },
      now,
    );
    expect(s).toMatchObject({ status: "unavailable", reason: "no_location" });
  });
});
