import {
  HIGH_POLLEN,
  POLLEN_TYPES,
  type ContextSnapshot,
  type Exposure,
} from "core";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { StoredEpisode } from "../../backend";
import { Button } from "../../components/Button";
import { Face, toLevel, type Level } from "../../components/Face";
import { Icon } from "../../components/Icon";
import { Text } from "../../components/Text";
import { isLocale } from "../../i18n";
import { usePremium } from "../../premium";
import { displayValue, useUnits } from "../../profile";
import { focusRing } from "../../theme/focusRing";
import {
  MIN_TOUCH_TARGET,
  radii,
  type PressState,
  type Theme,
} from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { useTheme } from "../../theme/useTheme";
import { durationText, formatTime, symptomLabel } from "../episodes/format";
import { aqiBand } from "./aqi";

/** Narrower than this (times the text size) the pollen, air and weather cells wrap. */
const CELL_MIN_WIDTH = 84;

/** Shared frame: face, title, one line of facts, and "…" with what can be done. */
function Frame({
  level,
  title,
  facts,
  deleteQuestion,
  onEdit,
  onDelete,
  children,
  testID,
}: {
  level: Level;
  title: string;
  facts: string;
  deleteQuestion: string;
  onEdit?: () => void;
  /** Resolves to false when it couldn't be deleted. */
  onDelete: () => Promise<boolean>;
  children?: ReactNode;
  testID: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [menu, setMenu] = useState<"closed" | "open" | "confirm" | "failed">(
    "closed",
  );
  return (
    <View style={styles.card} testID={testID}>
      <View style={styles.header}>
        <Face level={level} size={42} />
        <View style={styles.titles}>
          <Text
            variant="largeTitle"
            role="heading"
            aria-level={3}
            // Beside the face and "…": larger than this, words would break in the middle.
            maxFontSizeMultiplier={2}
            style={styles.title}
          >
            {title}
          </Text>
          <Text
            variant="subhead"
            maxFontSizeMultiplier={2.4}
            style={styles.secondary}
          >
            {facts}
          </Text>
        </View>
        <Pressable
          role="button"
          aria-label={t("history.options", { name: title })}
          aria-expanded={menu !== "closed"}
          onPress={() => {
            setMenu(menu === "closed" ? "open" : "closed");
          }}
          testID="entry-options"
          style={({ focused }: PressState) => [
            styles.more,
            focused && focusRing(colors.focus),
          ]}
        >
          <Icon name="more" color={colors.textSecondary} strokeWidth={3} />
        </Pressable>
      </View>
      {children}
      {menu === "open" && (
        <View style={styles.actions}>
          {onEdit && (
            <View style={styles.action}>
              <Button
                label={t("episode.edit")}
                variant="secondary"
                onPress={() => {
                  setMenu("closed");
                  onEdit();
                }}
                testID="episode-edit"
              />
            </View>
          )}
          <View style={styles.action}>
            <Button
              label={t("episode.delete")}
              variant="secondary"
              onPress={() => {
                setMenu("confirm");
              }}
              testID="episode-delete"
            />
          </View>
        </View>
      )}
      {(menu === "confirm" || menu === "failed") && (
        <View style={styles.confirm}>
          <Text role="alert">
            {menu === "failed"
              ? `⚠ ${t("episode.deleteFailed")}`
              : deleteQuestion}
          </Text>
          <View style={styles.actions}>
            <View style={styles.action}>
              <Button
                label={t("common.cancel")}
                variant="secondary"
                onPress={() => {
                  setMenu("closed");
                }}
                testID="delete-cancel"
              />
            </View>
            <View style={styles.action}>
              <Button
                label={t("episode.deleteYes")}
                variant="danger"
                onPress={() => {
                  void onDelete().then((done) => {
                    if (!done) setMenu("failed");
                  });
                }}
                testID="delete-confirm"
              />
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

/** What was around, in the words of the buttons that stored it. */
function useExposureNames() {
  const { t } = useTranslation();
  return (exposures: readonly Exposure[]) =>
    exposures.map((e) => t(`log.exposure.${e.item}`, { defaultValue: e.item }));
}

/** One episode, complete: nothing hides behind a tap (FLOW-V2.md §5). */
export function EpisodeCard({
  episode,
  onEdit,
  onDelete,
}: {
  episode: StoredEpisode;
  onEdit: () => void;
  onDelete: () => Promise<boolean>;
}) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const exposures = useExposureNames();
  // Only coordinates are stored, so a place other than home has no name to show.
  const place =
    episode.location?.source === "home" ? [t("history.atHome")] : [];
  const around = [...place, ...exposures(episode.exposures)].join(", ");
  return (
    <Frame
      level={toLevel(episode.severity)}
      title={episode.symptoms.map((s) => symptomLabel(s, locale)).join(", ")}
      facts={[
        t(`log.severityLevel.${String(episode.severity)}`),
        formatTime(episode.started_at, locale, episode.timezone),
        ...(episode.duration_minutes === null
          ? []
          : [
              t("history.lasted", {
                duration: durationText(episode.duration_minutes, t),
              }),
            ]),
      ].join(", ")}
      deleteQuestion={t("episode.deleteConfirm")}
      onEdit={onEdit}
      onDelete={onDelete}
      testID={`timeline-item-${episode.id}`}
    >
      {episode.red_flag && (
        <Text variant="subhead" style={styles.danger}>
          {`⚠ ${t("episode.redFlagIndicator")}`}
        </Text>
      )}
      {episode.pending_sync && (
        <Text variant="subhead" style={styles.secondary}>
          {`⟳ ${t("timeline.notSynced")}`}
        </Text>
      )}
      <Conditions
        context={episode.context}
        hasLocation={episode.location !== null}
      />
      {around !== "" && <Text variant="callout">{around}</Text>}
      {episode.notes !== "" && (
        <Text variant="callout" style={styles.secondary}>
          {episode.notes}
        </Text>
      )}
    </Frame>
  );
}

/** A symptom-free check-in. */
export function FineCard({
  at,
  timezone,
  id,
  exposures,
  onDelete,
}: {
  at: string;
  timezone: string;
  id: string;
  exposures: readonly Exposure[];
  onDelete: () => Promise<boolean>;
}) {
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const around = useExposureNames()(exposures).join(", ");
  return (
    <Frame
      level={0}
      title={t("history.fine")}
      facts={formatTime(at, locale, timezone)}
      deleteQuestion={t("history.deleteFine")}
      onDelete={onDelete}
      testID={`checkin-item-${id}`}
    >
      {around !== "" && <Text variant="callout">{around}</Text>}
    </Frame>
  );
}

type Grains = NonNullable<
  Extract<ContextSnapshot, { status: "ok" }>["pollen_grains_m3"]
>;
type PollenType = (typeof POLLEN_TYPES)[number];

/** The highest type decides: high from its own "high" mark, none only when all are 0. */
function pollenLevel(grains: Grains): "none" | "low" | "high" {
  if (POLLEN_TYPES.some((type) => grains[type] >= HIGH_POLLEN[type]))
    return "high";
  return POLLEN_TYPES.some((type) => grains[type] > 0) ? "low" : "none";
}

/** The type that stands out most against its own "high" mark. */
function strongestPollen(grains: Grains): PollenType {
  return POLLEN_TYPES.reduce((best, type) =>
    grains[type] / HIGH_POLLEN[type] > grains[best] / HIGH_POLLEN[best]
      ? type
      : best,
  );
}

/** Pollen, air and weather around the entry, or an honest reason why there are none. */
function Conditions({
  context,
  hasLocation,
}: {
  context: ContextSnapshot | null;
  hasLocation: boolean;
}) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const units = useUnits();
  const { fontScale } = useWindowDimensions();
  const paid = usePremium().status === "unlocked";
  const num = (n: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(n);

  if (context?.status !== "ok") {
    const reason =
      context === null
        ? hasLocation
          ? "pending"
          : "noLocation"
        : context.reason === "out_of_coverage"
          ? "outOfCoverage"
          : "unavailable";
    return (
      <Text
        variant="subhead"
        style={styles.secondary}
        testID="context-unavailable"
      >
        {t(`context.state.${reason}`)}
      </Text>
    );
  }

  const grains = context.pollen_grains_m3;
  // Without Premium only how high, never which type: the type on every bad day would
  // give the paid analysis away (FLOW-V2.md §6). The export has all values.
  const pollen = grains ? pollenLevel(grains) : null;
  const temperature =
    context.temperature_c === null
      ? null
      : displayValue("temperature", context.temperature_c, units);
  const cells: { key: string; value: string; label: string }[] = [];
  if (pollen)
    cells.push({
      key: "pollen",
      value: t(`history.pollenLevel.${pollen}`),
      label:
        paid && grains && pollen !== "none"
          ? t(`demoReport.trigger.pollen.${strongestPollen(grains)}`)
          : t("history.pollen"),
    });
  if (context.european_aqi !== null)
    cells.push({
      key: "air",
      value: num(context.european_aqi),
      label: t("history.air", {
        band: t(`context.aqiBand.${aqiBand(context.european_aqi)}`),
      }),
    });
  if (temperature)
    cells.push({
      key: "weather",
      value: `${num(temperature.value)} ${temperature.unit}`,
      label:
        context.humidity_pct === null
          ? t("context.temperature")
          : t("history.humid", { value: num(context.humidity_pct) }),
    });
  return (
    <>
      <View style={styles.cells} testID="context-card">
        {cells.map((c) => (
          <View
            key={c.key}
            style={[styles.cell, { minWidth: CELL_MIN_WIDTH * fontScale }]}
          >
            <Text variant="largeTitle" style={styles.number}>
              {c.value}
            </Text>
            <Text variant="footnote" style={styles.secondary}>
              {c.label}
            </Text>
          </View>
        ))}
      </View>
      {!grains && (
        <Text
          variant="subhead"
          style={styles.secondary}
          testID="pollen-unavailable"
        >
          {t(
            context.pollen_status === "out_of_coverage"
              ? "context.pollenOutOfCoverage"
              : "context.pollenUnavailable",
          )}
        </Text>
      )}
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    card: {
      gap: 12,
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    header: { flexDirection: "row", alignItems: "center", gap: 12 },
    titles: { flex: 1, gap: 2 },
    title: { fontSize: 19, lineHeight: 24 },
    secondary: { color: colors.textSecondary },
    danger: { color: colors.danger },
    more: {
      width: MIN_TOUCH_TARGET,
      height: MIN_TOUCH_TARGET,
      marginRight: -10,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 999,
    },
    cells: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    cell: { flexGrow: 1, flexBasis: 0 },
    number: { fontSize: 19, lineHeight: 24 },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    action: { flexGrow: 1, flexBasis: 120 },
    confirm: { gap: 12 },
  });
