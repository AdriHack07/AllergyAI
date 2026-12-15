import { render, screen } from "@testing-library/react-native";
import type { ContextSnapshot } from "core";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import { aqiBand, ContextCard } from "../features/episodes/ContextCard";

jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

const ok: ContextSnapshot = {
  status: "ok",
  temperature_c: 14,
  humidity_pct: 52,
  wind_kmh: 12,
  precipitation_mm: 0,
  pressure_hpa: 1016,
  pollen_grains_m3: {
    alder: 5,
    birch: 310,
    grass: 4,
    mugwort: 0,
    olive: 0,
    ragweed: 0,
  },
  pollen_status: "ok",
  european_aqi: 34,
  source: "mock",
  attribution: "Weather data by Open-Meteo.com; CAMS ENSEMBLE",
};

async function show(
  context: ContextSnapshot | null,
  hasLocation = true,
  locale: "en" | "de" = "en",
) {
  await render(
    <AppProviders locale={locale} backend={createMockBackend(memoryStore())}>
      <ContextCard
        context={context}
        hasLocation={hasLocation}
        startedAt="2026-04-14T08:30:00Z"
      />
    </AppProviders>,
  );
}

describe("ContextCard", () => {
  it("shows values with units and the attribution whenever values are shown", async () => {
    await show(ok);
    expect(screen.getByText("14 °C")).toBeTruthy();
    expect(screen.getByText("310 grains/m³")).toBeTruthy();
    expect(screen.getByText("34 · fair")).toBeTruthy();
    expect(screen.getByTestId("context-attribution").props.children).toMatch(
      /Open-Meteo\.com; CAMS ENSEMBLE/,
    );
  });

  it("says pollen is out of coverage instead of showing zeros", async () => {
    await show({
      ...ok,
      pollen_grains_m3: null,
      pollen_status: "out_of_coverage",
    });
    expect(screen.getByTestId("pollen-unavailable")).toBeTruthy();
    expect(screen.queryByText(/grains\/m³/)).toBeNull();
    expect(screen.getByTestId("context-attribution")).toBeTruthy();
  });

  it("shows 'Not available' for missing single values, never a blank or zero", async () => {
    await show({ ...ok, pressure_hpa: null });
    expect(screen.getByText("Not available")).toBeTruthy();
  });

  const unavailable: ContextSnapshot = {
    status: "unavailable",
    reason: "provider_unavailable",
  };
  it.each([
    [unavailable, true, /couldn't be loaded/],
    [null, false, /No location was saved/],
  ] as [ContextSnapshot | null, boolean, RegExp][])(
    "shows the unavailable state, never zeros (%#)",
    async (context, hasLocation, text) => {
      await show(context, hasLocation);
      expect(screen.getByTestId("context-unavailable")).toBeTruthy();
      expect(screen.getByText(text)).toBeTruthy();
      expect(screen.queryByText(/°C|grains|hPa/)).toBeNull();
      expect(screen.queryByTestId("context-attribution")).toBeNull();
    },
  );

  it("is translated", async () => {
    await show(ok, true, "de");
    expect(screen.getByText("Wetter, Pollen und Luftqualität")).toBeTruthy();
    expect(screen.getByText("Birke")).toBeTruthy();
  });

  it("maps AQI to EEA bands", () => {
    expect([10, 20, 35, 55, 75, 95, 140].map(aqiBand)).toEqual([
      "good",
      "good",
      "fair",
      "moderate",
      "poor",
      "veryPoor",
      "extremelyPoor",
    ]);
  });
});
