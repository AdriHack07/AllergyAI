import { Slot } from "expo-router";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import type { Backend } from "../backend";
import LogScreen from "../../app/(tabs)/log";

jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "DE" }]),
}));

async function renderLog(backend: Backend, locale: "en" | "de" = "en") {
  await renderRouter(
    {
      _layout: () => (
        <AppProviders locale={locale} backend={backend}>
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
});
