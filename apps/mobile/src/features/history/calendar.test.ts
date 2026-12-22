import {
  addDays,
  addMonths,
  dayKeyIn,
  dayLevel,
  entriesByDay,
  monthGrid,
  weekOf,
} from "./calendar";
import type { StoredEpisode } from "../../backend";
import type { CheckIn } from "core";

const episode = (started_at: string, timezone: string, severity = 1) =>
  ({ id: started_at, started_at, timezone, severity }) as StoredEpisode;
const fine = (checked_at: string) =>
  ({ id: checked_at, checked_at, timezone: "UTC" }) as CheckIn;

describe("history calendar", () => {
  it("puts an instant on the day it was where it was logged", () => {
    const late = "2026-04-13T22:30:00.000Z";
    expect(dayKeyIn(late, "Europe/Vienna")).toBe("2026-04-14");
    expect(dayKeyIn(late, "UTC")).toBe("2026-04-13");
    expect(dayKeyIn(late, "America/New_York")).toBe("2026-04-13");
  });

  it("falls back to the device's zone for an unknown zone name", () => {
    expect(dayKeyIn("2026-04-13T12:00:00.000Z", "Not/AZone")).toMatch(
      /^2026-04-1[34]$/,
    );
  });

  it("weeks start on Monday, also across a year and a clock change", () => {
    expect(weekOf("2026-01-01")).toEqual([
      "2025-12-29",
      "2025-12-30",
      "2025-12-31",
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
      "2026-01-04",
    ]);
    expect(weekOf("2026-03-29")[6]).toBe("2026-03-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
  });

  it("lays a month out in whole weeks", () => {
    const april = monthGrid("2026-04-14");
    expect(april).toHaveLength(5);
    expect(april[0]).toEqual([
      null,
      null,
      "2026-04-01",
      "2026-04-02",
      "2026-04-03",
      "2026-04-04",
      "2026-04-05",
    ]);
    expect(april.flat().filter((d) => d !== null)).toHaveLength(30);
    // February 2027 starts on a Monday and has exactly four weeks.
    expect(monthGrid("2027-02-10")).toHaveLength(4);
  });

  it("steps by month from any day, never skipping a short one", () => {
    expect(addMonths("2026-03-31", -1)).toBe("2026-02-01");
    expect(addMonths("2026-12-05", 1)).toBe("2027-01-01");
  });

  it("groups by the entry's own time zone, newest first, strongest level wins", () => {
    const days = entriesByDay(
      [
        episode("2026-04-13T22:30:00.000Z", "Europe/Vienna", 1),
        episode("2026-04-14T09:00:00.000Z", "Europe/Vienna", 3),
        episode("2026-04-13T22:30:00.000Z", "America/New_York", 2),
      ],
      [fine("2026-04-14T12:00:00.000Z"), fine("2026-04-10T12:00:00.000Z")],
    );
    expect(days.get("2026-04-14")?.map((e) => e.at)).toEqual([
      "2026-04-14T12:00:00.000Z",
      "2026-04-14T09:00:00.000Z",
      "2026-04-13T22:30:00.000Z",
    ]);
    expect(dayLevel(days.get("2026-04-14"))).toBe(3);
    expect(dayLevel(days.get("2026-04-13"))).toBe(2);
    expect(dayLevel(days.get("2026-04-10"))).toBe(0);
    expect(dayLevel(days.get("2026-04-11"))).toBeNull();
  });
});
