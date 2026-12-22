import { roundLocation, type ConsentType } from "core";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../src/auth";
import { isOnDevice, useBackend } from "../../src/backend";
import { Button } from "../../src/components/Button";
import { addSampleEntries } from "../../src/features/demo/sampleData";
import {
  buildExport,
  exportFileName,
  exportText,
  saveExport,
} from "../../src/features/export/buildExport";
import { deleteEverythingOnDevice } from "../../src/features/deletion/demoWipe";
import { Chip } from "../../src/components/Chip";
import {
  ListGroup,
  ListRow,
  ListSection,
} from "../../src/components/ListGroup";
import { ProfileCard } from "../../src/components/ProfileCard";
import { Screen } from "../../src/components/Screen";
import { SectionHeader } from "../../src/components/SectionHeader";
import { consentTypes, useConsent } from "../../src/consent";
import { LocationPicker } from "../../src/features/location/LocationPicker";
import { usePreferences, type Profile } from "../../src/profile";
import { type Theme } from "../../src/theme/tokens";
import { useStyles } from "../../src/theme/useStyles";
import { textStyle } from "../../src/theme/typography";

const CONSENT_KEY: Record<ConsentType, "health" | "ai" | "photos"> = {
  health_data: "health",
  ai_processing: "ai",
  photo_storage: "photos",
};

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "de", label: "Deutsch" },
] as const;

