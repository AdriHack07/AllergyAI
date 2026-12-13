import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";

const TABS = ["log", "timeline", "trends", "report", "settings"] as const;

export default function TabsLayout() {
  const { t } = useTranslation();
  return (
    <Tabs screenOptions={{ headerShown: false }}>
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
  );
}
