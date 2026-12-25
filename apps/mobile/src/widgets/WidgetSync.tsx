import { useEffect, useMemo, useRef } from "react";
import { AppState } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth";
import { useBackend } from "../backend";
import { browserStore } from "../backend/mock";
import { checkInStore } from "../checkins/store";
import { useConsent } from "../consent";
import { usePreferences } from "../profile";
import { track } from "../usage";
import { createWidgetBridge } from "./bridge";
import { announceImport } from "./imported";
import { syncWidget } from "./sync";
import type { WidgetBridge } from "./types";

/**
 * Keeps the Home Screen widget and the app in step: when the app opens, comes to the front
 * or goes to the back, and when consent, language or home change. Renders nothing.
 */
export function WidgetSync({ bridge }: { bridge?: WidgetBridge | null }) {
  const active = useMemo(
    () => (bridge === undefined ? createWidgetBridge() : bridge),
    [bridge],
  );
  const { t } = useTranslation();
  const backend = useBackend();
  const { state: auth } = useAuth();
  const { state: consent } = useConsent();
  const { profile } = usePreferences();
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const known =
    auth.status === "signedIn"
      ? consent.status === "ready"
      : auth.status === "signedOut";
  const allowed =
    auth.status === "signedIn" &&
    consent.status === "ready" &&
    consent.active.has("health_data");
  const { home, locale } = profile;

  useEffect(() => {
    if (!active || !known) return;
    const run = () => {
      // One at a time, so a log is never stored by two runs.
      queue.current = queue.current
        .then(() =>
          syncWidget({
            bridge: active,
            backend,
            checkIns: checkInStore(),
            store: browserStore(),
            allowed,
            profile: { home, locale },
            labels: {
              title: t("log.title"),
              what: t("log.what"),
              other: t("log.other"),
              saved: t("log.savedTitle"),
              fine: t("today.fineTitle"),
              again: t("widget.again"),
              setup: t("widget.setup"),
              levels: [
                t("log.severityLevel.0"),
                t("log.severityLevel.1"),
                t("log.severityLevel.2"),
                t("log.severityLevel.3"),
              ],
            },
          }),
        )
        .then((stored) => {
          for (let i = 0; i < stored; i += 1) track("entry_saved", {});
          if (stored > 0) announceImport();
        })
        // The widget is an extra: a failure must never reach the app. The next run retries.
        .catch(() => undefined);
    };
    run();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" || state === "background") run();
    });
    return () => {
      subscription.remove();
    };
  }, [active, known, allowed, backend, home, locale, t]);
  return null;
}
