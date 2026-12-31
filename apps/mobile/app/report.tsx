import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import {
  isOnDevice,
  useBackend,
  type BackendError,
  type StoredEpisode,
} from "../src/backend";
import type { CheckIn } from "core";
import { checkInStore } from "../src/checkins/store";
import { AppState } from "../src/components/AppState";
import { Button } from "../src/components/Button";
import { Card } from "../src/components/Card";
import { Screen } from "../src/components/Screen";
import { useConsent } from "../src/consent";
import { ConsentGate } from "../src/consent/ConsentGate";
import {
  useHomeDays,
  useKnownAllergies,
} from "../src/features/analysis/useEntries";
import { Attribution } from "../src/features/context/Attribution";
import { StateMessage } from "../src/components/StateMessage";
import { formatDateTime } from "../src/features/episodes/format";
import {
  buildDemoReport,
  namesContext,
} from "../src/features/report/demoReport";
import { ReportView } from "../src/features/report/ReportView";
import {
  episodeBasis,
  loadReport,
  reportStore,
  saveReport,
  type SavedReport,
} from "../src/features/report/store";
import { isLocale } from "../src/i18n";
import { dateTag } from "../src/i18n/region";
import { usePremium } from "../src/premium";
import { PremiumGate } from "../src/premium/PremiumGate";
import { type Theme } from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";
import { textStyle } from "../src/theme/typography";

type State =
  | { kind: "loading" }
  | { kind: "error"; error: BackendError }
  | {
      kind: "ready";
      episodes: StoredEpisode[];
      checkIns: CheckIn[];
      saved: SavedReport | null;
    };

/**
 * AAI-029 report, opened from Analysis (FLOW-V2.md §6). In the demo and the on-phone release the report is drafted on the
 * device by counting rules and passes the same safety engine as AI reports, so it needs no
 * AI consent on the phone. With Supabase it waits for AAI-027.
 */
export default function ReportScreen() {
  return (
    <ConsentGate>
      <Report />
    </ConsentGate>
  );
}

function Report() {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const backend = useBackend();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const homeDays = useHomeDays();
  const knownAllergies = useKnownAllergies();

  const load = useCallback(() => {
    if (!isOnDevice(backend.mode)) return;
    void Promise.all([backend.listEpisodes(), checkInStore().list()]).then(
      ([r, c]) => {
        setState(
          r.ok
            ? {
                kind: "ready",
                episodes: r.value,
                // Unreadable check-ins only mean "none known"; the report says so.
                checkIns: c.ok ? c.value : [],
                saved: loadReport(reportStore()),
              }
            : { kind: "error", error: r.error },
        );
      },
    );
  }, [backend]);
  useFocusEffect(load);
  const { state: consent } = useConsent();
  const { status, reportCredits, store, refresh } = usePremium();
  const subscribed = status === "unlocked";
  const canCreate = subscribed || reportCredits > 0;
  const back = {
    label: t("tabs.trends"),
    onPress: () => {
      if (router.canGoBack()) router.back();
      else router.replace("/trends");
    },
  };
  const aiConsent =
    consent.status === "ready" && consent.active.has("ai_processing");

  if (!aiConsent && backend.mode !== "local")
    return (
      <Screen title={t("nav.report")} back={back}>
        <AppState kind="consentMissing" />
      </Screen>
    );

  if (!isOnDevice(backend.mode))
    return (
      <Screen title={t("nav.report")} back={back}>
        <AppState kind="reportUnavailable" />
      </Screen>
    );
  if (state.kind === "loading")
    return (
      <Screen title={t("nav.report")} back={back}>
        <Text style={styles.muted}>{t("common.loading")}</Text>
      </Screen>
    );
  if (state.kind === "error")
    return (
      <Screen title={t("nav.report")} back={back}>
        <StateMessage
          icon="warning"
          title={t("timeline.loadFailedTitle")}
          body={t("timeline.loadFailedBody")}
          action={{ label: t("common.retry"), onPress: load }}
        />
      </Screen>
    );

  const { episodes, checkIns, saved } = state;
  if (!canCreate && saved?.bought !== true)
    return (
      <Screen title={t("nav.report")} back={back}>
        <PremiumGate episodes={episodes.length} fineDays={checkIns.length}>
          {null}
        </PremiumGate>
      </Screen>
    );
  const basis = episodeBasis(episodes, checkIns.length);
  const generate = async () => {
    setBusy(true);
    const known = await homeDays();
    const next: SavedReport = {
      report: buildDemoReport(
        episodes,
        locale,
        new Date(),
        t,
        checkIns,
        backend.mode,
        known,
        knownAllergies,
      ),
      basis,
      created_at: new Date().toISOString(),
      // Replacing a bought report must not lock it when a subscription ends.
      bought: !subscribed || saved?.bought === true,
    };
    // A paid report is used up only once it is safely stored.
    if (saveReport(reportStore(), next) && !subscribed)
      void store.spendReportCredit().then(refresh);
    setState({ kind: "ready", episodes, checkIns, saved: next });
    setBusy(false);
  };

  if (!saved) {
    if (episodes.length === 0)
      return (
        <Screen title={t("nav.report")} back={back}>
          <AppState
            kind="noEpisodes"
            action={{
              label: t("timeline.emptyAction"),
              onPress: () => {
                router.push("/log");
              },
            }}
          />
        </Screen>
      );
    return (
      <Screen title={t("nav.report")} back={back}>
        <Card>
          <Text style={styles.body}>{t("report.intro")}</Text>
        </Card>
        <Button
          label={t("report.create")}
          onPress={() => void generate()}
          disabled={busy}
          testID="report-create"
        />
      </Screen>
    );
  }

  const byId = new Map(episodes.map((e) => [e.id, e]));
  const upToDate = saved.basis === basis;
  const shortDay = new Intl.DateTimeFormat(dateTag(locale), {
    day: "numeric",
    month: "short",
  });
  return (
    <ReportView
      back={back}
      report={saved.report}
      episodeLabel={(id) => {
        const e = byId.get(id);
        return e ? shortDay.format(new Date(e.started_at)) : null;
      }}
      onOpenEpisode={(id) => {
        router.push({ pathname: "/timeline", params: { episode: id } });
      }}
      onOpenAbout={() => {
        router.push("/about-analysis");
      }}
    >
      {namesContext(saved.report, t) && (
        <Attribution entries={[...episodes, ...checkIns]} />
      )}
      <Text style={styles.muted}>
        {t("report.createdAt", {
          date: formatDateTime(saved.created_at, locale),
        })}
      </Text>
      <Button
        label={t(canCreate ? "report.generateAgain" : "premium.newReport")}
        onPress={
          canCreate
            ? () => void generate()
            : () => {
                router.push("/paywall");
              }
        }
        disabled={upToDate || busy}
        variant="secondary"
        testID="report-generate-again"
      />
      {upToDate && <Text style={styles.muted}>{t("report.upToDate")}</Text>}
    </ReportView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    body: { ...textStyle("body"), color: colors.text },
    muted: { ...textStyle("body"), color: colors.textSecondary },
  });
