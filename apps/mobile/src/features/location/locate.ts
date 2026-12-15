import { err, ok, roundLocation, type Result, type RoundedCoords } from "core";
import { createMockPlaceSearch, type Place, type PlaceSearch } from "providers";

export type LocateError = "denied" | "unavailable";
export type Locate = () => Promise<Result<RoundedCoords, LocateError>>;

interface GeoPosition {
  coords: { latitude: number; longitude: number };
}
interface Geolocation {
  getCurrentPosition(
    ok: (p: GeoPosition) => void,
    fail: (e: { code: number }) => void,
    options?: {
      enableHighAccuracy?: boolean;
      timeout?: number;
      maximumAge?: number;
    },
  ): void;
}

/**
 * Asks for the current position once, when the user taps "Use my location", and
 * rounds it to 2 dp immediately: raw coordinates never leave this function.
 * Web uses the browser API; native location (expo-location) comes with the native build.
 */
export const locateDevice: Locate = () => {
  const geo = (globalThis as { navigator?: { geolocation?: Geolocation } })
    .navigator?.geolocation;
  if (!geo) return Promise.resolve(err("unavailable"));
  return new Promise((resolve) => {
    geo.getCurrentPosition(
      (p) => {
        resolve(
          ok(
            roundLocation({ lat: p.coords.latitude, lon: p.coords.longitude }),
          ),
        );
      },
      (e) => {
        resolve(err(e.code === 1 ? "denied" : "unavailable"));
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
    );
  });
};

/** City search: fixtures in the demo (EXPO_PUBLIC_PROVIDERS=mock); Open-Meteo Geocoding with AAI-007. */
export function defaultPlaceSearch(): PlaceSearch {
  const providers = process.env.EXPO_PUBLIC_PROVIDERS as string | undefined;
  if (providers === "mock") return createMockPlaceSearch();
  return { search: () => Promise.resolve<Place[]>([]) };
}
