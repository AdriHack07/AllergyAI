import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import {
  useBackend,
  type ReportFailure,
  type StoredEpisode,
  type StoredReport,
} from "../../backend";
import { AppState, type StateKind } from "../../components/AppState";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { EmergencyBanner } from "../../components/EmergencyBanner";
import { Screen, type ScreenBack } from "../../components/Screen";
import { isLocale } from "../../i18n";
import { dateTag } from "../../i18n/region";
import { usePremium } from "../../premium";
import { PremiumGate } from "../../premium/PremiumGate";
import { type Theme } from "../../theme/tokens";
import { textStyle } from "../../theme/typography";
import { useStyles } from "../../theme/useStyles";
import { Attribution } from "../context/Attribution";
import { formatDateTime } from "../episodes/format";
import { namesContext } from "./demoReport";
import { ReportView } from "./ReportView";

const FAILURE_STATE: Record<ReportFailure, StateKind> = {
  consent_required: "consentMissing",
  no_episodes: "noEpisodes",
  rate_limited: "reportLimit",
  offline: "offline",
  unavailable: "reportUnavailable",
};

type State =
  | { kind: "loading" }
  | { kind: "error"; error: ReportFailure }
  | {
      kind: "ready";
      episodes: StoredEpisode[];
      saved: StoredReport | null;
    };

/** True when an entry the server has was logged or edited after the report. */
export const hasNewEntries = (
  episodes: readonly StoredEpisode[],
  saved: StoredReport,
): boolean =>
  episodes.some(
    (e) =>
      !e.pending_sync &&
      Date.parse(e.updated_at) > Date.parse(saved.created_at),
  );

/** AAI-029 with accounts: the server writes the report and keeps it. */
export function AccountReport({ back }: { back: ScreenBack }) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const backend = useBackend();
  const api = backend.reports;
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ReportFailure | null>(null);
  const { status, reportCredits, store, refresh } = usePremium();
  const subscribed = status === "unlocked";
  const canCreate = subscribed || reportCredits > 0;

  const load = useCallback(() => {
    if (!api) return;
    void Promise.all([backend.listEpisodes(), api.latest()]).then(([e, r]) => {
      if (!e.ok)
        setState({
          kind: "error",
          error: e.error === "offline" ? "offline" : "unavailable",
        });
      else if (!r.ok) setState({ kind: "error", error: r.error });
      else setState({ kind: "ready", episodes: e.value, saved: r.value });
    });
  }, [backend, api]);
  useFocusEffect(load);

  const frame = (children: React.ReactNode) => (
    <Screen title={t("nav.report")} back={back}>
      {children}
    </Screen>
  );
  const retry = { label: t("common.retry"), onPress: load };

  if (!api) return frame(<AppState kind="reportUnavailable" />);
  if (state.kind === "loading")
    return frame(<Text style={styles.muted}>{t("common.loading")}</Text>);
  if (state.kind === "error")
    return frame(<AppState kind={FAILURE_STATE[state.error]} action={retry} />);

  const { episodes, saved } = state;
  const generate = async () => {
    setBusy(true);
    setFailure(null);
    const result = await api.generate(locale);
    if (result.ok) {
      // A paid report is used up only once the server has stored it.
      if (!subscribed) void store.spendReportCredit().then(refresh);
      setState({ kind: "ready", episodes, saved: result.value });
    } else setFailure(result.error);
    setBusy(false);
  };
  const problem = failure && <AppState kind={FAILURE_STATE[failure]} />;

  if (!saved) {
    if (episodes.length === 0)
      return frame(
        <AppState
          kind="noEpisodes"
          action={{
            label: t("timeline.emptyAction"),
            onPress: () => {
              router.push("/log");
            },
          }}
        />,
      );
    if (!canCreate)
      return frame(
        <PremiumGate episodes={episodes.length} fineDays={0}>
          {null}
        </PremiumGate>,
      );
    return frame(
      <>
        {/* Without a report, a red flag must not depend on the server answering. */}
        {failure && episodes.some((e) => e.red_flag) && <EmergencyBanner />}
        {problem}
        <Card>
          <Text style={styles.body}>{t("report.intro")}</Text>
        </Card>
        <Button
          label={t("report.create")}
          onPress={() => void generate()}
          disabled={busy}
          testID="report-create"
        />
      </>,
    );
  }

  const byId = new Map(episodes.map((e) => [e.id, e]));
  const upToDate = !hasNewEntries(episodes, saved);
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
      {namesContext(saved.report, t) && <Attribution entries={episodes} />}
      <Text style={styles.muted}>
        {t("report.createdAt", {
          date: formatDateTime(saved.created_at, locale),
        })}
      </Text>
      {problem}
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
