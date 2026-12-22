import type { ConsentType } from "core";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { type Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { textStyle } from "../../theme/typography";
import { useBackend } from "../../backend";
import { Button } from "../../components/Button";
import { ListGroup, ListSection } from "../../components/ListGroup";
import { consentTypes, useConsent } from "../../consent";

const CONSENT_KEY: Record<ConsentType, "health" | "ai" | "photos"> = {
  health_data: "health",
  ai_processing: "ai",
  photo_storage: "photos",
};

/** Consent, given and withdrawn. */
export function PrivacyPage() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const backend = useBackend();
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
  return (
    <View style={styles.group}>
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
    error: { ...textStyle("headline"), color: colors.danger },
  });
