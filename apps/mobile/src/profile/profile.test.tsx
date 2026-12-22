import { fireEvent, render, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import { memoryStore } from "../backend/mock";
import { ContextCard } from "../features/episodes/ContextCard";
import { createMockProfileStore } from "./mock";
import { displayValue } from "./units";

jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en" }]),
}));

let mockStore = createMockProfileStore(memoryStore());
jest.mock("./create", () => ({ createProfileStore: () => mockStore }));
jest.mock("../consent/create", () => ({
  createConsentStore: () =>
    jest
      .requireActual<typeof import("../consent/mock")>("../consent/mock")
      .createGrantedMockConsentStore(),
}));
jest.mock("../auth/create", () => ({
  createAuth: () =>
    jest
      .requireActual<typeof import("../auth/mock")>("../auth/mock")
      .createMockAuth(),
}));

describe("profile and settings (AAI-014)", () => {
  beforeEach(() => {
    mockStore = createMockProfileStore(memoryStore());
  });

  it("changing the language in Settings re-renders the app in German and saves it", async () => {
    await renderRouter("./app", { initialUrl: "/settings" });
    expect(
      await screen.findByRole("header", { name: "You & your data" }),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("locale-de"));
    expect(
      await screen.findByRole("header", { name: "Du & deine Daten" }),
    ).toBeTruthy();
    expect(screen.getByText("Sprache")).toBeTruthy();
    const saved = await mockStore.load();
    expect(saved.ok && saved.value?.locale).toBe("de");
  });

  it("a saved German profile is applied after sign-in", async () => {
    await mockStore.save({
      locale: "de",
      units: "metric",
      timezone: "Europe/Vienna",
      home: null,
    });
    await renderRouter("./app", { initialUrl: "/settings" });
    expect(
      await screen.findByRole("header", { name: "Du & deine Daten" }),
    ).toBeTruthy();
  });

  it("imperial units change the context card display", async () => {
    await mockStore.save({
      locale: "en",
      units: "imperial",
      timezone: "UTC",
      home: null,
    });
    await render(
      <AppProviders
        locale="en"
        auth={createMockAuth()}
        profileStore={mockStore}
      >
        <ContextCard
          hasLocation
          startedAt="2026-04-14T07:30:00.000Z"
          context={{
            status: "ok",
            temperature_c: 20,
            humidity_pct: 50,
            wind_kmh: 16.09344,
            precipitation_mm: 25.4,
            pressure_hpa: 1015,
            pollen_grains_m3: null,
            european_aqi: null,
            source: "mock",
            attribution: "Weather data by Open-Meteo.com",
          }}
        />
      </AppProviders>,
    );
    expect(await screen.findByText("68 °F")).toBeTruthy();
    expect(screen.getByText("10 mph")).toBeTruthy();
    expect(screen.getByText("1 in")).toBeTruthy();
  });

  it("converts only for display", () => {
    expect(displayValue("temperature", 0, "imperial")).toEqual({
      value: 32,
      unit: "°F",
    });
    expect(displayValue("wind", 10, "metric")).toEqual({
      value: 10,
      unit: "km/h",
    });
  });

  it("rejects an unrounded home location", async () => {
    const r = await mockStore.save({
      locale: "en",
      units: "metric",
      timezone: "UTC",
      home: { lat: 48.2083, lon: 16.37, placeName: null },
    });
    expect(r).toEqual({ ok: false, error: "invalid_input" });
  });
});
