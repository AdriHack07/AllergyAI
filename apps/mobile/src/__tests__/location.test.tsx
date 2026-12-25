import { Slot } from "expo-router";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { err } from "core";
import { createMockPlaceSearch } from "providers";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import {
  LocationPicker,
  type ChosenLocation,
} from "../features/location/LocationPicker";
import { LogSheet } from "../features/log/LogSheet";
import { render } from "@testing-library/react-native";
import { reduceMotion } from "../test-utils/motion";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

beforeEach(reduceMotion);

describe("LocationPicker", () => {
  it("shows the city search when location is denied, and a city can be chosen", async () => {
    let chosen: ChosenLocation | null = null;
    await render(
      <AppProviders locale="en" backend={createMockBackend(memoryStore())}>
        <LocationPicker
          value={null}
          onChange={(v) => {
            chosen = v;
          }}
          locate={() => Promise.resolve(err("denied"))}
          placeSearch={createMockPlaceSearch()}
        />
      </AppProviders>,
    );
    await fireEvent.press(screen.getByTestId("location-use-mine"));
    expect(await screen.findByTestId("location-failed")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("place-search"), "Wien");
    await fireEvent.press(await screen.findByTestId("place-vienna"));
    expect(chosen).toMatchObject({
      coords: { lat: 48.21, lon: 16.37 },
      source: "manual_place",
      placeName: "Vienna",
    });
  });
});

describe("Log with location denied", () => {
  it("still saves the episode", async () => {
    const backend = createMockBackend(memoryStore());
    // Web geolocation is absent in Jest, so "Use my location" fails like a denial.
    await renderRouter(
      {
        _layout: () => (
          <AppProviders locale="en" backend={backend}>
            <Slot />
          </AppProviders>
        ),
        index: () => <LogSheet history={[]} onClose={() => undefined} />,
      },
      { initialUrl: "/" },
    );
    await fireEvent.press(await screen.findByTestId("add-location"));
    await fireEvent.press(await screen.findByTestId("location-use-mine"));
    expect(await screen.findByTestId("location-failed")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("part-done"));
    await fireEvent.press(screen.getByTestId("symptom-sneezing"));
    expect(await screen.findByText("Saved")).toBeTruthy();
    const list = await backend.listEpisodes();
    expect(list.ok && list.value.map((e) => e.location)).toEqual([null]);
  });
});
