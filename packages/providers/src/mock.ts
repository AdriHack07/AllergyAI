import { ContextSnapshot, err, ok, type Result } from "core";
import { z } from "zod";
import cities from "../../../fixtures/providers/mock/cities.json" with { type: "json" };
import { validateRequest } from "./request.js";
import type {
  ContextRequest,
  ProviderError,
  WeatherProvider,
} from "./types.js";

/** Error modes for tests and previews (AAI-006). */
export type MockMode =
  | "ok"
  | "timeout"
  | "rate_limited"
  | "server_error"
  | "malformed"
  | "no_pollen_coverage";

const CityFixture = z.object({
  id: z.string(),
  name: z.string(),
  country: z.string(),
  lat: z.number(),
  lon: z.number(),
  pollen_coverage: z.boolean(),
  aliases: z.array(z.string()).default([]),
  context: z.record(z.string(), z.unknown()),
});
const Fixtures = z.object({
  attribution: z.string(),
  cities: z.array(CityFixture).min(1),
});

const fixtures = Fixtures.parse(cities);
export const MOCK_CITY_FIXTURES = fixtures.cities;
export const MOCK_CITIES = fixtures.cities.map(
  ({ id, name, country, lat, lon }) => ({ id, name, country, lat, lon }),
);

/** Squared-degree distance is enough to pick the nearest fixture city. */
function nearestCity(lat: number, lon: number) {
  let best = fixtures.cities[0];
  let bestD = Infinity;
  for (const c of fixtures.cities) {
    const d = (c.lat - lat) ** 2 + (c.lon - lon) ** 2;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

export interface MockProviderOptions {
  mode?: MockMode;
  /** Time a fetch "takes"; 0 in tests. */
  latencyMs?: number;
}

/**
 * Deterministic provider driven by fixtures/providers/mock/cities.json.
 * Returns the nearest fixture city's context; never touches the network and never throws.
 */
export function createMockProvider(
  options: MockProviderOptions = {},
): WeatherProvider {
  const { mode = "ok", latencyMs = 0 } = options;
  const wait = () =>
    latencyMs > 0
      ? new Promise<void>((r) => setTimeout(r, latencyMs))
      : Promise.resolve();

  const respond = (
    request: ContextRequest,
  ): Result<ContextSnapshot, ProviderError> => {
    const invalid = validateRequest(request);
    if (invalid) return err(invalid);
    switch (mode) {
      case "timeout":
        return err({ kind: "timeout" });
      case "rate_limited":
        return err({ kind: "rate_limited", retryAfterSeconds: 30 });
      case "server_error":
        return err({ kind: "server_error", status: 503 });
      default:
        break;
    }
    const city = nearestCity(request.lat, request.lon);
    if (!city) return err({ kind: "malformed_response" });
    const covered = city.pollen_coverage && mode !== "no_pollen_coverage";
    const body: unknown =
      mode === "malformed"
        ? { status: "ok", temperature_c: "warm" }
        : {
            status: "ok",
            ...city.context,
            pollen_grains_m3: covered ? city.context.pollen_grains_m3 : null,
            pollen_status: covered ? "ok" : "out_of_coverage",
            source: "mock",
            attribution: fixtures.attribution,
            fetched_at: request.at,
            provider_version: "mock-1",
          };
    const parsed = ContextSnapshot.safeParse(body);
    return parsed.success
      ? ok(parsed.data)
      : err({ kind: "malformed_response" });
  };

  return {
    name: "mock",
    async getContext(request) {
      await wait();
      return respond(request);
    },
  };
}
