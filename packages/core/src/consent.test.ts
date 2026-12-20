import { describe, expect, it } from "vitest";
import {
  activeConsents,
  assertConsent,
  type ConsentRecord,
} from "./consent.js";

const grant = (
  consent_type: ConsentRecord["consent_type"],
  extra: Partial<ConsentRecord> = {},
): ConsentRecord => ({
  consent_type,
  version: "v1",
  granted_at: "2026-12-15T01:00:00Z",
  withdrawn_at: null,
  ...extra,
});

describe("consent", () => {
  it("missing AI consent → 403 consent_required", () => {
    expect(assertConsent([grant("health_data")], "ai_processing")).toEqual({
      ok: false,
      error: {
        status: 403,
        code: "consent_required",
        consent_type: "ai_processing",
      },
    });
  });

  it("AI processing also needs health-data consent", () => {
    expect(assertConsent([grant("ai_processing")], "ai_processing")).toEqual({
      ok: false,
      error: {
        status: 403,
        code: "consent_required",
        consent_type: "health_data",
      },
    });
  });

  it("passes with both consents", () => {
    expect(
      assertConsent(
        [grant("health_data"), grant("ai_processing")],
        "ai_processing",
      ),
    ).toEqual({ ok: true, value: null });
  });

  it("withdrawn consent stops processing immediately", () => {
    const records = [
      grant("health_data"),
      grant("ai_processing", { withdrawn_at: "2026-12-15T02:00:00Z" }),
    ];
    expect(assertConsent(records, "ai_processing").ok).toBe(false);
    expect(assertConsent(records, "health_data").ok).toBe(true);
  });

  it("grants for an older text version do not count", () => {
    expect(activeConsents([grant("health_data", { version: "v0" })]).size).toBe(
      0,
    );
  });
});
