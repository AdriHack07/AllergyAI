import { Tabs, useRouter } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { type IconName } from "../../src/components/Icon";
import { TabBar, TabBarSpace } from "../../src/components/TabBar";
import { ConsentGate } from "../../src/consent/ConsentGate";
import { useReminders } from "../../src/reminders";
import { useTheme } from "../../src/theme/useTheme";

const TABS = ["log", "timeline", "trends", "settings"] as const;

const TAB_ICONS: Record<(typeof TABS)[number], IconName> = {
  log: "leaf",
  timeline: "calendar",
  trends: "bars",
  settings: "person",
};

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { onOpened } = useReminders();
  // The reminder asks how today was, so tapping it leads to Today, wherever the app was left.
  useEffect(
    () =>
      onOpened(() => {
        router.navigate("/log");
      }),
    [onOpened, router],
  );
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