export default function SettingsScreen() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const { client, state } = useAuth();
  const { profile, update } = usePreferences();
  const [saveFailed, setSaveFailed] = useState(false);
  const consent = useConsent();
  const [consentFailed, setConsentFailed] = useState(false);
  const active =
    consent.state.status === "ready"
      ? consent.state.active
      : new Set<ConsentType>();

  const toggleConsent = async (type: ConsentType) => {
    const done = active.has(type)
      ? await consent.withdraw(type)
      : await consent.grant([type]);
    setConsentFailed(!done);
  };
  const backend = useBackend();
  const [samplesAdded, setSamplesAdded] = useState<number | null | undefined>(
    undefined,
  );

  const [exported, setExported] = useState<
    { kind: "json" | "csv"; ok: boolean } | undefined
  >(undefined);
  const runExport = async (kind: "json" | "csv") => {
    const now = new Date();
    const bundle = await buildExport(backend, profile, now);
    const saved =
      bundle.ok &&
      (await saveExport(
        exportFileName(kind, now),
        exportText(bundle.value, kind),
        kind === "json" ? "application/json" : "text/csv",
      ));
    setExported({ kind, ok: saved });
  };
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipeFailed, setWipeFailed] = useState(false);

  const email = state.status === "signedIn" ? state.session.email : undefined;

  const change = async (next: Partial<Profile>) => {
    setSaveFailed(!(await update(next)));
  };

  return (
    <Screen
      title={t("nav.settings")}
      heading={t("settings.title")}
      hideDemoMarker
    >
      <ProfileCard
        title={t("settings.profile")}
        subtitle={
          backend.mode === "mock"
            ? t("demo.marker")
            : backend.mode === "local"
              ? t("settings.onPhone")
              : email
                ? t("auth.signedInAs", { email })
                : t("settings.account")
        }
        testID={backend.mode === "mock" ? "demo-banner" : "profile-card"}
      />

      <ListGroup>
        <ListSection
          icon="globe"
          role="radiogroup"
          label={t("settings.language")}
        >
          <View style={styles.chips}>
            {LANGUAGES.map((l) => (
              <Chip
                key={l.code}
                role="radio"
                label={l.label}
                selected={profile.locale === l.code}
                onPress={() => void change({ locale: l.code })}
                testID={`locale-${l.code}`}
              />
            ))}
          </View>
        </ListSection>
        <ListSection icon="ruler" role="radiogroup" label={t("settings.units")}>
          <View style={styles.chips}>
            {(["metric", "imperial"] as const).map((u) => (
              <Chip
                key={u}
                role="radio"
                label={t(`settings.${u}`)}
                selected={profile.units === u}
                onPress={() => void change({ units: u })}
                testID={`units-${u}`}
              />
            ))}
          </View>
        </ListSection>
        <ListSection icon="home" label={t("settings.home")}>
          <LocationPicker
            label={null}
            value={
              profile.home
                ? {
                    coords: roundLocation({
                      lat: profile.home.lat,
                      lon: profile.home.lon,
                    }),
                    source: "manual_place",
                    placeName: profile.home.placeName,
                  }
                : null
            }
            onChange={(loc) =>
              void change({
                home: loc
                  ? {
                      lat: loc.coords.lat,
                      lon: loc.coords.lon,
                      placeName: loc.placeName,
                    }
                  : null,
              })
            }
          />
          <Text style={styles.hint}>{t("settings.homeHint")}</Text>
        </ListSection>
      </ListGroup>

      {saveFailed && (
        <Text
          style={styles.error}
          role="alert"
        >{`⚠ ${t("settings.saveFailed")}`}</Text>
      )}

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

      <View style={styles.group}>
        <SectionHeader title={t("settings.privacy")} />
        <ListGroup>
          {consentTypes(backend.mode).map((type) => {
            const on = active.has(type);
            const name = t(`consent.v1.${CONSENT_KEY[type]}.short`);
            return (
              <ListSection
                key={type}
                icon="shield"
                label={t(
                  on ? "settings.consentGiven" : "settings.consentNotGiven",
                  { name },
                )}
                labelTestID={`consent-status-${type}`}
              >
                <Button
                  label={t(on ? "settings.withdraw" : "settings.give", {
                    name,
                  })}
                  variant="secondary"
                  onPress={() => void toggleConsent(type)}
                  testID={`consent-toggle-${type}`}
                />
              </ListSection>
            );
          })}
        </ListGroup>
        <Text style={styles.footnote}>
          {t(
            backend.mode === "local"
              ? "settings.withdrawHintLocal"
              : "settings.withdrawHint",
          )}
        </Text>
        {consentFailed && (
          <Text style={styles.error} role="alert">
            {`⚠ ${t("settings.saveFailed")}`}
          </Text>
        )}
      </View>

      <View style={styles.group}>
        <SectionHeader title={t("settings.yourData")} />
        <ListGroup>
          <ListRow
            icon="share"
            label={t("settings.exportJson")}
            onPress={() => void runExport("json")}
            testID="export-json"
          />
          <ListRow
            icon="share"
            label={t("settings.exportCsv")}
            onPress={() => void runExport("csv")}
            testID="export-csv"
          />
        </ListGroup>
        <Text style={styles.footnote}>{t("settings.exportHint")}</Text>
        {exported !== undefined && (
          <Text style={styles.footnote} role="status" testID="export-result">
            {exported.ok
              ? t("settings.exportDone")
              : `⚠ ${t("settings.exportFailed")}`}
          </Text>
        )}
      </View>

      {isOnDevice(backend.mode) && (
        <View style={styles.group}>
          <ListGroup>
            {confirmWipe ? (
              <ListSection icon="trash">
                <Text style={styles.body} role="alert">
                  {t("settings.wipeConfirm")}
                </Text>
                <Button
                  label={t("settings.wipeYes")}
                  variant="danger"
                  onPress={() => {
                    setWipeFailed(!deleteEverythingOnDevice());
                  }}
                  testID="wipe-yes"
                />
                <Button
                  label={t("common.cancel")}
                  variant="secondary"
                  onPress={() => {
                    setConfirmWipe(false);
                  }}
                  testID="wipe-cancel"
                />
              </ListSection>
            ) : (
              <ListRow
                icon="trash"
                destructive
                label={t("settings.wipe")}
                onPress={() => {
                  setConfirmWipe(true);
                }}
                testID="wipe"
              />
            )}
          </ListGroup>
          <Text style={styles.footnote}>{t("settings.wipeHint")}</Text>
          {wipeFailed && (
            <Text style={styles.error} role="alert">
              {`⚠ ${t("settings.wipeFailed")}`}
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
          {backend.mode === "mock" && email && (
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
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    body: { ...textStyle("body"), color: colors.text },
    hint: { ...textStyle("subhead"), color: colors.textSecondary },
    footnote: {
      ...textStyle("subhead"),
      color: colors.textSecondary,
      paddingHorizontal: 4,
    },
    error: { ...textStyle("headline"), color: colors.danger },
  });
