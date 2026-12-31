import { useEffect, useState } from "react";
import { isOnDevice, useBackend } from "../../backend";
import { checkInStore } from "../../checkins/store";
import { entriesByDay, type Entry } from "../history/calendar";

/** Everything logged, by day; null until read, or if it can't be. `version` reads it again. */
export function useDays(version: number): Map<string, Entry[]> | null {
  const backend = useBackend();
  const [days, setDays] = useState<Map<string, Entry[]> | null>(null);
  useEffect(() => {
    let current = true;
    void Promise.all([
      backend.listEpisodes(),
      isOnDevice(backend.mode) ? checkInStore().list() : null,
    ]).then(([episodes, checkIns]) => {
      if (current && episodes.ok)
        setDays(
          entriesByDay(episodes.value, checkIns?.ok ? checkIns.value : []),
        );
    });
    return () => {
      current = false;
    };
  }, [backend, version]);
  return days;
}
