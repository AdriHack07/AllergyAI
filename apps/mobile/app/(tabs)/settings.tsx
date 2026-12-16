import { roundLocation } from "core";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../src/auth";
import { useBackend } from "../../src/backend";
import { Button } from "../../src/components/Button";
import { addSampleEntries } from "../../src/features/demo/sampleData";
import {
  buildExport,
  exportFileName,
  exportText,
  saveExport,
} from "../../src/features/export/buildExport";
import {
  consumeWipedFlag,
  deleteEverythingInBrowser,
} from "../../src/features/deletion/demoWipe";
import { Chip } from "../../src/components/Chip";
import { Screen } from "../../src/components/Screen";
import { LocationPicker } from "../../src/features/location/LocationPicker";
import { usePreferences, type Profile } from "../../src/profile";
import { colors, spacing, typography } from "../../src/theme/tokens";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "de", label: "Deutsch" },
] as const;

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { client, state } = useAuth();
  const { profile, update } = usePreferences();
  const [saveFailed, setSaveFailed] = useState(false);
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
  const [wiped] = useState(() => backend.mode === "mock" && consumeWipedFlag());
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipeFailed, setWipeFailed] = useState(false);

  const change = async (next: Partial<Profile>) => {
    setSaveFailed(!(await update(next)));
  };

  return (
    <Screen title={t("nav.settings")}>
      {wiped && (
        <Text style={styles.body} role="status" testID="wipe-done">
          {t("settings.wipeDone")}
        </Text>
      )}
      <View
        style={styles.group}
        role="radiogroup"
        aria-label={t("settings.language")}
      >
        <Text style={styles.label}>{t("settings.language")}</Text>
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
      </View>

      <View
        style={styles.group}
        role="radiogroup"
        aria-label={t("settings.units")}
      >
        <Text style={styles.label}>{t("settings.units")}</Text>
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
      </View>

      <View style={styles.group}>
        <LocationPicker
          label={t("settings.home")}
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
      </View>

      {saveFailed && (
        <Text
          style={styles.error}
          role="alert"
        >{`⚠ ${t("settings.saveFailed")}`}</Text>
      )}

      {backend.mode === "mock" && (
        <View style={styles.group}>
          <Text style={styles.label}>{t("settings.demoData")}</Text>
          <Text style={styles.hint}>{t("settings.demoDataHint")}</Text>
          <Button
            label={t("settings.addSamples")}
            variant="secondary"
            onPress={() => {
              void addSampleEntries(backend).then(setSamplesAdded);
            }}
            testID="add-samples"
          />
          {samplesAdded !== undefined && (
            <Text style={styles.body} role="status" testID="samples-result">
              {samplesAdded === null
                ? `⚠ ${t("settings.saveFailed")}`
                : t("settings.samplesAdded", { count: samplesAdded })}
            </Text>
          )}
        </View>
      )}

      <View style={styles.group}>
        <Text style={styles.label}>{t("settings.yourData")}</Text>
        <Text style={styles.hint}>{t("settings.exportHint")}</Text>
        <Button
          label={t("settings.exportJson")}
          variant="secondary"
          onPress={() => void runExport("json")}
          testID="export-json"
        />
        <Button
          label={t("settings.exportCsv")}
          variant="secondary"
          onPress={() => void runExport("csv")}
          testID="export-csv"
        />
        {exported !== undefined && (
          <Text style={styles.body} role="status" testID="export-result">
            {exported.ok
              ? t("settings.exportDone")
              : `⚠ ${t("settings.exportFailed")}`}
          </Text>
        )}
      </View>

      {backend.mode === "mock" && (
        <View style={styles.group}>
          <Text style={styles.label}>{t("settings.wipeTitle")}</Text>
          <Text style={styles.hint}>{t("settings.wipeHint")}</Text>
          {confirmWipe ? (
            <>
              <Text style={styles.body} role="alert">
                {t("settings.wipeConfirm")}
              </Text>
              <Button
                label={t("settings.wipeYes")}
                variant="danger"
                onPress={() => {
                  setWipeFailed(!deleteEverythingInBrowser());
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
            </>
          ) : (
            <Button
              label={t("settings.wipe")}
              variant="danger"
              onPress={() => {
                setConfirmWipe(true);
              }}
              testID="wipe"
            />
          )}
          {wipeFailed && (
            <Text style={styles.error} role="alert">
              {`⚠ ${t("settings.wipeFailed")}`}
            </Text>
          )}
        </View>
      )}

      <View style={styles.group}>
        <Text style={styles.label}>{t("settings.account")}</Text>
        {state.status === "signedIn" && state.session.email && (
          <Text style={styles.body}>
            {t("auth.signedInAs", { email: state.session.email })}
          </Text>
        )}
        <Button
          label={t("auth.signOut")}
          variant="secondary"
          onPress={() => void client.signOut()}
          testID="sign-out"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  label: { ...typography.label, fontSize: 16, color: colors.text },
  body: { ...typography.body, color: colors.text },
  hint: { ...typography.body, fontSize: 14, color: colors.textMuted },
  error: { ...typography.body, color: colors.danger, fontWeight: "600" },
});
