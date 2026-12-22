import { Platform } from "react-native";
import * as Location from "expo-location";

export interface GeoPosition {
  coords: { latitude: number; longitude: number };
}

/** The part of the browser Geolocation API the app uses. */
export interface Geolocation {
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

const DENIED = 1;
const UNAVAILABLE = 2;
const TIMEOUT = 3;

/** iOS and Android: asks once, while the app is open, at about 1 km accuracy. */
export const nativeGeolocation: Geolocation = {
  getCurrentPosition(ok, fail, options) {
    let settled = false;
    const finish = (run: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      run();
    };
    const failWith = (code: number) => {
      finish(() => {
        fail({ code });
      });
    };
    // The permission dialog can stay open for long, so the clock starts after it.
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      try {
        const { granted } = await Location.requestForegroundPermissionsAsync();
        if (!granted) {
          failWith(DENIED);
          return;
        }
        timer = setTimeout(() => {
          failWith(TIMEOUT);
        }, options?.timeout ?? 10_000);
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Low,
        });
        finish(() => {
          ok(position);
        });
      } catch {
        failWith(UNAVAILABLE);
      }
    })();
  },
};

export function deviceGeolocation(): Geolocation | undefined {
  if (Platform.OS !== "web") return nativeGeolocation;
  return (globalThis as { navigator?: { geolocation?: Geolocation } }).navigator
    ?.geolocation;
}
