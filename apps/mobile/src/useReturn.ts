import { useEffect, useRef } from "react";
import { AppState } from "react-native";

/** Runs `onReturn` when the person comes back to the app from somewhere else. */
export function useReturn(onReturn: () => void): void {
  const latest = useRef(onReturn);
  useEffect(() => {
    latest.current = onReturn;
  }, [onReturn]);
  useEffect(() => {
    // iOS passes through "inactive" for a notification or Control Center; only a real
    // trip to the background counts.
    let away = AppState.currentState === "background";
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") away = true;
      else if (state === "active" && away) {
        away = false;
        latest.current();
      }
    });
    return () => {
      subscription.remove();
    };
  }, []);
}
