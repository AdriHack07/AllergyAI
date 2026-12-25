import { roundLocation, type CheckIn, type HomeDays } from "core";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  isOnDevice,
  useBackend,
  type BackendError,
  type StoredEpisode,
} from "../../backend";
import { browserStore } from "../../backend/mock";
import { contextProvider } from "../../backend/provider";
import { checkInStore } from "../../checkins/store";
import { useReturn } from "../../useReturn";
import { usePremium } from "../../premium";
import { usePreferences } from "../../profile";
import { deviceTimezone } from "../log/form";
import { loadHomeDays } from "./homeDays";
import { entriesWithDays } from "./withDays";
import { useWidgetImport } from "../../widgets/imported";

export type EntriesState =
  | { kind: "loading" }
  | { kind: "error"; error: BackendError }
  | {
      kind: "ready";
      episodes: StoredEpisode[];
      checkIns: CheckIn[];
      /** The air at home on each day, once known (AAI-151). */
      homeDays: HomeDays | null;
      /** "Now" for what is counted: a tab stays open while more is logged. */
      readAt: Date;
    };

/** What the person says they react to, for `analyse` (AAI-170). */
export const useKnownAllergies = (): readonly string[] =>
  usePreferences().profile.knownAllergies ?? [];

/** Looks up the air at home; null without a home, a source or an answer. */
export function useHomeDays(): () => Promise<HomeDays | null> {
  const { profile } = usePreferences();
  const { home } = profile;
  return useCallback(
    () =>
      home
        ? loadHomeDays({
            home: roundLocation(home),
            timezone: deviceTimezone(),
            now: new Date(),
            provider: contextProvider(),
            store: browserStore(),
          })
        : Promise.resolve(null),
    [home],
  );
}

/**
 * Episodes and check-ins, read again each time the screen or the app comes into view and
 * when the weather of an entry has arrived.
 */
export function useEntries(): {
  state: EntriesState;
  reload: () => Promise<void>;
} {
  const backend = useBackend();
  const [state, setState] = useState<EntriesState>({ kind: "loading" });
  // Only the paid analysis looks at the air, so nothing is asked for without it.
  const paid = usePremium().status === "unlocked";
  const homeDays = useHomeDays();
  const reload = useCallback(async () => {
    const [episodes, checkIns] = await Promise.all([
      backend.listEpisodes(),
      // Check-ins exist in the demo build only until the table does (AAI-044).
      isOnDevice(backend.mode) ? checkInStore().list() : null,
    ]);
    if (!episodes.ok) {
      setState({ kind: "error", error: episodes.error });
      return;
    }
    const entries = {
      episodes: episodes.value,
      checkIns: checkIns?.ok ? checkIns.value : [],
    };
    const known = paid && episodes.value.length > 0 ? await homeDays() : null;
    setState({
      kind: "ready",
      ...entriesWithDays(entries, known),
      readAt: new Date(),
    });
  }, [backend, paid, homeDays]);
  useFocusEffect(
    useCallback(() => {
      void reload();
      const changed = () => void reload();
      const stop = [
        backend.onContextChange?.(changed),
        isOnDevice(backend.mode)
          ? checkInStore().onContextChange?.(changed)
          : undefined,
      ];
      return () => {
        for (const end of stop) end?.();
      };
    }, [backend, reload]),
  );
  useReturn(() => void reload());
  useWidgetImport(reload);
  return { state, reload };
}
