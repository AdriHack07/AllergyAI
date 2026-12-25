import { AccessibilityInfo } from "react-native";

/** Popups close at once, as with Reduce Motion on, so a test need not wait for them. */
export function reduceMotion(): void {
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(true);
}
