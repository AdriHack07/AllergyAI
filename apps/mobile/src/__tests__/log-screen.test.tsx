import { Slot } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import type { Backend } from "../backend";
import LogScreen, { greetingKey } from "../../app/(tabs)/log";
import { createMockProvider, type WeatherProvider } from "providers";
import { setPollenProvider } from "../features/log/pollen";
import { createMockAuth } from "../auth/mock";
import { createMockProfileStore } from "../profile/mock";

jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "DE" }]),
}));

async function renderLog(
  backend: Backend,
  locale: "en" | "de" = "en",
  home: string | null = null,
) {
  const profileStore = createMockProfileStore(memoryStore());
  if (home !== null)
    await profileStore.save({
      locale,
      units: "metric",
      timezone: "Europe/Vienna",
      home: { lat: 48.21, lon: 16.37, placeName: home },
    });
  await renderRouter(
    {
      _layout: () => (
        <AppProviders
          locale={locale}
          backend={backend}
          auth={createMockAuth()}
          profileStore={profileStore}
        >
          <Slot />
        </AppProviders>
      ),
      log: LogScreen,
      timeline: () => null,
    },
    { initialUrl: "/log" },
  );
}

describe("Log screen", () => {
  it("saves a minimal episode", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend);
    await fireEvent.press(await screen.findByTestId("symptom-sneezing"));
    await fireEvent.press(screen.getByTestId("severity-1"));
    await fireEvent.press(screen.getByTestId("save-episode"));
    expect(await screen.findByTestId("save-success")).toBeTruthy();
    expect(screen.queryByTestId("emergency-banner")).toBeNull();
    const list = await backend.listEpisodes();
    expect(list.ok && list.value.map((e) => e.symptoms)).toEqual([
      ["sneezing"],
    ]);
  });

  it("shows a translated error for a future start time and saves nothing", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend, "de");
    await fireEvent.press(await screen.findByTestId("symptom-sneezing"));
    await fireEvent.press(screen.getByTestId("severity-1"));
    await fireEvent.press(screen.getByTestId("onset-earlier"));
    const future = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const p = (n: number) => String(n).padStart(2, "0");
    await fireEvent.changeText(
      screen.getByTestId("custom-start"),
      `${String(future.getFullYear())}-${p(future.getMonth() + 1)}-${p(future.getDate())} ${p(future.getHours())}:${p(future.getMinutes())}`,
    );
    await fireEvent.press(screen.getByTestId("save-episode"));
    expect(
      await screen.findByText(/Der Beginn kann nicht in der Zukunft liegen/),
    ).toBeTruthy();
    const list = await backend.listEpisodes();
    expect(list.ok && list.value).toEqual([]);
  });

  it("renders the emergency banner before any other content for throat swelling", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend);
    await fireEvent.press(await screen.findByText("More symptoms"));
    await fireEvent.press(screen.getByTestId("symptom-throat_swelling"));
    await fireEvent.press(screen.getByTestId("severity-2"));
    await fireEvent.press(screen.getByTestId("save-episode"));
    const banner = await screen.findByTestId("emergency-banner");
    expect(banner).toBeTruthy();
    expect(
      screen.getByText(/call 112 or go to the nearest emergency/),
    ).toBeTruthy();
    // Banner comes before every other element, including the screen title.
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('"emergency-banner"')).toBeGreaterThan(-1);
    expect(tree.indexOf('"emergency-banner"')).toBeLessThan(
      tree.indexOf('"header"'),
    );
    const list = await backend.listEpisodes();
    expect(list.ok && list.value[0]?.red_flag).toBe(true);
  });

  it("shows severity words and announces the selected state", async () => {
    await renderLog(createMockBackend(memoryStore()));
    for (const word of ["None", "Mild", "Moderate", "Severe"])
      expect(await screen.findByText(word)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("severity-2"));
    await fireEvent.press(screen.getByTestId("symptom-cough"));
    expect(screen.getByRole("radio", { name: "Moderate" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Mild" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Cough" })).toBeChecked();
  });

  it("greets by local hour", () => {
    expect(
      [4, 5, 11, 12, 17, 18].map((h) => greetingKey(h).split(".").pop()),
    ).toEqual([
      "evening",
      "morning",
      "morning",
      "afternoon",
      "afternoon",
      "evening",
    ]);
  });
});

describe("Log screen pollen note", () => {
  /** The mock city context for Vienna with the given birch count and nothing else. */
  const birch = (count: number): WeatherProvider => ({
    name: "stub",
    async getContext(request) {
      const r = await createMockProvider().getContext(request);
      if (!r.ok || r.value.status !== "ok") return r;
      const none = {
        alder: 0,
        birch: count,
        grass: 0,
        mugwort: 0,
        olive: 0,
        ragweed: 0,
      };
      return { ok: true, value: { ...r.value, pollen_grains_m3: none } };
    },
  });
  afterEach(() => {
    setPollenProvider(undefined);
  });

  it("is shown when a level is high at the home location", async () => {
    setPollenProvider(birch(100));
    await renderLog(createMockBackend(memoryStore()), "en", "Vienna");
    expect(
      await screen.findByLabelText(
        "Birch pollen is high around Vienna today. Tissues handy?",
      ),
    ).toBeTruthy();
  });

  it("is hidden when the level is low", async () => {
    const provider = birch(99);
    const spy = jest.spyOn(provider, "getContext");
    setPollenProvider(provider);
    await renderLog(createMockBackend(memoryStore()), "en", "Vienna");
    await waitFor(() => {
      expect(spy).toHaveBeenCalled();
    });
    await act(() => spy.mock.results[0]?.value as Promise<unknown>);
    expect(screen.queryByTestId("pollen-note")).toBeNull();
  });

  it("is hidden when the level is unknown", async () => {
    setPollenProvider(null);
    await renderLog(createMockBackend(memoryStore()), "en", "Vienna");
    expect(await screen.findByTestId("save-episode")).toBeTruthy();
    expect(screen.queryByTestId("pollen-note")).toBeNull();
  });
});
