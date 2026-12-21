import { useColorScheme } from "react-native";
import { themes, type Theme } from "./tokens";

/** The theme for the system colour scheme; light when the system states none. */
export function useTheme(): Theme {
  return themes[useColorScheme() === "dark" ? "dark" : "light"];
}
