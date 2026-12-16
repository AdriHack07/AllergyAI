import { Tabs } from "expo-router";
import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import { colors } from "../../src/theme/tokens";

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
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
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
  );
}
