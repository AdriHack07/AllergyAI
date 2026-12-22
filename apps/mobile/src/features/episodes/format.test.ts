import { dayLabel, formatTime, localDayKey, symptomLabel } from "./format";

describe("episode formatting", () => {
  const now = new Date(2026, 11, 14, 18, 0);
  it("labels today, yesterday and older dates", () => {
    expect(dayLabel(localDayKey(now), "en", now)).toEqual({ kind: "today" });
    expect(dayLabel("2026-12-13", "de", now)).toEqual({ kind: "yesterday" });
    expect(dayLabel("2026-12-01", "en", now)).toEqual({
      kind: "date",
      text: "Tuesday, December 1, 2026",
    });
  });

  it("labels symptoms in the UI language", () => {
    expect(symptomLabel("itchy_eyes", "de")).toBe("Juckende Augen");
  });

  it("shows the time where the entry was logged", () => {
    const at = "2026-04-13T22:30:00.000Z";
    expect(formatTime(at, "de", "Europe/Vienna")).toBe("00:30");
    expect(formatTime(at, "de", "UTC")).toBe("22:30");
    expect(formatTime(at, "de", "Not/AZone")).toMatch(/^\d{2}:\d{2}$/);
  });
});
