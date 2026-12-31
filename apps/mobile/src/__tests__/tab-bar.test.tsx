import { renderRouter, screen, within } from "expo-router/testing-library";
import { Dimensions } from "react-native";
import { maxLabelScale } from "../components/TabBar";

jest.mock("../consent/create", () => ({
  createConsentStore: () =>
    jest
      .requireActual<typeof import("../consent/mock")>("../consent/mock")
      .createGrantedMockConsentStore(),
}));
jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en" }]),
}));
jest.mock("../auth/create", () => ({
  createAuth: () =>
    jest
      .requireActual<typeof import("../auth/mock")>("../auth/mock")
      .createMockAuth({ signedIn: true }),
}));

const EN = ["Today", "History", "Analysis", "Profile"];
const DE = ["Heute", "Verlauf", "Analyse", "Profil"];

describe("maxLabelScale", () => {
  it.each([320, 390, 430])(
    "keeps the longest label whole at %i pt",
    (width) => {
      const tab = (width - 40) / 4;
      for (const labels of [EN, DE]) {
        const longest = Math.max(...labels.map((l) => l.length));
        const scale = maxLabelScale(labels, width);
        expect(scale).toBeGreaterThanOrEqual(1);
        expect(longest * 0.6 * 10 * scale).toBeLessThanOrEqual(tab);
      }
    },
  );

  it("stops growing before the bar would get taller", () => {
    expect(maxLabelScale(EN, 1000)).toBe(1.6);
  });
});

describe("TabBar", () => {
  const window = Dimensions.get("window");
  afterEach(() => {
    Dimensions.set({ window });
  });

  it.each([
    [390, true],
    [319, false],
  ])("at %i pt shows labels: %s", async (width, shown) => {
    Dimensions.set({ window: { ...window, width } });
    await renderRouter("./app", { initialUrl: "/log" });
    for (const label of EN) {
      // The label is the accessible name whether or not it is drawn.
      expect(await screen.findByRole("tab", { name: label })).toBeTruthy();
      const tab = within(screen.getByRole("tab", { name: label }));
      expect(tab.queryByText(label) !== null).toBe(shown);
    }
    expect(screen.getAllByRole("tab")).toHaveLength(EN.length);
  });
});
