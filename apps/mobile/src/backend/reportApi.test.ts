import type { SupabaseClient } from "@supabase/supabase-js";
import { createReportApi } from "./supabase";

const client = (invoke: () => Promise<unknown>) =>
  ({ functions: { invoke } }) as unknown as SupabaseClient;

const failing = (context: unknown) =>
  createReportApi(
    client(() => Promise.resolve({ data: null, error: { context } })),
  ).generate("en");

describe("generate-report replies", () => {
  it.each([
    [403, "consent_required"],
    [409, "no_episodes"],
    [429, "rate_limited"],
    [502, "unavailable"],
    [404, "unavailable"],
  ])("maps HTTP %i", async (status, error) => {
    expect(await failing(new Response(null, { status }))).toEqual({
      ok: false,
      error,
    });
  });

  it("calls a request without a reply offline", async () => {
    expect(await failing(new TypeError("Failed to fetch"))).toEqual({
      ok: false,
      error: "offline",
    });
  });

  it("refuses a reply that isn't a report", async () => {
    const api = createReportApi(
      client(() =>
        Promise.resolve({ data: { id: "1", report: {} }, error: null }),
      ),
    );
    expect(await api.generate("en")).toEqual({
      ok: false,
      error: "unavailable",
    });
  });
});
