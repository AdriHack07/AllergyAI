import type { UsageEventName, UsageProps } from "core";
import Constants from "expo-constants";
import { useState, useSyncExternalStore } from "react";
import { getI18n } from "react-i18next";
import { Platform } from "react-native";
import { createUsage, type Usage, type UsageMode } from "./store";

/**
 * Usage counts and A/B tests (D32, docs/iteration/README.md).
 *
 *   track("paywall_action", { action: "dismissed" });
 *   const layout = useVariant("paywall_layout");
 *
 * Both are safe to call anywhere: without the user's yes nothing is stored or sent, and
 * everyone sees today's design. The events are the fixed list in packages/core/src/usage.ts.
 */
function pickMode(url: string | undefined): UsageMode {
  if ((process.env.EXPO_PUBLIC_BACKEND as string | undefined) === "mock")
    return "demo";
  return url ? "on" : "off";
}

function create(): Usage {
  const url = process.env.EXPO_PUBLIC_USAGE_URL as string | undefined;
  return createUsage({
    mode: pickMode(url),
    url,
    meta: () => ({
      app_version: Constants.expoConfig?.version ?? "0.0.0",
      locale: getI18n().language === "de" ? "de" : "en",
      platform:
        Platform.OS === "ios" || Platform.OS === "android"
          ? Platform.OS
          : "web",
    }),
  });
}

let current: Usage | null = null;
export const usage = (): Usage => (current ??= create());
/** Tests only. */
export function setUsage(next: Usage | null): void {
  current = next;
}

export function track<N extends UsageEventName>(
  name: N,
  props: UsageProps<N>,
): void {
  usage().track(name, props);
}

/** Keeps its value while the screen is open, also if the answer changes meanwhile. */
export function useVariant(id: string): string {
  const [variant] = useState(() => usage().variant(id));
  return variant;
}

export function useUsageChoice() {
  const u = usage();
  return useSyncExternalStore(u.subscribe, u.choice, u.choice);
}

/** Only builds that really send counts ask; the demo shows the page from Settings. */
export const shouldAskUsage = (): boolean =>
  usage().mode === "on" && usage().choice() === "unset";
