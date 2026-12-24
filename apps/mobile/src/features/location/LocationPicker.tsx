import type { RoundedCoords } from "core";
import type { TFunction } from "i18next";
import type { Place, PlaceSearch } from "providers";
import { useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button";
import { Chip } from "../../components/Chip";
import { MIN_TOUCH_TARGET, type Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { textStyle } from "../../theme/typography";
import { defaultPlaceSearch, locateDevice, type Locate } from "./locate";

export interface ChosenLocation {
  coords: RoundedCoords;
  source: "gps_rounded" | "manual_place" | "home";
  /** Place name for manual choices; null for device location. */
  placeName: string | null;
}

/** Stored entries keep no place name, only how the place was chosen. */
export function locationName(value: ChosenLocation, t: TFunction): string {
  if (value.placeName !== null) return value.placeName;
  if (value.source === "home") return t("history.atHome");
  return t(
    value.source === "gps_rounded"
      ? "log.location.current"
      : "log.location.chosen",
  );
}

interface LocationPickerProps {
  value: ChosenLocation | null;
  onChange: (value: ChosenLocation | null) => void;
  locate?: Locate;
  placeSearch?: PlaceSearch;
  /** Heading above the picker; defaults to the Log screen's question, null hides it. */
  label?: string | null;
}

export function LocationPicker({
  value,
  onChange,
  locate = locateDevice,
  placeSearch,
  label,
}: LocationPickerProps) {
  const styles = useStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const heading = label === undefined ? t("log.location.label") : label;
  const search = useMemo(
    () => placeSearch ?? defaultPlaceSearch(i18n.language),
    [placeSearch, i18n.language],
  );
  const [status, setStatus] = useState<"idle" | "locating" | "failed">("idle");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);

  const useDevice = async () => {
    setStatus("locating");
    const r = await locate();
    if (r.ok) {
      setStatus("idle");
      onChange({ coords: r.value, source: "gps_rounded", placeName: null });
    } else {
      setStatus("failed");
    }
  };

  const runSearch = async (text: string) => {
    setQuery(text);
    if (text.trim().length < 2) {
      setResults(null);
      return;
    }
    setResults(await search.search(text));
  };

  if (value)
    return (
      <View style={styles.group}>
        {heading !== null && <Text style={styles.label}>{heading}</Text>}
        <Text style={styles.value} testID="location-chosen">
          {`📍 ${locationName(value, t)}`}
        </Text>
        <Text style={styles.hint}>{t("log.location.privacy")}</Text>
        <Button
          label={t("log.location.remove")}
          variant="secondary"
          onPress={() => {
            onChange(null);
          }}
          testID="location-remove"
        />
      </View>
    );

  return (
    <View style={styles.group}>
      {heading !== null && <Text style={styles.label}>{heading}</Text>}
      <Button
        label={
          status === "locating"
            ? t("log.location.locating")
            : t("log.location.useMine")
        }
        variant="secondary"
        onPress={() => void useDevice()}
        testID="location-use-mine"
      />
      {status === "failed" && (
        <Text style={styles.notice} role="alert" testID="location-failed">
          {`ℹ ${t("log.location.failed")}`}
        </Text>
      )}
      <Text style={styles.hint} nativeID="place-search-label">
        {t("log.location.search")}
      </Text>
      <TextInput
        accessibilityLabel={t("log.location.search")}
        aria-labelledby="place-search-label"
        value={query}
        onChangeText={(text) => void runSearch(text)}
        placeholder={t("log.location.searchPlaceholder")}
        style={styles.input}
        testID="place-search"
      />
      {results !== null && results.length === 0 && (
        <Text style={styles.hint}>{t("log.location.noResults")}</Text>
      )}
      {results !== null && results.length > 0 && (
        <View style={styles.chips}>
          {results.slice(0, 5).map((place) => (
            <Chip
              key={place.id}
              role="radio"
              selected={false}
              label={`${place.name} (${place.country})`}
              onPress={() => {
                onChange({
                  coords: place.coords,
                  source: "manual_place",
                  placeName: place.name,
                });
              }}
              testID={`place-${place.id}`}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    group: { gap: 8 },
    label: { ...textStyle("headline"), color: colors.text },
    value: { ...textStyle("headline"), color: colors.text },
    hint: { ...textStyle("subhead"), color: colors.textSecondary },
    notice: { ...textStyle("body"), color: colors.text },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    input: {
      ...textStyle("body"),
      minHeight: MIN_TOUCH_TARGET,
      borderWidth: 1,
      borderColor: colors.chevron,
      borderRadius: 8,
      paddingHorizontal: 16,
      color: colors.text,
      backgroundColor: colors.bg,
    },
  });
