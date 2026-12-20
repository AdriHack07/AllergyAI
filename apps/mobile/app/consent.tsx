import { CONSENT_TYPES, type ConsentType } from "core";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../src/components/Button";
import { Checkbox } from "../src/components/Checkbox";
import { Screen } from "../src/components/Screen";
import { useConsent } from "../src/consent";
import { colors, typography } from "../src/theme/tokens";

const KEY: Record<ConsentType, "health" | "ai" | "photos"> = {
  health_data: "health",
  ai_processing: "ai",
  photo_storage: "photos",
};

/** AAI-013: separate, unticked boxes; health data is required, the others are not. */
export default function ConsentScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state, grant } = useConsent();
  const [ticked, setTicked] = useState<ReadonlySet<ConsentType>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (state.status === "ready" && state.active.has("health_data")) {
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
    const done = await grant(CONSENT_TYPES.filter((c) => ticked.has(c)));
    setBusy(false);
    if (done) router.replace("/log");
    else setFailed(true);
  };

  const canContinue = ticked.has("health_data") && !busy;

  return (
    <Screen title={t("consent.v1.title")}>
      <Text style={styles.draft}>{t("consent.v1.draft")}</Text>
      <Text style={styles.body}>{t("consent.v1.intro")}</Text>
      {CONSENT_TYPES.map((type) => (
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
      <Text style={styles.body}>{t("consent.v1.withdrawHint")}</Text>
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  draft: {
    ...typography.body,
    fontSize: 14,
    color: colors.textMuted,
    fontStyle: "italic",
  },
  body: { ...typography.body, color: colors.text },
  muted: { ...typography.body, color: colors.textMuted },
  error: { ...typography.body, color: colors.danger, fontWeight: "600" },
});
