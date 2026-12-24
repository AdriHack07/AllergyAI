import type { CheckIn, Episode } from "core";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Chip } from "../../components/Chip";
import { Text } from "../../components/Text";
import { EXPOSURE_CHIPS, type ExposureKey } from "./form";

/** What an entry says about its surroundings; both parts are always saved together. */
export type Around = Pick<Episode & CheckIn, "exposures" | "exposures_noted">;

/**
 * "Around you" after an entry is saved (AAI-152), the same for good and bad days. Without it
 * the analysis can't compare what people log themselves. Optional, one tap each, saves at once.
 */
export function AroundYou({
  value,
  onChange,
}: {
  value: Around;
  onChange: (next: Around) => void;
}) {
  const { t } = useTranslation();
  const has = (key: ExposureKey) => value.exposures.some((e) => e.item === key);
  const none = value.exposures.length === 0 && value.exposures_noted === true;
  return (
    <View style={styles.box} testID="around">
      <Text variant="headline" role="heading" aria-level={2}>
        {t("today.around")}
      </Text>
      <View style={styles.chips} role="group" aria-label={t("today.around")}>
        {EXPOSURE_CHIPS.map(({ key, category }) => (
          <Chip
            key={key}
            role="checkbox"
            label={t(`log.exposure.${key}`)}
            selected={has(key)}
            onPress={() => {
              const exposures = has(key)
                ? value.exposures.filter((e) => e.item !== key)
                : [...value.exposures, { category, item: key }];
              // Taking the last one back is not the same as answering "none".
              onChange({ exposures, exposures_noted: exposures.length > 0 });
            }}
            testID={`around-${key}`}
          />
        ))}
        <Chip
          role="checkbox"
          label={t("today.aroundNone")}
          selected={none}
          onPress={() => {
            onChange({ exposures: [], exposures_noted: !none });
          }}
          testID="around-none"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 4, paddingHorizontal: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 8 },
});
