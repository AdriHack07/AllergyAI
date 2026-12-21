/** Motion and haptics (DESIGN-SYSTEM.md §5). With Reduce Motion on, render final states only. */
import {
  ImpactFeedbackStyle,
  impactAsync,
  NotificationFeedbackType,
  notificationAsync,
  selectionAsync,
} from "expo-haptics";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Platform } from "react-native";

export const springs = {
  press: { tension: 300, friction: 20 },
  pop: { tension: 300, friction: 12 },
} as const;

export const PRESS_SCALE = 0.97;
export const POP_FROM = 0.6;

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";

const isWeb = () => Platform.OS === "web";

function webQuery(): MediaQueryList | undefined {
  // React Native defines `window` but no `matchMedia`.
  if (!isWeb() || typeof window === "undefined") return undefined;
  if (typeof window.matchMedia !== "function") return undefined;
  return window.matchMedia(REDUCE_QUERY);
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => webQuery()?.matches ?? false);
  useEffect(() => {
    if (isWeb()) {
      const query = webQuery();
      if (!query) return undefined;
      const onChange = () => {
        setReduced(query.matches);
      };
      query.addEventListener("change", onChange);
      return () => {
        query.removeEventListener("change", onChange);
      };
    }
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setReduced(value);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

function spring(
  value: Animated.Value,
  toValue: number,
  config: { tension: number; friction: number },
): void {
  Animated.spring(value, {
    ...config,
    toValue,
    useNativeDriver: !isWeb(),
  }).start();
}

/** Scale to 0.97 while pressed, spring back on release. */
export function usePressScale() {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const to = useCallback(
    (target: number) => {
      if (reduced) {
        scale.stopAnimation();
        scale.setValue(1);
      } else {
        spring(scale, target, springs.press);
      }
    },
    [reduced, scale],
  );
  const onPressIn = useCallback(() => {
    to(PRESS_SCALE);
  }, [to]);
  const onPressOut = useCallback(() => {
    to(1);
  }, [to]);
  return { scale, onPressIn, onPressOut };
}

/** A scale that pops from 0.6 to 1 when `active` turns on (not on first mount). */
export function usePop(active: boolean): Animated.Value {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const wasActive = useRef(active);
  useEffect(() => {
    const turnedOn = active && !wasActive.current;
    wasActive.current = active;
    if (reduced || !active) {
      scale.stopAnimation();
      scale.setValue(1);
    } else if (turnedOn) {
      scale.setValue(POP_FROM);
      spring(scale, 1, springs.pop);
    }
  }, [active, reduced, scale]);
  return scale;
}

/** Haptics are decoration: no-op on web, and failures are ignored. */
function fire(run: () => Promise<void>): void {
  if (isWeb()) return;
  try {
    run().catch(() => undefined);
  } catch {
    // No haptics engine on this device.
  }
}

export const haptics = {
  selection: () => {
    fire(() => selectionAsync());
  },
  light: () => {
    fire(() => impactAsync(ImpactFeedbackStyle.Light));
  },
  success: () => {
    fire(() => notificationAsync(NotificationFeedbackType.Success));
  },
};
