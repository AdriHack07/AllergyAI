import type { ConfidenceBand, HypothesisReport } from "core";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { EmergencyBanner } from "../../components/EmergencyBanner";
import { Card } from "../../components/Card";
import { SectionHeader } from "../../components/SectionHeader";
import { Screen, type ScreenBack } from "../../components/Screen";
import { isLocale } from "../../i18n";
import { dateTag } from "../../i18n/region";
import {
  MIN_TOUCH_TARGET,
  radii,
  type PressState,
  type Theme,
} from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { textStyle } from "../../theme/typography";

/** Evidence links shown per observation before "and N more". */
export const MAX_EPISODE_LINKS = 5;

/** Text + icon for each band, so meaning never depends on colour alone. */
export const BAND_ICON: Record<ConfidenceBand, string> = {
  insufficient: "○○",
  low: "●○",
  moderate: "●●",
};

interface ReportViewProps {
  report: HypothesisReport;
  /** Short label for an episode id ("3 Dec, 14:20"); null when the episode is gone. */
  episodeLabel: (id: string) => string | null;
  onOpenEpisode: (id: string) => void;
  /** Opens "About this analysis" (AAI-036); every report links to it. */
  onOpenAbout: () => void;
  back?: ScreenBack;
  /** Actions shown after the report and before the footer ("Generate again"). */
  children?: ReactNode;
}

function Bullets({ items, testID }: { items: string[]; testID?: string }) {
  const styles = useStyles(makeStyles);
  return (
    <View role="list" testID={testID} style={styles.list}>
      {items.map((item, i) => (
        <Text key={i} role="listitem" style={styles.body}>
          {`• ${item}`}
        </Text>
      ))}
    </View>
  );
}

/**
 * AAI-029: renders a report that already passed the safety engine. Order is fixed by
 * BACKLOG: red flag, status, hypotheses, missing information, next step, limitations,
 * "not a diagnosis" footer. The report text itself is model output and shown as is.
 */
