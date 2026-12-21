/** Bars grow from 0 once, on first view (DESIGN-SYSTEM.md §5). */
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Platform } from "react-native";
import { useReducedMotion } from "./motion";

export const BAR_STAGGER_MS = 40;
export const BAR_GROW_MS = 320;

/** One 0-to-1 progress value per bar. Later data changes do not replay the animation. */
export function useGrow(count: number): Animated.Value[] {
  const reduced = useReducedMotion();
  const [values] = useState(() =>
    Array.from({ length: count }, () => new Animated.Value(reduced ? 1 : 0)),
  );
  const [state] = useState(() => ({ started: false }));
  useEffect(() => {
    const finish = () => {
      values.forEach((v) => {
        v.stopAnimation();
        v.setValue(1);
      });
    };
    if (reduced) {
      state.started = true;
      finish();
      return undefined;
    }
    if (state.started) return undefined;
    let active = true;
    const web = Platform.OS === "web";
    // On native the hook above starts as false until the system answers, so ask first.
    const ask = web
      ? Promise.resolve(false)
      : AccessibilityInfo.isReduceMotionEnabled();
    ask
      .then((still) => {
        if (!active) return;
        state.started = true;
        if (still) {
          finish();
          return;
        }
        Animated.stagger(
          BAR_STAGGER_MS,
          values.map((v) =>
            Animated.timing(v, {
              toValue: 1,
              duration: BAR_GROW_MS,
              useNativeDriver: !web,
            }),
          ),
        ).start();
      })
      .catch(finish);
    return () => {
      active = false;
    };
  }, [reduced, state, values]);
  return values;
}
