import type { RoundedCoords } from "core";
import type { TFunction } from "i18next";
import type { Place, PlaceSearch } from "providers";
import { useEffect, useMemo, useState } from "react";
import {
  Keyboard,
  Linking,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { ListGroup, ListRow } from "../../components/ListGroup";
import { Text } from "../../components/Text";
import type { Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { useTheme } from "../../theme/useTheme";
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

/** Long enough to finish a word: only the text the person stops at is sent. */
const SEARCH_DELAY_MS = 300;

interface LocationPickerProps {
  value: ChosenLocation | null;
  onChange: (value: ChosenLocation | null) => void;
  /** Offered as one tap while nothing is chosen. */
  home?: ChosenLocation | null;
  locate?: Locate;
  placeSearch?: PlaceSearch;
  /** Heading above the picker; defaults to the Log screen's question, null hides it. */
  label?: string | null;
  /** Using the phone's location is the main action of the screen. */
  main?: boolean;
}

type Search =
  { kind: "idle" } | { kind: "offline" } | { kind: "found"; places: Place[] };

export function LocationPicker({
  value,
  onChange,
  home = null,
  locate = locateDevice,
  placeSearch,
  label,
  main = false,
}: LocationPickerProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const heading = label === undefined ? t("log.location.label") : label;
  const search = useMemo(
    () => placeSearch ?? defaultPlaceSearch(i18n.language),
    [placeSearch, i18n.language],
  );
  const [status, setStatus] = useState<
    "idle" | "locating" | "unavailable" | "denied"
  >("idle");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Search>({ kind: "idle" });

  useEffect(() => {
    if (query.trim().length < 2) return undefined;
    // An answer to an older text must not replace the one for the newer text.
    let current = true;
    const timer = setTimeout(() => {
      void search.search(query).then((places) => {
        if (current)
          setResult(places ? { kind: "found", places } : { kind: "offline" });
      });
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, search]);

  const useDevice = async () => {
    setStatus("locating");
    const r = await locate();
    if (r.ok) {
      setStatus("idle");
      onChange({ coords: r.value, source: "gps_rounded", placeName: null });
    } else {
      setStatus(r.error);
    }
  };

  if (value)
    return (
      <View style={styles.group}>
        {heading !== null && <Text variant="headline">{heading}</Text>}
        <View style={styles.chosen}>
          <Icon name="pin" size={20} color={colors.primary} />
          <Text variant="headline" style={styles.name} testID="location-chosen">
            {locationName(value, t)}
          </Text>
        </View>
        <Text variant="subhead" style={styles.hint}>
          {t("log.location.privacy")}
        </Text>
        <Button
          label={t("log.location.remove")}
          variant="secondary"
          onPress={() => {
            setQuery("");
            setResult({ kind: "idle" });
            onChange(null);
          }}
          testID="location-remove"
        />
      </View>
    );

  const failed = status === "denied" || status === "unavailable";
  return (
    <View style={styles.group}>
      {heading !== null && <Text variant="headline">{heading}</Text>}
      {home && (
        <Button
          label={locationName({ ...home, placeName: null }, t)}
          variant="secondary"
          onPress={() => {
            onChange(home);
          }}
          testID="location-home"
        />
      )}
      <Button
        label={
          status === "locating"
            ? t("log.location.locating")
            : t("log.location.useMine")
        }
        variant={main ? "primary" : "secondary"}
        onPress={() => void useDevice()}
        testID="location-use-mine"
      />
      {failed && (
        <Text role="alert" testID="location-failed">
          {t("log.location.failed")}
        </Text>
      )}
      {status === "denied" && Platform.OS !== "web" && (
        <Button
          label={t("log.location.openSettings")}
          variant="secondary"
          onPress={() => void Linking.openSettings()}
          testID="location-settings"
        />
      )}
      <Text variant="subhead" style={styles.hint} nativeID="place-search-label">
        {t("log.location.search")}
      </Text>
      <TextInput
        accessibilityLabel={t("log.location.search")}
        aria-labelledby="place-search-label"
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          if (text.trim().length < 2) setResult({ kind: "idle" });
        }}
        placeholder={t("log.location.searchPlaceholder")}
        placeholderTextColor={colors.textSecondary}
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="search"
        clearButtonMode="while-editing"
        style={styles.input}
        testID="place-search"
      />
      <View aria-live="polite">
        {result.kind === "offline" && (
          <Text variant="subhead" style={styles.hint} testID="place-offline">
            {t("log.location.offline")}
          </Text>
        )}
        {result.kind === "found" && result.places.length === 0 && (
          <Text variant="subhead" style={styles.hint}>
            {t("log.location.noResults")}
          </Text>
        )}
        {result.kind === "found" && result.places.length > 0 && (
          <ListGroup>
            {result.places.slice(0, 5).map((place) => (
              <ListRow
                key={place.id}
                label={place.name}
                value={[place.region, place.country].filter(Boolean).join(", ")}
                onPress={() => {
                  Keyboard.dismiss();
                  onChange({
                    coords: place.coords,
                    source: "manual_place",
                    placeName: place.name,
                  });
                }}
                testID={`place-${place.id}`}
              />
            ))}
          </ListGroup>
        )}
      </View>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    group: { gap: 8 },
    chosen: { flexDirection: "row", alignItems: "center", gap: 8 },
    name: { flexShrink: 1 },
    hint: { color: colors.textSecondary },
    input: {
      ...textStyle("body"),
      minHeight: 48,
      borderRadius: 14,
      paddingHorizontal: 16,
      color: colors.text,
      backgroundColor: colors.surface,
    },
  });
