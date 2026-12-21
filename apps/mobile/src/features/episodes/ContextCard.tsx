import { POLLEN_TYPES, type ContextSnapshot } from "core";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { isLocale } from "../../i18n";
import { displayValue, useUnits } from "../../profile";
import { type Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { textStyle } from "../../theme/typography";
import { formatDateTime } from "./format";

/** European AQI bands (EEA): upper bounds of good … very poor; above is extremely poor. */
const AQI_BANDS = [20, 40, 60, 80, 100] as const;
const AQI_KEYS = [
  "good",
  "fair",
  "moderate",
  "poor",
  "veryPoor",
  "extremelyPoor",
] as const;

export function aqiBand(aqi: number): (typeof AQI_KEYS)[number] {
  const i = AQI_BANDS.findIndex((max) => aqi <= max);
  return AQI_KEYS[i === -1 ? AQI_KEYS.length - 1 : i] ?? "extremelyPoor";
}

function Row({ label, value }: { label: string; value: string }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

/**
 * Weather, pollen and air quality for one episode (AAI-024). Shows the provider
 * attribution whenever any value is shown, and an honest state when there is none.
 */
export function ContextCard({
  context,
  hasLocation,
  startedAt,
}: {
  context: ContextSnapshot | null;
  hasLocation: boolean;
  startedAt: string;
}) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const units = useUnits();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  const num = (n: number, digits = 0) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n);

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
      <View style={styles.card} testID="context-unavailable">
        <Text style={styles.title} role="heading" aria-level={2}>
          {t("context.title")}
        </Text>
        <Text style={styles.body}>{`ℹ ${t(`context.state.${reason}`)}`}</Text>
      </View>
    );
  }

  const missing = t("context.notAvailable");
  const show = (
    v: number | null,
    kind: Parameters<typeof displayValue>[0],
    digits = 0,
  ) => {
    if (v === null) return missing;
    const d = displayValue(kind, v, units);
    return `${num(d.value, digits)} ${d.unit}`;
  };
  const pollen = context.pollen_grains_m3;
  const pollenRows = pollen
    ? POLLEN_TYPES.map((type) => ({ type, value: pollen[type] })).sort(
        (a, b) => b.value - a.value,
      )
    : [];

  return (
    <View style={styles.card} testID="context-card">
      <Text style={styles.title} role="heading" aria-level={2}>
        {t("context.title")}
      </Text>
      <Text style={styles.subtle}>
        {t("context.forTime", { time: formatDateTime(startedAt, locale) })}
      </Text>

      <Text style={styles.section}>{t("context.weather")}</Text>
      <Row
        label={t("context.temperature")}
        value={show(context.temperature_c, "temperature", 1)}
      />
      <Row
        label={t("context.humidity")}
        value={show(context.humidity_pct, "humidity")}
      />
      <Row label={t("context.wind")} value={show(context.wind_kmh, "wind")} />
      <Row
        label={t("context.precipitation")}
        value={show(
          context.precipitation_mm,
          "precipitation",
          units === "imperial" ? 2 : 1,
        )}
      />
      <Row
        label={t("context.pressure")}
        value={show(context.pressure_hpa, "pressure")}
      />

      <Text style={styles.section}>{t("context.pollen")}</Text>
      {pollen ? (
        pollenRows.map(({ type, value }) => (
          <Row
            key={type}
            label={t(`context.pollenType.${type}`)}
            value={`${num(value)} ${t("context.grains")}`}
          />
        ))
      ) : (
        <Text style={styles.body} testID="pollen-unavailable">
          {`ℹ ${t(
            context.pollen_status === "out_of_coverage"
              ? "context.pollenOutOfCoverage"
              : "context.pollenUnavailable",
          )}`}
        </Text>
      )}

      <Text style={styles.section}>{t("context.airQuality")}</Text>
      <Row
        label={t("context.aqi")}
        value={
          context.european_aqi === null
            ? missing
            : `${num(context.european_aqi)} · ${t(`context.aqiBand.${aqiBand(context.european_aqi)}`)}`
        }
      />

      <Text style={styles.attribution} testID="context-attribution">
        {`${t("context.source")}: ${context.source}. ${context.attribution}`}
      </Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    card: {
      gap: 4,
      padding: 16,
      borderRadius: 12,
      backgroundColor: colors.surface,
    },
    title: { ...textStyle("headline"), color: colors.text },
    section: {
      ...textStyle("headline"),
      color: colors.text,
      marginTop: 8,
    },
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 16,
      paddingVertical: 2,
    },
    rowLabel: {
      ...textStyle("body"),
      color: colors.textSecondary,
      flexShrink: 1,
    },
    rowValue: { ...textStyle("headline"), color: colors.text },
    body: { ...textStyle("body"), color: colors.text },
    subtle: { ...textStyle("subhead"), color: colors.textSecondary },
    attribution: {
      ...textStyle("body"),
      color: colors.textSecondary,
      marginTop: 8,
    },
  });
