import { Platform, type ViewStyle } from "react-native";

/** Keyboard focus outline (web). A tap or click also focuses, but shows no ring. */
export function focusRing(color: string): ViewStyle | undefined {
  if (
    Platform.OS === "web" &&
    typeof document !== "undefined" &&
    document.activeElement?.matches(":focus-visible") === false
  )
    return undefined;
  return { outlineWidth: 3, outlineColor: color, outlineStyle: "solid" };
}
