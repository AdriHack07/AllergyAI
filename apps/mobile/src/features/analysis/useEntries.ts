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
import { useWidgetImport } from "../../widgets/imported";

export type EntriesState =
  | { kind: "loading" }
  | { kind: "error"; error: BackendError }
  | { kind: "ready"; episodes: StoredEpisode[]; checkIns: CheckIn[] };

/** Episodes and check-ins, read again each time the screen comes into view. */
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
          }
        : { kind: "error", error: episodes.error },
    );
  }, [backend]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  useWidgetImport(reload);
  return { state, reload };
}
