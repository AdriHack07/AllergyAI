import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { illustration } from "../theme/tokens";
import { useTheme } from "../theme/useTheme";

/** 0 fine, 1 a bit, 2 bad, 3 awful (FLOW-V2.md §3). */
export type Level = 0 | 1 | 2 | 3;

const LINES: Record<Level, string> = {
  0: "M13 20c1-3 5-3 6 0M29 20c1-3 5-3 6 0M15 27c3 5 15 5 18 0",
  1: "M17 29h14",
  2: "M12 19.5l6-3M36 19.5l-6-3M16 31c3-4 5 2 8-1s5 2 8-1",
  3: "M12 20c2 2 5 2 7 0M29 20c2 2 5 2 7 0M16 33c3-6 13-6 16 0",
};
/** Eyes drawn as dots: y and radius. */
const DOTS: Partial<Record<Level, readonly [number, number]>> = {
  1: [20, 2.2],
  2: [23, 1.9],
};
const TEARS =
  "M14 24c2 3 2.5 4 0 6c-2.5-2-2-3 0-6zM34 24c2 3 2.5 4 0 6c-2.5-2-2-3 0-6z";

export function toLevel(severity: number): Level {
  return severity >= 3 ? 3 : severity >= 2 ? 2 : severity >= 1 ? 1 : 0;
}

/** Decorative: whoever renders it must also show or announce the level's word. */
export function Face({ level, size }: { level: Level; size: number }) {
  const { severity } = useTheme();
  const { fill, text } = severity[level];
  const dots = DOTS[level];
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: fill,
      }}
    >
      <Svg width={size} height={size} viewBox="0 0 48 48" fill="none">
        <Path
          d={LINES[level]}
          stroke={text}
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {dots && (
          <>
            <Circle
              cx={level === 1 ? 17 : 16}
              cy={dots[0]}
              r={dots[1]}
              fill={text}
            />
            <Circle
              cx={level === 1 ? 31 : 32}
              cy={dots[0]}
              r={dots[1]}
              fill={text}
            />
          </>
        )}
        {level === 3 && <Path d={TEARS} fill={illustration.tear} />}
      </Svg>
    </View>
  );
}
