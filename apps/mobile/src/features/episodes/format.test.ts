import { getCalendars, getLocales } from "expo-localization";
import { createI18n } from "../../i18n";
import {
  dayLabel,
  durationText,
  formatTime,
  localDayKey,
  startText,
  symptomLabel,
} from "./format";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "US" }]),
}));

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

  it("follows the phone's region and its 24-hour switch", () => {
    const at = "2026-01-05T08:41:00.000Z";
    expect(formatTime(at, "en", "UTC")).toMatch(/^8:41\sAM$/);
    jest
      .mocked(getCalendars)
      .mockReturnValue([
        { uses24hourClock: true } as ReturnType<typeof getCalendars>[0],
      ]);
    expect(formatTime(at, "en", "UTC")).toBe("08:41");
    jest.mocked(getLocales).mockReturnValue([
      {
        languageCode: "de",
        regionCode: "AT",
        languageTag: "de-AT",
      } as ReturnType<typeof getLocales>[0],
    ]);
    expect(dayLabel("2026-01-05", "de", now)).toMatchObject({
      text: "Montag, 5. Jänner 2026",
    });
    // The app in English on a German phone keeps the Austrian order.
    expect(dayLabel("2026-01-05", "en", now)).toMatchObject({
      text: "Monday, 5 January 2026",
    });
  });

  it("says the day of a start time only when it was another day", () => {
    expect(startText(new Date(2026, 11, 14, 8, 5), now, "de")).toBe("08:05");
    expect(startText(new Date(2026, 11, 3, 8, 5), now, "de")).toBe(
      "3. Dez., 08:05",
    );
  });

  it("gives long durations in hours", () => {
    const { t } = createI18n("en");
    expect([45, 60, 90, 540, 1500].map((min) => durationText(min, t))).toEqual([
      "45 min",
      "1 h",
      "1 h 30 min",
      "9 h",
      "25 h",
    ]);
  });
});
