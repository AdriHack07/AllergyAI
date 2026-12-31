import { rowToEpisode } from "./supabase";

const row = (lat: number | null, reason: string) => ({
  id: "7f3c1e9a-1b2d-4c5e-8f90-123456789abc",
  context_snapshots: { variables: { status: "unavailable", reason } },
  started_at: "2026-04-14T07:30:00.000Z",
  timezone: "Europe/Vienna",
  duration_minutes: null,
  severity: 1,
  onset_to_peak_minutes: null,
  location_lat: lat,
  location_lon: lat === null ? null : 16.37,
  location_source: lat === null ? null : "manual_place",
  notes: "",
  red_flag: false,
  created_at: "2026-04-14T07:31:00.000Z",
  updated_at: "2026-04-14T07:31:00.000Z",
  episode_symptoms: [{ symptom_code: "sneezing" }],
  episode_exposures: [],
});

describe("stored snapshot of a row", () => {
  it("is ignored without a place, or when it predates the place", () => {
    expect(rowToEpisode(row(null, "no_location"))?.context).toBeNull();
    expect(rowToEpisode(row(48.21, "no_location"))?.context).toBeNull();
  });

  it("keeps a failed lookup, which is shown and retried", () => {
    expect(
      rowToEpisode(row(48.21, "provider_unavailable"))?.context?.status,
    ).toBe("unavailable");
  });
});
