import type { CheckIn } from "core";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  isOnDevice,
  useBackend,
  type BackendError,
  type StoredEpisode,
} from "../../backend";
import { checkInStore } from "../../checkins/store";
import { useReturn } from "../../useReturn";

export type EntriesState =
  | { kind: "loading" }
  | { kind: "error"; error: BackendError }
  | {
      kind: "ready";
      episodes: StoredEpisode[];
      checkIns: CheckIn[];
      /** "Now" for what is counted: a tab stays open while more is logged. */
      readAt: Date;
    };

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
  const reload = useCallback(async () => {
    const [episodes, checkIns] = await Promise.all([
      backend.listEpisodes(),
      // Check-ins exist in the demo build only until the table does (AAI-044).
      isOnDevice(backend.mode) ? checkInStore().list() : null,
    ]);
    setState(
      episodes.ok
        ? {
            kind: "ready",
            episodes: episodes.value,
            checkIns: checkIns?.ok ? checkIns.value : [],
            readAt: new Date(),
          }
        : { kind: "error", error: episodes.error },
    );
  }, [backend]);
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
  return { state, reload };
}
