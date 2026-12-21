import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";
import { type IconName } from "../../src/components/Icon";
import { TabBar, TabBarSpace } from "../../src/components/TabBar";
import { ConsentGate } from "../../src/consent/ConsentGate";
import { useTheme } from "../../src/theme/useTheme";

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
  return (
    <ConsentGate>
      <TabBarSpace.Provider value>
        <Tabs
          tabBar={(props) => <TabBar {...props} icons={TAB_ICONS} />}
          screenOptions={{
            headerShown: false,
            sceneStyle: { backgroundColor: colors.bg },
          }}
        >
          {TABS.map((name) => (
            <Tabs.Screen
              key={name}
              name={name}
              options={{ title: t(`tabs.${name}`) }}
            />
          ))}
        </Tabs>
      </TabBarSpace.Provider>
    </ConsentGate>
  );
}
