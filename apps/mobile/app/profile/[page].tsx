import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { Screen } from "../../src/components/Screen";
import { ConsentGate } from "../../src/consent/ConsentGate";
import { DataPage } from "../../src/features/settings/DataPage";
import {
  isProfilePage,
  PROFILE_PAGES,
  type ProfilePage,
} from "../../src/features/settings/pages";
import {
  AllergiesPage,
  HomePage,
  LanguagePage,
  UnitsPage,
} from "../../src/features/settings/PreferencePages";
import { PrivacyPage } from "../../src/features/settings/PrivacyPage";
import { ReminderPage } from "../../src/features/settings/ReminderPage";

const PAGES: Record<ProfilePage, { title: string; Body: ComponentType }> = {
  language: { title: "settings.language", Body: LanguagePage },
  units: { title: "settings.units", Body: UnitsPage },
  home: { title: "settings.homeShort", Body: HomePage },
  reminder: { title: "reminder.title", Body: ReminderPage },
  allergies: { title: "settings.allergies", Body: AllergiesPage },
  privacy: { title: "settings.privacy", Body: PrivacyPage },
  data: { title: "settings.yourData", Body: DataPage },
};

/** Gives each page its own file in the web export, so a reload there finds it. */
export function generateStaticParams(): { page: ProfilePage }[] {
  return PROFILE_PAGES.map((page) => ({ page }));
}

/** One page of Profile, pushed over the tabs (FLOW-V2.md §7). Gated like the tabs, so withdrawing health consent leaves it. */
export default function ProfilePageScreen() {
  return (
    <ConsentGate>
      <ProfilePageBody />
    </ConsentGate>
  );
}

function ProfilePageBody() {
  const { t } = useTranslation();
  const router = useRouter();
  const { page } = useLocalSearchParams();
  if (!isProfilePage(page)) return <Redirect href="/settings" />;
  const { title, Body } = PAGES[page];
  return (
    <Screen
      title={t(title)}
      back={{
        label: t("nav.settings"),
        onPress: () => {
          if (router.canGoBack()) router.back();
          else router.replace("/settings");
        },
      }}
    >
      <Body />
    </Screen>
  );
}
