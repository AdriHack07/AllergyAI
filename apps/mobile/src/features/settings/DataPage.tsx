import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { type Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { textStyle } from "../../theme/typography";
import { isOnDevice, useBackend } from "../../backend";
import { Button } from "../../components/Button";
import { ListGroup, ListRow, ListSection } from "../../components/ListGroup";
import { usePremium } from "../../premium";
import { usePreferences } from "../../profile";
import { track } from "../../usage";
import { deleteEverythingOnDevice } from "../deletion/demoWipe";
import {
  buildExport,
  exportFileName,
  exportText,
  saveExport,
} from "../export/buildExport";

/** Export and delete everything. Never behind the paywall. */
export function DataPage() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const backend = useBackend();
  const { profile } = usePreferences();
  const { status: premium } = usePremium();
  const [exported, setExported] = useState<
    { kind: "json" | "csv"; ok: boolean } | undefined
  >(undefined);
  const runExport = async (kind: "json" | "csv") => {
    const now = new Date();
    const bundle = await buildExport(backend, profile, now);
    const outcome = bundle.ok
      ? await saveExport(
          exportFileName(kind, now),
          exportText(bundle.value, kind),
          kind === "json" ? "application/json" : "text/csv",
        )
      : "failed";
    if (outcome === "saved") track("feature_used", { feature: "export" });
    else if (outcome === "failed") track("error_shown", { where: "export" });
    // Closing the share sheet is a choice, not a failure.
    setExported(
      outcome === "closed" ? undefined : { kind, ok: outcome === "saved" },
    );
  };
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipeFailed, setWipeFailed] = useState(false);

  return (
    <>
      <View style={styles.group}>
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
                {premium === "unlocked" && (
                  <Text style={styles.body} testID="wipe-subscription">
                    {t("settings.wipeSubscription")}
                  </Text>
                )}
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
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    group: { gap: 7 },
    body: { ...textStyle("body"), color: colors.text },
    footnote: {
      ...textStyle("subhead"),
      color: colors.textSecondary,
      paddingHorizontal: 4,
    },
    error: { ...textStyle("headline"), color: colors.danger },
  });
