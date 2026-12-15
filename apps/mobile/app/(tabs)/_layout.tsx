import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";
import { ConsentGate } from "../../src/consent/ConsentGate";
import { colors } from "../../src/theme/tokens";

const TABS = ["log", "timeline", "trends", "report", "settings"] as const;

export default function TabsLayout() {
  const { t } = useTranslation();
  return (
    <ConsentGate>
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
            }}
          />
        ))}
      </Tabs>
    </ConsentGate>
  );
}
