import { roundLocation } from "core";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { type Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { textStyle } from "../../theme/typography";
import { ListGroup, ListRow } from "../../components/ListGroup";
import { KNOWN_ALLERGIES, usePreferences, type Profile } from "../../profile";
import { triggerLabel } from "../report/demoReport";
import { LocationPicker } from "../location/LocationPicker";
import { track } from "../../usage";
import { LANGUAGES } from "./languages";

function useChange() {
  const { profile, update } = usePreferences();
  const [failed, setFailed] = useState(false);
  const change = async (next: Partial<Profile>) => {
    setFailed(!(await update(next)));
  };
  return { profile, change, failed };
}

function SaveFailed() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  return (
    <Text style={styles.error} role="alert">
      {`⚠ ${t("settings.saveFailed")}`}
    </Text>
  );
}

export function LanguagePage() {
  const { t } = useTranslation();
  const { profile, change, failed } = useChange();
  return (
    <View role="radiogroup" aria-label={t("settings.language")}>
      <ListGroup>
        {LANGUAGES.map((l) => (
          <ListRow
            key={l.code}
            label={l.label}
            selected={profile.locale === l.code}
            radio
            onPress={() => {
              track("feature_used", { feature: "language" });
              void change({ locale: l.code });
            }}
            testID={`locale-${l.code}`}
          />
        ))}
      </ListGroup>
      {failed && <SaveFailed />}
    </View>
  );
}

export function UnitsPage() {
  const { t } = useTranslation();
  const { profile, change, failed } = useChange();
  return (
    <View role="radiogroup" aria-label={t("settings.units")}>
      <ListGroup>
        {(["metric", "imperial"] as const).map((u) => (
          <ListRow
            key={u}
            label={t(`settings.${u}`)}
            selected={profile.units === u}
            radio
            onPress={() => void change({ units: u })}
            testID={`units-${u}`}
          />
        ))}
      </ListGroup>
      {failed && <SaveFailed />}
    </View>
  );
}

export function HomePage() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const { profile, change, failed } = useChange();
  return (
    <View style={styles.group}>
      <LocationPicker
        label={null}
        value={
          profile.home
            ? {
                coords: roundLocation({
                  lat: profile.home.lat,
                  lon: profile.home.lon,
                }),
                source: "manual_place",
                placeName: profile.home.placeName,
              }
            : null
        }
        onChange={(loc) =>
          void change({
            home: loc
              ? {
                  lat: loc.coords.lat,
                  lon: loc.coords.lon,
                  placeName: loc.placeName,
                }
              : null,
          })
        }
      />
      <Text style={styles.footnote}>{t("settings.homeHint")}</Text>
      {failed && <SaveFailed />}
    </View>
  );
}

/** AAI-170: what is already known needs less proof in the analysis. */
export function AllergiesPage() {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  const { profile, change, failed } = useChange();
  const known = profile.knownAllergies ?? [];
  return (
    <View style={styles.group}>
      <View role="group" aria-label={t("settings.allergies")}>
        <ListGroup>
          {KNOWN_ALLERGIES.map((id) => (
            <ListRow
              key={id}
              label={triggerLabel(id, [], t)}
              selected={known.includes(id)}
              checkbox
              onPress={() =>
                void change({
                  knownAllergies: KNOWN_ALLERGIES.filter((a) =>
                    a === id ? !known.includes(a) : known.includes(a),
                  ),
                })
              }
              testID={`allergy-${id}`}
            />
          ))}
        </ListGroup>
      </View>
      <Text style={styles.footnote}>{t("settings.allergiesHint")}</Text>
      {failed && <SaveFailed />}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    group: { gap: 12 },
    footnote: {
      ...textStyle("subhead"),
      color: colors.textSecondary,
      paddingHorizontal: 4,
    },
    error: { ...textStyle("headline"), color: colors.danger },
  });
