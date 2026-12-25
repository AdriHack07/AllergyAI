import { useEffect } from "react";

const listeners = new Set<() => void>();

export function announceImport(): void {
  for (const listener of listeners) listener();
}

/** Reloads a screen that is already open when entries from the widget were stored. */
export function useWidgetImport(reload: () => Promise<void>): void {
  useEffect(() => {
    const listener = () => void reload();
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [reload]);
}
