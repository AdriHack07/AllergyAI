import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import { springs, useReducedMotion } from "../theme/motion";
import { illustration } from "../theme/tokens";
import { useTheme } from "../theme/useTheme";
import type { Level } from "./Face";

const FACE: Record<Level, string> = {
  0: "M84 67c2-5 8-5 10 0M106 67c2-5 8-5 10 0M87 80c5 9 21 9 26 0",
  1: "M89 66v3M111 66v3M90 84h20",
  2: "M82 65l10-5M118 65l-10-5M89 71v1M111 71v1M88 87c4-5 8 3 12-1s8 3 12-1",
  3: "M82 67c3 4 8 4 11 0M107 67c3 4 8 4 11 0M89 90c4-8 18-8 22 0",
};
/** Petals shrink and turn, and the head hangs lower, the worse it gets. */
const PETALS = [
  { scale: 1.1, turn: 12 },
  { scale: 0.97, turn: 0 },
  { scale: 0.88, turn: -10 },
  { scale: 0.78, turn: -20 },
] as const;
const HEAD_TILT = [0, 2, 7, 14] as const;
const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const easeInOut = Easing.bezier(0.45, 0, 0.55, 1);
const nativeDriver = Platform.OS !== "web";

/** Mirrors how the person feels. Decorative; the title says it in words. */
export function Flower({ level }: { level: Level }) {
  const { colors, severity, scheme } = useTheme();
  const reduced = useReducedMotion();
  const [sway] = useState(() => new Animated.Value(0));
  const [bounce] = useState(() => new Animated.Value(1));
  const last = useRef(level);

  useEffect(() => {
    if (reduced) {
      sway.setValue(0);
      return undefined;
    }
    const to = (toValue: number) =>
      Animated.timing(sway, {
        toValue,
        duration: 2500,
        easing: easeInOut,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      });
    const loop = Animated.loop(Animated.sequence([to(1), to(-1), to(0)]));
    loop.start();
    return () => {
      loop.stop();
    };
  }, [reduced, sway]);

  useEffect(() => {
    if (last.current === level) return;
    last.current = level;
    if (reduced) return;
    bounce.setValue(0.92);
    Animated.spring(bounce, {
      ...springs.pop,
      toValue: 1,
      useNativeDriver: nativeDriver,
    }).start();
  }, [bounce, level, reduced]);

  const petals = PETALS[level];
  const petal =
    scheme === "dark" ? illustration.petalDark : illustration.petalLight;
  return (
    <Animated.View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.box,
        {
          transformOrigin: "bottom",
          transform: [
            {
              rotate: sway.interpolate({
                inputRange: [-1, 1],
                outputRange: ["-2.5deg", "2.5deg"],
              }),
            },
            { scale: bounce },
          ],
        },
      ]}
      testID={`flower-${String(level)}`}
    >
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        // Room above for the petals when they open wide.
        viewBox="0 -10 200 210"
        preserveAspectRatio="xMidYMax meet"
      >
        <Path
          d="M100 200C100 170 99 140 100 100"
          fill="none"
          stroke={colors.primary}
          strokeWidth={7}
          strokeLinecap="round"
        />
        <Path
          d="M99 178c-24 2-40-9-44-28 24-1 42 8 44 28z"
          fill={colors.primary}
        />
        <Path
          d="M101 166c1-19 16-31 40-32-2 20-17 33-40 32z"
          fill={severity[2].fill}
        />
        <G transform={`rotate(${String(HEAD_TILT[level])} 100 150)`}>
          <G
            transform={`translate(100 72) rotate(${String(petals.turn)}) scale(${String(petals.scale)}) translate(-100 -72)`}
          >
            {ANGLES.map((angle) => (
              <Ellipse
                key={angle}
                cx={100}
                cy={30}
                rx={17}
                ry={27}
                fill={petal}
                transform={`rotate(${String(angle)} 100 72)`}
              />
            ))}
          </G>
          <Circle cx={100} cy={72} r={33} fill={illustration.pollen} />
          <Path
            d={FACE[level]}
            fill="none"
            stroke={illustration.ink}
            strokeWidth={3.5}
            strokeLinecap="round"
          />
          {level >= 2 && (
            <Circle
              cx={100}
              cy={77}
              r={level === 3 ? 6 : 5}
              fill={illustration.nose}
            />
          )}
          {level === 3 && (
            <Path
              d="M84 74c5 7 5 11 0 12c-5-1-5-5 0-12zM116 74c5 7 5 11 0 12c-5-1-5-5 0-12z"
              fill={illustration.tear}
            />
          )}
        </G>
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, minHeight: 110, maxHeight: 340, alignSelf: "stretch" },
});
