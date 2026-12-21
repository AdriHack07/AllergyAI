import { POLLEN_TYPES, type ContextSnapshot } from "core";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { MetricCard } from "../../components/MetricCard";
import { Text } from "../../components/Text";
import { isLocale } from "../../i18n";
import { displayValue, useUnits } from "../../profile";
import { radii, type Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { useTheme } from "../../theme/useTheme";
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
      <Text variant="headline">{value}</Text>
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
  const { colors } = useTheme();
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
        <Text variant="headline" role="heading" aria-level={2}>
          {t("context.title")}
        </Text>
        <Text>{`ℹ ${t(`context.state.${reason}`)}`}</Text>
      </View>
    );
  }

  const missing = t("context.notAvailable");
  const measure = (
    v: number | null,
    kind: Parameters<typeof displayValue>[0],
    digits = 0,
  ) => {
    if (v === null) return null;
    const d = displayValue(kind, v, units);
    return { value: num(d.value, digits), unit: ` ${d.unit}` };
  };
  const show = (...args: Parameters<typeof measure>) => {
    const m = measure(...args);
    return m ? `${m.value}${m.unit}` : missing;
  };
  const pollen = context.pollen_grains_m3;
  const pollenRows = pollen
    ? POLLEN_TYPES.map((type) => ({ type, value: pollen[type] })).sort(
        (a, b) => b.value - a.value,
      )
    : [];
  // The highest pollen type is the card's number, unless there is none at all.
  const topPollen =
    pollenRows[0] && pollenRows[0].value > 0 ? pollenRows[0] : null;
  const temperature = measure(context.temperature_c, "temperature", 1);
  const aqi = context.european_aqi;

  return (
    <View style={styles.wrap} testID="context-card">
      <View style={styles.heading}>
        <Text variant="headline" role="heading" aria-level={2}>
          {t("context.title")}
        </Text>
        <Text variant="subhead" style={styles.secondary}>
          {t("context.forTime", { time: formatDateTime(startedAt, locale) })}
        </Text>
      </View>

      <MetricCard
        icon={<Icon name="sun" size={17} color={colors.primary} />}
        title={t("context.weather")}
        hero={temperature ?? undefined}
        heroLabel={t("context.temperature")}
      >
        {!temperature && (
          <Row label={t("context.temperature")} value={missing} />
        )}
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
      </MetricCard>

      <MetricCard
        icon={<Icon name="flower" size={17} color={colors.primary} />}
        title={t("context.pollen")}
        hero={
          topPollen
            ? {
                value: num(topPollen.value),
                unit: ` ${t("context.grains")}`,
              }
            : undefined
        }
        heroLabel={
          topPollen ? t(`context.pollenType.${topPollen.type}`) : undefined
        }
      >
        {pollen ? (
          pollenRows
            .slice(topPollen ? 1 : 0)
            .map(({ type, value }) => (
              <Row
                key={type}
                label={t(`context.pollenType.${type}`)}
                value={`${num(value)} ${t("context.grains")}`}
              />
            ))
        ) : (
          <Text testID="pollen-unavailable">
            {`ℹ ${t(
              context.pollen_status === "out_of_coverage"
                ? "context.pollenOutOfCoverage"
                : "context.pollenUnavailable",
            )}`}
          </Text>
        )}
      </MetricCard>

      <MetricCard
        icon={<Icon name="wind" size={17} color={colors.primary} />}
        title={t("context.airQuality")}
        hero={
          aqi === null
            ? undefined
            : {
                value: num(aqi),
                unit: ` · ${t(`context.aqiBand.${aqiBand(aqi)}`)}`,
              }
        }
        heroLabel={t("context.aqi")}
      >
        {aqi === null && <Row label={t("context.aqi")} value={missing} />}
      </MetricCard>

      <Text
        variant="footnote"
        style={styles.attribution}
        testID="context-attribution"
      >
        {`${t("context.source")}: ${context.source}. ${context.attribution}`}
      </Text>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    wrap: { gap: 12 },
    heading: { gap: 4, paddingHorizontal: 4 },
    card: {
      gap: 8,
      padding: 16,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: 16,
    },
    rowLabel: { color: colors.textSecondary, flexShrink: 1 },
    secondary: { color: colors.textSecondary },
    attribution: { color: colors.textSecondary, paddingHorizontal: 4 },
  });
