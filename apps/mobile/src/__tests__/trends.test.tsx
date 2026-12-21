import { Slot } from "expo-router";
import {
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import type { ContextSnapshot } from "core";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import type { EpisodeInput } from "../backend";
import { Animated, StyleSheet } from "react-native";
import { useReducedMotion } from "../theme/motion";
import TrendsScreen from "../../app/(tabs)/trends";

jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

jest.mock("../theme/motion", () => ({
  ...jest.requireActual<typeof import("../theme/motion")>("../theme/motion"),
  useReducedMotion: jest.fn(() => false),
}));

const scales = () =>
  screen
    .getAllByTestId(/^trend-(weekly|context)-bar$/, {
      includeHiddenElements: true,
    })
    .map((bar) => {
      const style = StyleSheet.flatten(bar.props.style) as {
        transform?: { scaleY?: number; scaleX?: number }[];
      };
      const t = style.transform?.[0];
      return t?.scaleY ?? t?.scaleX;
    });

const ctx = (birch: number): ContextSnapshot => ({
  status: "ok",
  temperature_c: 12,
  humidity_pct: 85,
  wind_kmh: 5,
  precipitation_mm: 0,
  pressure_hpa: 1015,
  pollen_grains_m3: {
    alder: 0,
    birch,
    grass: 0,
    mugwort: 0,
    olive: 0,
    ragweed: 0,
  },
  pollen_status: "ok",
  european_aqi: 30,
  source: "fixture",
  attribution: "fixture",
});

const daysAgo = (d: number) =>
  new Date(Date.now() - d * 86_400_000).toISOString();

const episode = (over: Partial<EpisodeInput>): EpisodeInput => ({
  location: over.context
    ? { lat: 48.21, lon: 16.37, source: "manual_place" }
    : null,
  started_at: daysAgo(1),
  timezone: "Europe/Vienna",
  severity: 1,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  context: null,
  red_flag_rules: [],
  ...over,
});

async function seeded(locale: "en" | "de" = "en") {
  const backend = createMockBackend(memoryStore());
  await backend.createEpisode(episode({ severity: 3, context: ctx(400) }));
  await backend.createEpisode(
    episode({
      severity: 2,
      context: ctx(300),
      started_at: daysAgo(8),
      symptoms: ["cough"],
    }),
  );
  await backend.createEpisode(
    episode({ severity: 1, context: ctx(10), started_at: daysAgo(15) }),
  );
  await backend.createEpisode(
    episode({ severity: 2, context: null, started_at: daysAgo(2) }),
  );
  await renderRouter(
    {
      _layout: () => (
        <AppProviders locale={locale} backend={backend}>
          <Slot />
        </AppProviders>
      ),
      trends: TrendsScreen,
      log: () => null,
    },
    { initialUrl: "/trends" },
  );
}

describe("Trends (AAI-031)", () => {
  it("each chart has a text alternative, as its accessible name and as visible text", async () => {
    await seeded();
    const weekly = await screen.findByTestId("trend-weekly");
    const name = String(weekly.props["aria-label"]);
    expect(name).toMatch(/^All symptoms: 4 episodes in the last 8 weeks\./);
    expect(screen.getByRole("image", { name })).toBeTruthy();
    expect(screen.getByText(name)).toBeTruthy();

    const context = screen.getByTestId("trend-context");
    const contextName = String(context.props["aria-label"]);
    expect(contextName).toBe(
      "Birch pollen on the day of each episode. Low: average severity 1 (1 episode); High: average severity 2.5 (2 episodes).",
    );
    expect(screen.getByRole("image", { name: contextName })).toBeTruthy();
    expect(
      screen.getByText("1 episode had no data for this and isn't counted."),
    ).toBeTruthy();
  });

  it("filters by symptom and switches the compared condition", async () => {
    await seeded();
    await fireEvent.press(await screen.findByTestId("trend-symptom-cough"));
    expect(
      String(screen.getByTestId("trend-weekly").props["aria-label"]),
    ).toMatch(/^Cough: 1 episode in the last 8 weeks/);
    await fireEvent.press(screen.getByTestId("trend-variable-humidity"));
    expect(
      String(screen.getByTestId("trend-context").props["aria-label"]),
    ).toBe(
      "Humidity on the day of each episode. High: average severity 2 (3 episodes).",
    );
  });

  it("is translated", async () => {
    await seeded("de");
    expect(await screen.findByText("Episoden pro Woche")).toBeTruthy();
    expect(screen.getByText(/nicht warum/)).toBeTruthy();
  });

  it("grows the bars once, not again when a filter changes", async () => {
    const stagger = jest.spyOn(Animated, "stagger");
    await seeded();
    await screen.findByTestId("trend-weekly");
    await waitFor(() => {
      expect(stagger).toHaveBeenCalledTimes(2); // one per chart
    });
    await fireEvent.press(screen.getByTestId("trend-symptom-cough"));
    await fireEvent.press(screen.getByTestId("trend-variable-humidity"));
    expect(stagger).toHaveBeenCalledTimes(2);
    stagger.mockRestore();
  });

  it("shows the bars at full size, without animation, with reduced motion", async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    const stagger = jest.spyOn(Animated, "stagger");
    await seeded();
    await screen.findByTestId("trend-weekly");
    // Zero weeks are static stubs with no transform.
    expect(new Set(scales().filter((v) => v !== undefined))).toEqual(
      new Set([1]),
    );
    expect(stagger).not.toHaveBeenCalled();
    stagger.mockRestore();
  });
});