export function ReportView({
  back,
  report,
  episodeLabel,
  onOpenEpisode,
  onOpenAbout,
  children,
}: ReportViewProps) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const day = new Intl.DateTimeFormat(dateTag(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const observations = (
    items: HypothesisReport["hypotheses"][number]["evidence"],
    testID: string,
  ) => (
    <View role="list" style={styles.list} testID={testID}>
      {items.map((o, i) => (
        <View key={i} role="listitem" style={styles.observation}>
          <Text style={styles.body}>{`• ${o.statement}`}</Text>
          <View style={styles.links}>
            {o.episode_ids.slice(0, MAX_EPISODE_LINKS).map((id) => {
              const label = episodeLabel(id);
              return label === null ? null : (
                <Pressable
                  key={id}
                  role="link"
                  aria-label={t("report.openEpisode", { label })}
                  onPress={() => {
                    onOpenEpisode(id);
                  }}
                  style={({ focused }: PressState) => [
                    styles.link,
                    focused && styles.focused,
                  ]}
                  testID={`report-episode-${id}`}
                >
                  <Text style={styles.episodeText}>{label}</Text>
                </Pressable>
              );
            })}
            {o.episode_ids.length > MAX_EPISODE_LINKS && (
              <Text style={[styles.muted, styles.more]}>
                {t("report.moreEpisodes", {
                  count: o.episode_ids.length - MAX_EPISODE_LINKS,
                })}
              </Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );

  const possible = report.overall_status === "possible_patterns";
  return (
    <Screen
      title={t("nav.report")}
      back={back}
      banner={report.red_flag.present ? <EmergencyBanner /> : undefined}
    >
      <Card testID="report-status">
        <Text style={styles.heading} role="heading" aria-level={2}>
          {t(possible ? "report.statusPossible" : "report.statusInsufficient")}
        </Text>
        <Text style={styles.body}>
          {t("report.basis", {
            count: report.sample_size,
            start: day.format(new Date(report.observation_window.start)),
            end: day.format(new Date(report.observation_window.end)),
          })}
        </Text>
      </Card>

      {report.hypotheses.map((h) => (
        <Card key={h.trigger_id} testID={`hypothesis-${h.trigger_id}`}>
          <Text style={styles.cardTitle} role="heading" aria-level={3}>
            {t("report.hypothesisTitle", {
              rank: h.rank,
              label: h.trigger_label,
            })}
          </Text>
          <Text style={styles.band} testID={`band-${h.trigger_id}`}>
            {`${BAND_ICON[h.confidence_band]} ${t("report.band.label", {
              band: t(`report.band.${h.confidence_band}`),
            })}`}
          </Text>
          <Text style={styles.body}>{h.association_summary}</Text>
          <Text style={styles.muted}>
            {t("report.supporting", { count: h.supporting_episode_count })}
          </Text>
          {h.evidence.length > 0 && (
            <>
              <Text style={styles.label}>{t("report.evidence")}</Text>
              {observations(h.evidence, `evidence-${h.trigger_id}`)}
            </>
          )}
          {h.counterevidence.length > 0 && (
            <>
              <Text style={styles.label}>{t("report.counterevidence")}</Text>
              {observations(h.counterevidence, `counter-${h.trigger_id}`)}
            </>
          )}
          {h.confounders.length > 0 && (
            <>
              <Text style={styles.label}>{t("report.confounders")}</Text>
              <Bullets items={h.confounders} />
            </>
          )}
        </Card>
      ))}

      {report.missing_information.length > 0 && (
        <View style={styles.section} testID="report-missing">
          <SectionHeader title={t("report.missing")} />
          <Card>
            <Bullets
              items={report.missing_information.map(
                (m) => `${t(`report.missingKey.${m.key}`)}: ${m.explanation}`,
              )}
            />
          </Card>
        </View>
      )}

      <View style={styles.section} testID="report-next">
        <SectionHeader title={t("report.next")} />
        <Card>
          <Text style={styles.body}>{report.next_logging_step}</Text>
        </Card>
      </View>

      <View style={styles.section} testID="report-limitations">
        <SectionHeader title={t("report.limitations")} />
        <Card>
          <Bullets items={report.limitations} />
        </Card>
      </View>

      {children}

      <Pressable
        role="link"
        aria-label={t("about.link")}
        onPress={onOpenAbout}
        style={({ focused }: PressState) => [
          styles.aboutLink,
          focused && styles.focused,
        ]}
        testID="report-about"
      >
        <Text style={styles.linkText}>{t("about.link")}</Text>
      </Pressable>

      <Text style={styles.footer} testID="report-footer">
        {t("report.footer")}
      </Text>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    section: { gap: 8 },
    heading: { ...textStyle("headline"), color: colors.text },
    cardTitle: { ...textStyle("headline"), color: colors.text },
    band: { ...textStyle("subhead", { strong: true }), color: colors.text },
    label: {
      ...textStyle("subhead", { strong: true }),
      color: colors.text,
      marginTop: 4,
    },
    body: { ...textStyle("body"), color: colors.text },
    muted: { ...textStyle("body"), color: colors.textSecondary },
    list: { gap: 4 },
    observation: { gap: 4 },
    links: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    link: {
      minHeight: MIN_TOUCH_TARGET,
      justifyContent: "center",
      paddingHorizontal: 14,
      borderRadius: radii.full,
      backgroundColor: colors.primarySoft,
    },
    episodeText: {
      ...textStyle("subhead", { strong: true }),
      color: colors.onPrimarySoft,
    },
    linkText: {
      ...textStyle("subhead", { strong: true }),
      color: colors.primary,
      textDecorationLine: "underline",
    },
    focused: {
      outlineColor: colors.focus,
      outlineWidth: 3,
      outlineStyle: "solid",
    },
    more: { alignSelf: "center" },
    aboutLink: {
      minHeight: MIN_TOUCH_TARGET,
      justifyContent: "center",
      alignSelf: "flex-start",
    },
    footer: {
      ...textStyle("subhead", { strong: true }),
      color: colors.textSecondary,
      paddingHorizontal: 4,
    },
  });
