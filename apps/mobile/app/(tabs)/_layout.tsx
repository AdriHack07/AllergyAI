import { Tabs } from "expo-router";
import { useWindowDimensions } from "react-native";
import { useTranslation } from "react-i18next";
import { ConsentGate } from "../../src/consent/ConsentGate";
import { Icon, type IconName } from "../../src/components/Icon";
import { useTheme } from "../../src/theme/useTheme";

/**
 * Below this width (a small phone at large text or 200% zoom) five labels can't fit,
 * so the tab bar shows icons only. Each tab keeps its label as its accessible name.
 */
export const MIN_WIDTH_FOR_TAB_LABELS = 320;

const TABS = ["log", "timeline", "trends", "report", "settings"] as const;

const TAB_ICONS: Record<(typeof TABS)[number], IconName> = {
  log: "plus",
  timeline: "list",
  trends: "bars",
  report: "report",
  settings: "settings",
};

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <ConsentGate>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: width >= MIN_WIDTH_FOR_TAB_LABELS,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textSecondary,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.separator,
          },
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        {TABS.map((name) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              title: t(`nav.${name}`),
              tabBarAccessibilityLabel: t(`nav.${name}`),
              tabBarIcon: ({ color, focused }) => (
                <Icon
                  name={TAB_ICONS[name]}
                  color={String(color)}
                  strokeWidth={focused ? 2.2 : 1.8}
                  testID={`tab-icon-${name}`}
                />
              ),
            }}
          />
        ))}
      </Tabs>
    </ConsentGate>
  );
}
