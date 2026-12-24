import { AppState, type AppStateStatus } from "react-native";
import { act } from "expo-router/testing-library";

/** Call before rendering; the returned function sends the app away and back. */
export function watchAppState(): () => Promise<void> {
  const listeners = new Set<(state: AppStateStatus) => void>();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    const run = listener as (state: AppStateStatus) => void;
    listeners.add(run);
    return { remove: () => listeners.delete(run) };
  });
  return () =>
    act(async () => {
      for (const state of ["background", "active"] as const)
        for (const listener of [...listeners]) listener(state);
      await Promise.resolve();
    });
}
