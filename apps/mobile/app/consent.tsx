import type { ConsentType } from "core";
import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../src/components/Button";
import { Card } from "../src/components/Card";
import { Checkbox } from "../src/components/Checkbox";
import { Screen } from "../src/components/Screen";
import { SectionHeader } from "../src/components/SectionHeader";
import { isOnDevice, useBackend } from "../src/backend";
import { checkInStore } from "../src/checkins/store";
import { consentTypes, useConsent } from "../src/consent";
import { consumeWipedFlag } from "../src/features/deletion/demoWipe";
import { DataPage } from "../src/features/settings/DataPage";
import { type Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";
import { textStyle } from "../src/theme/typography";
import { shouldAskUsage } from "../src/usage";

const KEY: Record<ConsentType, "health" | "ai" | "photos"> = {
  health_data: "health",
  ai_processing: "ai",
  photo_storage: "photos",
};

/** AAI-013: separate, unticked boxes; health data is required, the others are not. */
export default function ConsentScreen() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const { state, grant } = useConsent();
  const backend = useBackend();
  const types = consentTypes(backend.mode);
  const [ticked, setTicked] = useState<ReadonlySet<ConsentType>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // AAI-033: a wipe also removes consent, so the gate lands here; confirm it here.
  // In an effect, because React can throw a first render away and the flag reads once.
  const [wiped, setWiped] = useState(false);
  useEffect(() => {
    if (consumeWipedFlag()) setWiped(true);
  }, []);

  // Taking a copy or deleting must not need consent again after it was withdrawn.
  // An account can always be deleted, so its page is always offered.
  const [hasData, setHasData] = useState(false);
  useEffect(() => {
    if (!isOnDevice(backend.mode)) return;
    void Promise.all([backend.listEpisodes(), checkInStore().list()]).then(
      (lists) => {
        // An unreadable list is data too: it can still be deleted.
        setHasData(lists.some((l) => !l.ok || l.value.length > 0));
      },
    );
  }, [backend]);

  // While saving, submit() decides where to go next.
  if (!busy && state.status === "ready" && state.active.has("health_data")) {
    return <Redirect href="/log" />;
  }

  const toggle = (type: ConsentType, on: boolean) => {
    const next = new Set(ticked);
    if (on) next.add(type);
    else next.delete(type);
    setTicked(next);
  };

  const submit = async () => {
    setBusy(true);
    setFailed(false);
    const done = await grant(types.filter((c) => ticked.has(c)));
    if (done) {
      // The usage question comes once, on its own page (AAI-114); setup follows it.
      router.replace(shouldAskUsage() ? "/usage" : "/setup");
      return;
    }
    setBusy(false);
    setFailed(true);
  };

  const canContinue = ticked.has("health_data") && !busy;

  return (
    <Screen title={t("consent.v1.title")}>
      {wiped && (
        <Text style={styles.body} role="status" testID="wipe-done">
          {t("settings.wipeDone")}
        </Text>
      )}
      <Text style={styles.draft}>{t("consent.v1.draft")}</Text>
      <Card>
        <Text style={styles.body}>{t("consent.v1.intro")}</Text>
      </Card>
      {types.map((type) => (
        <Checkbox
          key={type}
          label={t(`consent.v1.${KEY[type]}.label`)}
          note={t(`consent.v1.${KEY[type]}.note`)}
          checked={ticked.has(type)}
          onChange={(on) => {
            toggle(type, on);
          }}
          testID={`consent-${type}`}
        />
      ))}
      <Text style={styles.muted}>{t("consent.v1.withdrawHint")}</Text>
      {!ticked.has("health_data") && (
        <Text style={styles.muted}>{t("consent.v1.needHealth")}</Text>
      )}
      {(failed || state.status === "error") && (
        <Text style={styles.error} role="alert">
          {`⚠ ${t("consent.v1.saveFailed")}`}
        </Text>
      )}
      <Button
        label={busy ? t("common.loading") : t("consent.v1.continue")}
        onPress={() => void submit()}
        disabled={!canContinue}
        testID="consent-continue"
      />
      {(hasData || backend.account) && (
        <>
          <SectionHeader title={t("settings.yourData")} />
          <DataPage />
        </>
      )}
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    draft: {
      ...textStyle("subhead"),
      color: colors.textSecondary,
      fontStyle: "italic",
    },
    body: { ...textStyle("body"), color: colors.text },
    muted: { ...textStyle("body"), color: colors.textSecondary },
    error: { ...textStyle("headline"), color: colors.danger },
  });
