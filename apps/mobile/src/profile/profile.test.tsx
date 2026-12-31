import { roundLocation } from "core";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import { memoryStore } from "../backend/mock";
import type { StoredEpisode } from "../backend";
import { EpisodeCard } from "../features/history/EntryCard";
import { AllergiesPage } from "../features/settings/PreferencePages";
import { createMockProfileStore } from "./mock";
import { displayValue } from "./units";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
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
    expect(await screen.findByRole("header", { name: "Profile" })).toBeTruthy();
    await fireEvent.press(screen.getByTestId("open-language"));
    await fireEvent.press(await screen.findByTestId("locale-de"));
    expect(await screen.findByRole("header", { name: "Sprache" })).toBeTruthy();
    await fireEvent.press(screen.getByTestId("screen-back"));
    expect(await screen.findByRole("header", { name: "Profil" })).toBeTruthy();
    expect(screen.getByText("Deutsch")).toBeTruthy();
    const saved = await mockStore.load();
    expect(saved.ok && saved.value?.locale).toBe("de");
  });

  it("keeps what someone already knows they react to (AAI-170)", async () => {
    await render(
      <AppProviders
        locale="en"
        auth={createMockAuth()}
        profileStore={mockStore}
      >
        <AllergiesPage />
      </AppProviders>,
    );
    const birch = await screen.findByRole("checkbox", { name: "Birch pollen" });
    expect(birch).not.toBeChecked();
    await fireEvent.press(birch);
    await fireEvent.press(screen.getByTestId("allergy-animal.animals"));
    await fireEvent.press(screen.getByTestId("allergy-pollen.birch"));
    expect(screen.getByTestId("allergy-animal.animals")).toBeChecked();
    const saved = await mockStore.load();
    expect(saved.ok && saved.value?.knownAllergies).toEqual(["animal.animals"]);
  });

  it("a saved German profile is applied after sign-in", async () => {
    await mockStore.save({
      locale: "de",
      units: "metric",
      timezone: "Europe/Vienna",
      home: null,
    });
    await renderRouter("./app", { initialUrl: "/settings" });
    expect(await screen.findByRole("header", { name: "Profil" })).toBeTruthy();
  });

  it("imperial units change how an entry is shown", async () => {
    await mockStore.save({
      locale: "en",
      units: "imperial",
      timezone: "UTC",
      home: null,
    });
    const at = "2026-04-14T07:30:00.000Z";
    const episode: StoredEpisode = {
      id: "e1",
      started_at: at,
      timezone: "UTC",
      severity: 1,
      duration_minutes: null,
      onset_to_peak_minutes: null,
      symptoms: ["sneezing"],
      exposures: [],
      notes: "",
      location: {
        ...roundLocation({ lat: 48.21, lon: 16.37 }),
        source: "home",
      },
      context: {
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
      },
      red_flag: false,
      red_flag_rules: [],
      created_at: at,
      updated_at: at,
    };
    await render(
      <AppProviders
        locale="en"
        auth={createMockAuth()}
        profileStore={mockStore}
      >
        <EpisodeCard
          episode={episode}
          onEdit={() => undefined}
          onDelete={() => Promise.resolve(true)}
        />
      </AppProviders>,
    );
    expect(await screen.findByText("68 °F")).toBeTruthy();
  });

  it("converts only for display", () => {
    expect(displayValue("temperature", 0, "imperial")).toEqual({
      value: 32,
      unit: "°F",
    });
    expect(displayValue("wind", 16.09344, "imperial")).toEqual({
      value: 10,
      unit: "mph",
    });
    expect(displayValue("precipitation", 25.4, "imperial")).toEqual({
      value: 1,
      unit: "in",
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
      // @ts-expect-error raw values: the runtime check must still refuse them
      home: { lat: 48.2083, lon: 16.37, placeName: null },
    });
    expect(r).toEqual({ ok: false, error: "invalid_input" });
  });
});

it("accepts every rounded value, including ones floats can't hold exactly", async () => {
  // 0.07 * 100 is 7.000000000000001: an exact comparison would refuse it.
  const r = await createMockProfileStore(memoryStore()).save({
    locale: "en",
    units: "metric",
    timezone: "UTC",
    home: { ...roundLocation({ lat: 0.07, lon: 0.57 }), placeName: null },
  });
  expect(r.ok).toBe(true);
});
