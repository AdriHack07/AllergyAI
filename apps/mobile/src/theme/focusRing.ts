import type { ViewStyle } from "react-native";

/** Keyboard focus outline (web). */
export function focusRing(color: string): ViewStyle {
  return { outlineWidth: 3, outlineColor: color, outlineStyle: "solid" };
}
