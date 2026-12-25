import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../src/auth";
import { useBackend } from "../../src/backend";
import type { IconName } from "../../src/components/Icon";
import { ListGroup, ListRow } from "../../src/components/ListGroup";
import { Screen } from "../../src/components/Screen";
import { SectionHeader } from "../../src/components/SectionHeader";
import { addSampleEntries } from "../../src/features/demo/sampleData";
import { LANGUAGES } from "../../src/features/settings/languages";
import type { ProfilePage } from "../../src/features/settings/pages";
import { legalUrl, type LegalPage } from "../../src/legal";
import { PremiumRow } from "../../src/premium/PremiumRow";
import { usePreferences } from "../../src/profile";
import { useReminders } from "../../src/reminders";
import { reminderTimeText } from "../../src/reminders/times";
import { type Theme } from "../../src/theme/tokens";
import { useStyles } from "../../src/theme/useStyles";
import { textStyle } from "../../src/theme/typography";
import { usage } from "../../src/usage";

/** Profile (FLOW-V2.md §7): a short list; every setting opens its own page. */
export default function ProfileScreen() {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { client, state } = useAuth();
  const { profile } = usePreferences();
  const backend = useBackend();
  const reminders = useReminders();
  const [samplesAdded, setSamplesAdded] = useState<number | null | undefined>(
    undefined,
  );
  const email = state.status === "signedIn" ? state.session.email : undefined;
  const row = (
    page: ProfilePage,
    icon: IconName,
    label: string,
    value?: string,
  ) => (
    <ListRow
      icon={icon}
      label={label}
      value={value}
      onPress={() => {
        router.push({ pathname: "/profile/[page]", params: { page } });
      }}
      testID={`open-${page}`}
    />
  );

  const legalRow = (page: LegalPage, icon: IconName) => {
    const url = legalUrl(page, i18n.language);
    return url === null ? null : (
      <ListRow
        icon={icon}
        label={t(`settings.legal.${page}`)}
        onPress={() => void Linking.openURL(url)}
        testID={`legal-${page}`}
      />
    );
  };

  return (
    <Screen
      title={t("nav.settings")}
      subtitle={t(
        backend.mode === "local" ? "settings.onPhone" : "settings.subtitle",
      )}
    >
      <ListGroup>
        {row(
          "language",
          "globe",
          t("settings.language"),
          LANGUAGES.find((l) => l.code === profile.locale)?.label,
        )}
        {row(
          "units",
          "ruler",
          t("settings.units"),
          t(`settings.${profile.units}Short`),
        )}
        {row(
          "home",
          "home",
          t("settings.homeShort"),
          profile.home
            ? (profile.home.placeName ?? t("log.location.current"))
            : t("settings.notSet"),
        )}
        {reminders.available &&
          row(
            "reminder",
            "clock",
            t("reminder.title"),
            reminders.time
              ? reminderTimeText(reminders.time, profile.locale)
              : t("reminder.off"),
          )}
        {backend.mode !== "supabase" &&
          row(
            "allergies",
            "leaf",
            t("settings.allergies"),
            profile.knownAllergies?.length
              ? String(profile.knownAllergies.length)
              : t("settings.notSet"),
          )}
      </ListGroup>
      <ListGroup>
        <PremiumRow />
      </ListGroup>
      <ListGroup>
        {row("privacy", "shield", t("settings.privacy"))}
        {row("data", "share", t("settings.yourData"))}
        {usage().mode !== "off" && (
          <ListRow
            icon="bars"
            label={t("usage.row")}
            onPress={() => {
              router.push("/usage");
            }}
            testID="usage-row"
          />
        )}
        {legalRow("privacy", "report")}
        {legalRow("imprint", "info")}
      </ListGroup>

      {backend.mode === "mock" && (
        <View style={styles.group}>
          <SectionHeader title={t("settings.demoData")} />
          <ListGroup>
            <ListRow
              icon="plus"
              label={t("settings.addSamples")}
              onPress={() => {
                void addSampleEntries(backend).then(setSamplesAdded);
              }}
              testID="add-samples"
            />
          </ListGroup>
          <Text style={styles.footnote}>{t("settings.demoDataHint")}</Text>
          {samplesAdded !== undefined && (
            <Text style={styles.footnote} role="status" testID="samples-result">
              {samplesAdded === null
                ? `⚠ ${t("settings.saveFailed")}`
                : t("settings.samplesAdded", { count: samplesAdded })}
            </Text>
          )}
        </View>
      )}

      {backend.mode !== "local" && (
        <View style={styles.group}>
          <SectionHeader title={t("settings.account")} />
          <ListGroup>
            <ListRow
              icon="person"
              label={t("auth.signOut")}
              onPress={() => void client.signOut()}
              testID="sign-out"
            />
          </ListGroup>
          {email !== undefined && (
            <Text style={styles.footnote}>
              {t("auth.signedInAs", { email })}
            </Text>
          )}
        </View>
      )}
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    group: { gap: 7 },
    footnote: {
      ...textStyle("subhead"),
      color: colors.textSecondary,
      paddingHorizontal: 4,
    },
  });
