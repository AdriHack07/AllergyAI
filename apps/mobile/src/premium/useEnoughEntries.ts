import { fineDaysOf } from "core";
import { useEffect, useState } from "react";
import { isOnDevice, useBackend } from "../backend";
import { checkInStore } from "../checkins/store";
import { useConsent } from "../consent";
import { dayKeyIn } from "../features/history/calendar";
import { MIN_EPISODES, MIN_FINE_DAYS } from "./config";

/**
 * Whether there is enough to compare. A single report isn't sold before that, because it
 * could only say "not enough evidence". Entries are read only with health-data consent.
 */
export function useEnoughEntries(): boolean {
  const backend = useBackend();
  const { state } = useConsent();
  const consented = state.status === "ready" && state.active.has("health_data");
  const [enough, setEnough] = useState(false);
  useEffect(() => {
    if (!consented || !isOnDevice(backend.mode)) return;
    let stopped = false;
    void Promise.all([backend.listEpisodes(), checkInStore().list()]).then(
      ([episodes, fineDays]) => {
        if (stopped) return;
        setEnough(
          episodes.ok &&
            fineDays.ok &&
            episodes.value.length >= MIN_EPISODES &&
            fineDaysOf(episodes.value, fineDays.value, dayKeyIn).size >=
              MIN_FINE_DAYS,
        );
      },
    );
    return () => {
      stopped = true;
    };
  }, [backend, consented]);
  return consented && enough;
}
