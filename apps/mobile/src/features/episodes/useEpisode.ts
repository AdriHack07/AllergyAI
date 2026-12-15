import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  useBackend,
  type BackendError,
  type StoredEpisode,
} from "../../backend";

export type EpisodeState =
  | { kind: "loading" }
  | { kind: "error"; error: BackendError }
  | { kind: "ready"; episode: StoredEpisode };

/** Loads one episode by id and reloads whenever the screen gains focus. */
export function useEpisode(id: string | undefined): {
  state: EpisodeState;
  reload: () => void;
} {
  const backend = useBackend();
  const [state, setState] = useState<EpisodeState>({ kind: "loading" });
  const reload = useCallback(() => {
    if (!id) {
      setState({ kind: "error", error: "not_found" });
      return;
    }
    void backend.getEpisode(id).then((r) => {
      setState(
        r.ok
          ? { kind: "ready", episode: r.value }
          : { kind: "error", error: r.error },
      );
    });
  }, [backend, id]);
  useFocusEffect(reload);
  return { state, reload };
}
