import { emptyForm, parseLocalDateTime, validateLogForm } from "./form";

const now = new Date(2026, 11, 14, 12, 0);

describe("validateLogForm", () => {
  it("builds a minimal episode (one symptom, severity, now)", () => {
    const r = validateLogForm(
      { ...emptyForm(), symptoms: ["sneezing"], severity: 1 },
      now,
      "Europe/Vienna",
    );
    expect(r.ok && r.episode).toMatchObject({
      started_at: now.toISOString(),
      timezone: "Europe/Vienna",
      severity: 1,
      symptoms: ["sneezing"],
      red_flag_rules: [],
    });
  });

  it("requires a symptom and a severity", () => {
    const r = validateLogForm(emptyForm(), now);
    expect(r.ok ? null : r.errors).toEqual({
      symptoms: "symptomRequired",
      severity: "severityRequired",
    });
  });

  it("rejects a start more than 5 minutes in the future", () => {
    const base = { ...emptyForm(), symptoms: ["sneezing"], severity: 1 };
    const at = (text: string) =>
      validateLogForm({ ...base, onset: "earlier", customStart: text }, now);
    expect(at("2026-12-14 14:00").ok).toBe(false);
    expect(at("2026-12-14 14:00").ok ? null : at("2026-12-14 14:00")).toEqual({
      ok: false,
      errors: { start: "startInFuture" },
    });
    expect(at("2026-12-14 12:04").ok).toBe(true);
    expect(at("14.12.2026").ok).toBe(false);
  });

  it("uses quick 'earlier' options and parses duration and exposures", () => {
    const r = validateLogForm(
      {
        ...emptyForm(),
        symptoms: ["itchy_eyes", "runny_nose"],
        severity: 2,
        onset: "earlier",
        earlierMinutes: 120,
        durationMinutes: "45",
        exposures: ["animals"],
        notes: "Visited a friend with a cat",
      },
      now,
    );
    expect(r.ok && r.episode).toMatchObject({
      started_at: new Date(2026, 11, 14, 10, 0).toISOString(),
      duration_minutes: 45,
      exposures: [{ category: "animal", item: "animals" }],
      notes: "Visited a friend with a cat",
    });
    expect(
      validateLogForm(
        {
          ...emptyForm(),
          symptoms: ["cough"],
          severity: 1,
          durationMinutes: "-3",
        },
        now,
      ),
    ).toEqual({ ok: false, errors: { duration: "durationInvalid" } });
  });

  it("computes red flags deterministically before saving", () => {
    const r = validateLogForm(
      { ...emptyForm(), symptoms: ["throat_swelling"], severity: 2 },
      now,
    );
    expect(r.ok && r.episode.red_flag_rules).toEqual([
      "throat_tongue_swelling",
    ]);
  });
});

describe("parseLocalDateTime", () => {
  it("rejects impossible dates", () => {
    expect(parseLocalDateTime("2026-02-30 10:00")).toBeNull();
    expect(parseLocalDateTime("2026-02-28 10:00")).toEqual(
      new Date(2026, 1, 28, 10, 0),
    );
  });
});
