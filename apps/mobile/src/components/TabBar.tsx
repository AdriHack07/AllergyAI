import { BlurView } from "expo-blur";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { createContext } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { MIN_TOUCH_TARGET, type Theme } from "../theme/tokens";
import { typeScale } from "../theme/typography";
import { haptics } from "../theme/motion";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

/**
 * Below this width (a small phone or 200% zoom) the labels can't fit, so the tab bar
 * shows icons only. Each tab keeps its label as its accessible name.
 */
export const MIN_WIDTH_FOR_TAB_LABELS = 320;

export const TAB_BAR_HEIGHT = 62;
const SIDE = 16;
const BOTTOM = 24;
const PADDING = 4;
/** Rough advance width of one label character, as a share of the font size. */
const CHAR_WIDTH = 0.6;
/** Above this a label would make the bar taller than the screens make room for. */
const MAX_LABEL_SCALE = 1.6;

/** Distance from the screen's bottom edge to the bar. */
export const tabBarBottom = (safeBottom: number) =>
  Math.max(BOTTOM, safeBottom);

/** Set by the tabs layout so `Screen` can keep its content clear of the bar. */
export const TabBarSpace = createContext(false);

/**
 * How far labels may grow with the system text size before the longest one would be
 * cut off. All share the value, so they stay the same size.
 */
export function maxLabelScale(
  labels: readonly string[],
  width: number,
): number {
  const tab = (width - 2 * (SIDE + PADDING)) / labels.length;
  const longest = Math.max(1, ...labels.map((label) => label.length));
  const fit = tab / (longest * CHAR_WIDTH * typeScale.tabLabel.fontSize);
  return Math.min(MAX_LABEL_SCALE, Math.max(1, fit));
}

type TabBarProps = BottomTabBarProps & { icons: Record<string, IconName> };

/** Floating capsule tab bar (DESIGN-SYSTEM.md §4). */
export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  icons,
}: TabBarProps) {
  const styles = useStyles(makeStyles);
  const { colors, scheme } = useTheme();
  const { width } = useWindowDimensions();
  const showLabels = width >= MIN_WIDTH_FOR_TAB_LABELS;
  const labels = state.routes.map(
    (route) => descriptors[route.key]?.options.title ?? route.name,
  );
  const labelScale = maxLabelScale(labels, width);
  return (
    <View
      style={[styles.bar, { bottom: tabBarBottom(insets.bottom) }]}
      testID="tab-bar"
    >
      {Platform.OS === "ios" && (
        <BlurView tint={scheme} intensity={40} style={styles.blur} />
      )}
      <View style={[styles.tint, webBlur]} />
      <View style={styles.row} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const label = labels[index];
          // `primary` on its own 12 % pill falls just under 4.5:1.
          const color = focused ? colors.onPrimarySoft : colors.textSecondary;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              aria-selected={focused}
              testID={`tab-${route.name}`}
              style={[styles.tab, focused && styles.active]}
              onPress={() => {
                const event = emitter.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  haptics.selection();
                  navigateToTab(route.key);
                }
              }}
            >
              <Icon
                name={icons[route.name] ?? "info"}
                color={color}
                strokeWidth={focused ? 2.2 : 1.8}
                testID={`tab-icon-${route.name}`}
              />
              {showLabels && (
                <Text
                  variant="tabLabel"
                  active={focused}
                  maxFontSizeMultiplier={labelScale}
                  style={{ color }}
                >
                  {label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const supportsBackdrop =
  Platform.OS === "web" &&
  typeof CSS !== "undefined" &&
  CSS.supports("backdrop-filter", "blur(1px)");
const webBlur = supportsBackdrop
  ? ({ backdropFilter: "blur(20px)" } as ViewStyle)
  : null;
const translucent = Platform.OS === "ios" || supportsBackdrop;

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: {
      position: "absolute",
      left: SIDE,
      right: SIDE,
      minHeight: TAB_BAR_HEIGHT,
      borderRadius: 999,
      boxShadow: "0px 6px 20px rgba(0, 0, 0, 0.14)",
    },
    blur: { ...StyleSheet.absoluteFill, borderRadius: 999, overflow: "hidden" },
    // "C7" is 78 % opacity; solid where nothing blurs what is behind.
    tint: {
      ...StyleSheet.absoluteFill,
      borderRadius: 999,
      backgroundColor: translucent ? `${colors.surface}C7` : colors.surface,
    },
    row: {
      flexGrow: 1,
      flexDirection: "row",
      padding: PADDING,
    },
    tab: {
      flex: 1,
      minHeight: MIN_TOUCH_TARGET,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      borderRadius: 999,
    },
    // "1F" is 12 % opacity.
    active: { backgroundColor: `${colors.primary}1F` },
  });
