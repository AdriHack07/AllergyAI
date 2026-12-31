import type { WidgetBridge } from "./types";

/** Only iOS has the widget (bridge.ios.ts); elsewhere there is nothing to sync. */
export function createWidgetBridge(): WidgetBridge | null {
  return null;
}
