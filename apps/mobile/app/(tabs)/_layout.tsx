import { Tabs } from "expo-router";
import { Text, useWindowDimensions } from "react-native";
import { useTranslation } from "react-i18next";
import { ConsentGate } from "../../src/consent/ConsentGate";
import { colors } from "../../src/theme/tokens";

/**
 * Below this width (a small phone at large text or 200% zoom) five labels can't fit,
 * so the tab bar shows icons only. Each tab keeps its label as its accessible name.
 */
export const MIN_WIDTH_FOR_TAB_LABELS = 320;

const TABS = ["log", "timeline", "trends", "report", "settings"] as const;

/**
 * Placeholder tab icons: plain text glyphs, no icon font or asset (brand inputs pending,
 * DECISIONS "What only Adrien supplies"). Decorative: each tab is named by its label.
 */
export const TAB_ICONS: Record<(typeof TABS)[number], string> = {
  log: "✎",
  timeline: "☰",
  trends: "↗",
  report: "▤",
  settings: "⋯",
};

export default function TabsLayout() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  return (
    <ConsentGate>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: width >= MIN_WIDTH_FOR_TAB_LABELS,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
        }}
      >
        {TABS.map((name) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              title: t(`nav.${name}`),
              tabBarAccessibilityLabel: t(`nav.${name}`),
              tabBarIcon: ({ color }) => (
                <Text
                  style={{ color, fontSize: 22, lineHeight: 26 }}
                  aria-hidden
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  testID={`tab-icon-${name}`}
                >
                  {TAB_ICONS[name]}
                </Text>
              ),
            }}
          />
        ))}
      </Tabs>
    </ConsentGate>
  );
}
