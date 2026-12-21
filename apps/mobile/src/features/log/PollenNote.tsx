import { useTranslation } from "react-i18next";
import { InfoNote } from "../../components/InfoNote";
import { usePreferences } from "../../profile";
import type { ChosenLocation } from "../location/LocationPicker";
import { useHighPollen } from "./pollen";

/** Shown only when a pollen level is high at the chosen or home location. */
export function PollenNote({ location }: { location: ChosenLocation | null }) {
  const { t } = useTranslation();
  const { profile } = usePreferences();
  const type = useHighPollen(location?.coords ?? profile.home);
  if (!type) return null;
  const pollen = t(`demoReport.trigger.pollen.${type}`);
  const place = location ? location.placeName : profile.home?.placeName;
  return (
    <InfoNote
      icon="wind"
      testID="pollen-note"
      text={
        place
          ? t("log.pollenNote", { pollen, place })
          : t("log.pollenNoteHere", { pollen })
      }
    />
  );
}
