import { describe, expect, it } from "vitest";
import { checkSeedTarget } from "../seed/guard.js";

describe("seed:demo guard (AAI-034)", () => {
  it("refuses when SUPABASE_PROJECT_REF matches the production ref", () => {
    expect(
      checkSeedTarget({
        url: "http://127.0.0.1:54321",
        projectRef: "abcdprod",
        productionRef: "abcdprod",
      }),
    ).toEqual({
      ok: false,
      reason: "SUPABASE_PROJECT_REF is the production project",
    });
  });

  it("refuses any non-local URL, even without a production ref", () => {
    expect(checkSeedTarget({ url: "https://abcd.supabase.co" }).ok).toBe(false);
    expect(checkSeedTarget({ url: "not a url" }).ok).toBe(false);
  });

  it("allows the local stack", () => {
    expect(checkSeedTarget({ url: "http://127.0.0.1:54321" })).toEqual({
      ok: true,
    });
    expect(
      checkSeedTarget({
        url: "http://localhost:54321",
        projectRef: "local",
        productionRef: "abcdprod",
      }),
    ).toEqual({ ok: true });
  });
});
