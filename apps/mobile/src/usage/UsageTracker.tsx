import type { UsageProps } from "core";
import { usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { track, usage } from "./index";

type Screen = UsageProps<"screen_view">["screen"];

const SCREENS: Record<string, Screen> = {
  "/log": "today",
  "/timeline": "history",
  "/trends": "analysis",
  "/trigger": "trigger_detail",
  "/report": "report",
  "/paywall": "paywall",
  "/settings": "profile",
  "/about-analysis": "about_analysis",
};
/** Only the page, never an entry's id or any other part of the address. */
export const screenOf = (path: string): Screen =>
  path.startsWith("/profile/")
    ? "profile"
    : Object.hasOwn(SCREENS, path)
      ? (SCREENS[path] ?? "other")
      : "other";

export const timeBucket = (ms: number): UsageProps<"screen_time">["time"] =>
  ms < 5_000
    ? "under_5s"
    : ms < 30_000
      ? "5_to_30s"
      : ms < 120_000
        ? "30s_to_2m"
        : "over_2m";

/** Coming back after this long counts as opening the app again. */
const NEW_VISIT_MS = 30 * 60_000;

/** Logs app opens, pages and rough time per page, and sends counts when the app is left. */
export function UsageTracker() {
  const screen = screenOf(usePathname());
  const shown = useRef<{ screen: Screen; since: number } | null>(null);
  const hiddenAt = useRef<number | null>(null);

  useEffect(() => {
    const before = shown.current;
    if (before?.screen === screen) return;
    if (before)
      track("screen_time", {
        screen: before.screen,
        time: timeBucket(Date.now() - before.since),
      });
    track("screen_view", { screen, from: before?.screen ?? "none" });
    shown.current = { screen, since: Date.now() };
  }, [screen]);

  useEffect(() => {
    track("app_open", {});
    void usage().flush();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background" && hiddenAt.current === null) {
        hiddenAt.current = Date.now();
        if (shown.current)
          track("screen_time", {
            screen: shown.current.screen,
            time: timeBucket(Date.now() - shown.current.since),
          });
        void usage().flush();
      }
      if (state === "active" && hiddenAt.current !== null) {
        if (Date.now() - hiddenAt.current > NEW_VISIT_MS) track("app_open", {});
        hiddenAt.current = null;
        if (shown.current) shown.current.since = Date.now();
      }
    });
    return () => {
      subscription.remove();
    };
  }, []);

  return null;
}
