import { err, ok, roundLocation, type Result, type RoundedCoords } from "core";
import {
  createMockPlaceSearch,
  createOpenMeteoPlaceSearch,
  createProxyPlaceSearch,
  type PlaceSearch,
} from "providers";
import { weatherUrl } from "../../backend/provider";
import { deviceGeolocation } from "./geolocation";

export type LocateError = "denied" | "unavailable";
export type Locate = () => Promise<Result<RoundedCoords, LocateError>>;

/**
 * Asks for the current position once, when the user taps "Use my location", and
 * rounds it to 2 dp immediately: raw coordinates never leave this function.
 * Web uses the browser API; iOS and Android use expo-location.
 */
export const locateDevice: Locate = () => {
  const geo = deviceGeolocation();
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

/**
 * City search: fixtures in the demo (EXPO_PUBLIC_PROVIDERS=mock); otherwise our weather
 * function when it is set, or Open-Meteo Geocoding.
 */
export function defaultPlaceSearch(language = "en"): PlaceSearch {
  const providers = process.env.EXPO_PUBLIC_PROVIDERS as string | undefined;
  if (providers === "mock") return createMockPlaceSearch();
  const url = weatherUrl();
  return url
    ? createProxyPlaceSearch({ url, language })
    : createOpenMeteoPlaceSearch({ language });
}
