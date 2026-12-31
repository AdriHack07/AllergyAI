import type { StoredEpisode } from "../../backend";
import { entriesByDay } from "../history/calendar";
import { firstDaysOf, lookBack } from "./firstDays";

const sick = (at: string, severity: number, symptoms: string[]) =>
  ({
    started_at: at,
    timezone: "Europe/Vienna",
    severity,
    symptoms,
  }) as unknown as StoredEpisode;
const fine = (at: string) => ({
  id: at,
  checked_at: at,
  timezone: "Europe/Vienna",
  exposures: [],
  location: null,
  context: null,
});

describe("first five days (AAI-192)", () => {
  const days = entriesByDay(
    [
      sick("2026-05-01T08:00:00Z", 1, ["cough"]),
      sick("2026-05-01T12:00:00Z", 3, ["cough"]),
      sick("2026-05-04T08:00:00Z", 2, ["sneezing", "cough"]),
      sick("2026-05-05T08:00:00Z", 2, ["sneezing"]),
      sick("2026-05-20T08:00:00Z", 2, ["sneezing"]),
      sick("2026-05-21T08:00:00Z", 2, ["sneezing"]),
    ],
    [fine("2026-05-04T17:00:00Z"), fine("2026-05-10T17:00:00Z")],
  );

  it("takes the first five days with an entry, gaps or not, each at its worst", () => {
    expect(firstDaysOf(days)).toEqual([
      { key: "2026-05-01", level: 3 },
      { key: "2026-05-04", level: 2 },
      { key: "2026-05-05", level: 2 },
      { key: "2026-05-10", level: 0 },
      { key: "2026-05-20", level: 2 },
    ]);
  });

  it("counts days, not entries, and leaves later days out", () => {
    expect(lookBack(days)).toEqual({
      fine: 1,
      symptoms: 4,
      most: { code: "sneezing", days: 3 },
    });
  });

  it("names no symptom when every day was fine", () => {
    expect(lookBack(entriesByDay([], [fine("2026-05-01T17:00:00Z")]))).toEqual({
      fine: 1,
      symptoms: 0,
      most: null,
    });
  });
});
