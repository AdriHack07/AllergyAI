import { useSyncExternalStore } from "react";
import { useColorScheme } from "react-native";
import { themes, type Theme } from "./tokens";

const subscribe = () => () => undefined;

/**
 * The theme for the system colour scheme; light when the system states none.
 * The web build is prerendered light, so hydration renders light first and then
 * switches: React would otherwise keep the light class names on a dark device.
 */
export function useTheme(): Theme {
  const scheme = useColorScheme();
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return themes[hydrated && scheme === "dark" ? "dark" : "light"];
}
