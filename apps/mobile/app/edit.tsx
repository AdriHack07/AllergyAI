import { useLocalSearchParams, useRouter } from "expo-router";
import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useBackend } from "../src/backend";
import { Card } from "../src/components/Card";
import { Screen } from "../src/components/Screen";
import { StateMessage } from "../src/components/StateMessage";
import { useEpisode } from "../src/features/episodes/useEpisode";
import { EpisodeForm } from "../src/features/log/EpisodeForm";
import { EXPOSURE_CHIPS, formFromEpisode } from "../src/features/log/form";
import { textStyle } from "../src/theme/typography";
import { useTheme } from "../src/theme/useTheme";
import { ConsentGate } from "../src/consent/ConsentGate";

function EditEpisode() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const backend = useBackend();
  const { state } = useEpisode(id);

  if (state.kind === "loading")
    return (
      <Screen title={t("episode.editTitle")}>
        <Card>
          <Text style={{ ...textStyle("body"), color: colors.text }}>
            {t("common.loading")}
          </Text>
        </Card>
      </Screen>
    );
  if (state.kind === "error")
    return (
      <Screen title={t("episode.editTitle")}>
        <StateMessage
          icon="search"
          title={t("episode.notFoundTitle")}
          body={t("episode.notFoundBody")}
          action={{
            label: t("episode.backToTimeline"),
            onPress: () => {
              router.replace("/timeline");
            },
          }}
        />
      </Screen>
    );

  const existing = state.episode;
  return (
    <Screen title={t("episode.editTitle")}>
      <EpisodeForm
        key={existing.updated_at}
        initial={formFromEpisode(existing)}
        submitLabel={t("episode.saveChanges")}
        onSubmit={async (input) => {
          const r = await backend.updateEpisode(existing.id, {
            ...input,
            // Fields the form doesn't edit keep their stored values; the backend refreshes context.
            timezone: existing.timezone,
            onset_to_peak_minutes: existing.onset_to_peak_minutes,
            exposures: [
              ...input.exposures,
              // Exposures that aren't quick chips (e.g. from imports) are kept.
              ...existing.exposures.filter(
                (e) => !EXPOSURE_CHIPS.some((c) => c.key === e.item),
              ),
            ],
          });
          if (r.ok)
            router.replace({
              pathname: "/episode",
              params: { id: existing.id },
            });
          return r.ok;
        }}
      />
    </Screen>
  );
}

/** Health data: needs consent (AAI-013). */
export default function GatedEditEpisode() {
  return (
    <ConsentGate>
      <EditEpisode />
    </ConsentGate>
  );
}
