import {
  createMockProvider,
  createOpenMeteoProvider,
  createProxyProvider,
  type WeatherProvider,
} from "providers";
import { buildMode } from "./types";

let current: WeatherProvider | null | undefined;

/**
 * Our own weather function (AAI-140, D60), which adds the paid Open-Meteo key. Store builds
 * always set it (eas.json); without it a development build asks Open-Meteo directly.
 */
export const weatherUrl = (): string | null =>
  // Read in full so that Expo can inline it.
  (process.env.EXPO_PUBLIC_WEATHER_URL as string | undefined)?.trim() || null;

/** The analysis can wait for this, so give up early; retryContext catches up later. */
const TIMEOUT_MS = 4000;

/**
 * The weather, pollen and air-quality source the app calls itself: fixtures in the demo,
 * Open-Meteo in the on-phone release. With Supabase the server fetches it, so it is null.
 */
export function contextProvider(): WeatherProvider | null {
  if (current === undefined) {
    const url = weatherUrl();
    if (process.env.EXPO_PUBLIC_PROVIDERS === "mock")
      current = createMockProvider({ latencyMs: 300 });
    else if (buildMode() !== "local") current = null;
    else
      current = url
        ? createProxyProvider({ url, timeoutMs: TIMEOUT_MS })
        : createOpenMeteoProvider({ timeoutMs: TIMEOUT_MS, maxTries: 2 });
  }
  return current;
}
