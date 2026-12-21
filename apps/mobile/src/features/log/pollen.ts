import { HIGH_POLLEN, POLLEN_TYPES } from "core";
import { createMockProvider, type WeatherProvider } from "providers";
import { useEffect, useState } from "react";

type PollenType = (typeof POLLEN_TYPES)[number];

let override: WeatherProvider | null | undefined;
let mock: WeatherProvider | null = null;

/**
 * The context provider the app can call itself. With Supabase, context is fetched
 * server-side, so the app has none and the pollen level stays unknown.
 */
function pollenProvider(): WeatherProvider | null {
  if (override !== undefined) return override;
  if (process.env.EXPO_PUBLIC_PROVIDERS !== "mock") return null;
  mock ??= createMockProvider({ latencyMs: 300 });
  return mock;
}

/** Tests only. */
export function setPollenProvider(
  provider: WeatherProvider | null | undefined,
): void {
  override = provider;
}

/**
 * The pollen type furthest above its "high" threshold now at `place`, or null when
 * none is high or nothing is known. `place` must already be rounded to 2 dp.
 */
export function useHighPollen(
  place: { lat: number; lon: number } | null,
): PollenType | null {
  const lat = place?.lat;
  const lon = place?.lon;
  const [found, setFound] = useState<{
    key: string;
    type: PollenType | null;
  } | null>(null);
  const key = `${String(lat)},${String(lon)}`;
  useEffect(() => {
    const provider = pollenProvider();
    if (!provider || lat === undefined || lon === undefined) return undefined;
    let active = true;
    void provider
      .getContext({
        lat,
        lon,
        at: new Date().toISOString(),
        variables: ["pollen"],
      })
      .then((r) => {
        if (!active || !r.ok || r.value.status !== "ok") return;
        const grains = r.value.pollen_grains_m3;
        if (!grains) return;
        const ratio = (t: PollenType) => grains[t] / HIGH_POLLEN[t];
        const [top] = POLLEN_TYPES.filter((t) => ratio(t) >= 1).sort(
          (a, b) => ratio(b) - ratio(a),
        );
        setFound({ key, type: top ?? null });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [lat, lon, key]);
  // A result for an earlier place is not shown for the new one.
  return found?.key === key ? found.type : null;
}
