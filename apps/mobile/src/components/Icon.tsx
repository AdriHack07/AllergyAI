import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "../theme/useTheme";

interface Shape {
  d: string;
  /** [cx, cy, r] */
  circles?: readonly (readonly [number, number, number])[];
}

/**
 * The app's one icon set (DESIGN-SYSTEM.md §4): 24 grid, round caps. Shapes follow the
 * Clear Bloom board; `warning`, `search`, `offline`, `sync`, `cloud`, `lock` and
 * `person` are not on it and are drawn in the same style.
 */
const SHAPES = {
  sun: {
    d: "M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
    circles: [[12, 12, 4]],
  },
  wind: { d: "M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3" },
  check: { d: "M5 12.5l4.5 4.5L19 7.5" },
  drop: { d: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" },
  blocked: { d: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM8 15h8" },
  eye: {
    d: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z",
    circles: [[12, 12, 3]],
  },
  watery: {
    d: "M2 10s4-6 10-6 10 6 10 6M12 13c2 3 3 4 3 5.5a3 3 0 0 1-6 0c0-1.5 1-2.5 3-5.5z",
  },
  cough: { d: "M4 12h3M9 8c2 2 2 6 0 8M13 5c4 4 4 10 0 14M17 3c5 5 5 13 0 18" },
  plus: { d: "M12 5v14M5 12h14" },
  list: {
    d: "M8 6h12M8 12h12M8 18h12",
    circles: [
      [4, 6, 1],
      [4, 12, 1],
      [4, 18, 1],
    ],
  },
  bars: { d: "M5 20V11M12 20V5M19 20v-6" },
  report: { d: "M7 3h7l4 4v14H7zM10 12h5M10 16h5" },
  settings: {
    d: "M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2",
    circles: [[12, 12, 3]],
  },
  chevronRight: { d: "M9 6l6 6-6 6" },
  chevronLeft: { d: "M15 6l-6 6 6 6" },
  chevronDown: { d: "M6 9l6 6 6-6" },
  close: { d: "M6 6l12 12M18 6L6 18" },
  more: { d: "M5 11.9v.2M12 11.9v.2M19 11.9v.2" },
  pencil: { d: "M4 20l1-5L16 4l4 4L9 19zM14 6l4 4" },
  clock: { d: "M12 7v5l3.5 2", circles: [[12, 12, 8.5]] },
  pin: {
    d: "M12 21c4-5 7-8 7-11.5a7 7 0 0 0-14 0C5 13 8 16 12 21z",
    circles: [[12, 9.5, 2.5]],
  },
  leaf: { d: "M5 19C4 10 9 5 20 4c0 11-5 16-13 14M5 19c2-5 5-8 9-10" },
  calendar: { d: "M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4" },
  globe: {
    d: "M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z",
    circles: [[12, 12, 8.5]],
  },
  ruler: { d: "M4 16L16 4l4 4L8 20zM8 12l2 2M11 9l2 2M14 6l2 2" },
  home: { d: "M4 11l8-7 8 7v9H4zM10 20v-5h4v5" },
  shield: { d: "M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z" },
  share: { d: "M12 15V3M7 8l5-5 5 5M5 13v7h14v-7" },
  trash: { d: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" },
  info: { d: "M12 11v5M12 8v.01", circles: [[12, 12, 8.5]] },
  warning: { d: "M12 3.5l9.5 16.5h-19zM12 10v4M12 17v.01" },
  search: { d: "M16 16l4.5 4.5", circles: [[10.5, 10.5, 6.5]] },
  offline: {
    d: "M3 3l18 18M5 12a10 10 0 0 1 4-2.4M15 9.6a10 10 0 0 1 4 2.4M8.5 15.5a5 5 0 0 1 7 0M12 19v.01",
  },
  flower: {
    d: "M12 9.5C9 7 10 3 12 3s3 4 0 6.5zM14.5 12c2.5-3 6.5-2 6.5 0s-4 3-6.5 0zM12 14.5c3 2.5 2 6.5 0 6.5s-3-4 0-6.5zM9.500 12c-2.500 3-6.500 2-6.500 0s4-3 6.500 0z",
    circles: [[12, 12, 1.5]],
  },
  sync: { d: "M19 8a8 8 0 0 0-14 1M5 4v5h5M5 16a8 8 0 0 0 14-1M19 20v-5h-5" },
  cloud: {
    d: "M7 18a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 3.8 3.8 0 0 1-.5 7.5z",
  },
  lock: { d: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" },
  person: { d: "M5 20c0-4 3-6 7-6s7 2 7 6", circles: [[12, 8, 3.5]] },
} satisfies Record<string, Shape>;

export type IconName = keyof typeof SHAPES;
export const ICON_NAMES = Object.keys(SHAPES) as IconName[];

interface IconProps {
  name: IconName;
  size?: number;
  /** Defaults to the theme's text colour. */
  color?: string;
  strokeWidth?: number;
  testID?: string;
}

/**
 * Always decorative: hidden from screen readers. Whatever it stands for must be said
 * in text or in the control's accessible label.
 */
export function Icon({
  name,
  size = 24,
  color,
  strokeWidth = 2,
  testID,
}: IconProps) {
  const { colors } = useTheme();
  const shape: Shape = SHAPES[name];
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color ?? colors.text}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d={shape.d} />
        {shape.circles?.map(([cx, cy, r]) => (
          <Circle key={`${String(cx)}-${String(cy)}`} cx={cx} cy={cy} r={r} />
        ))}
      </Svg>
    </View>
  );
}
