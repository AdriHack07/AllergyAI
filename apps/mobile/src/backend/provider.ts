import {
  createMockProvider,
  createOpenMeteoProvider,
  type WeatherProvider,
} from "providers";
import { buildMode } from "./types";

let current: WeatherProvider | null | undefined;

/**
 * The weather, pollen and air-quality source the app calls itself: fixtures in the demo,
 * Open-Meteo in the on-phone release. With Supabase the server fetches it, so it is null.
 */
export function contextProvider(): WeatherProvider | null {
  if (current === undefined) {
    if (process.env.EXPO_PUBLIC_PROVIDERS === "mock")
      current = createMockProvider({ latencyMs: 300 });
    else
      current =
        buildMode() === "local"
          ? // Saving waits for this, so give up early; retryContext catches up later.
            createOpenMeteoProvider({ timeoutMs: 4000, maxTries: 1 })
          : null;
  }
  return current;
}
