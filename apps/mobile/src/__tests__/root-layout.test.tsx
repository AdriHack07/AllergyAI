import { renderRouter, screen } from "expo-router/testing-library";
import * as Localization from "expo-localization";

jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en" }]),
}));

const mockedGetLocales = Localization.getLocales as jest.Mock;

describe("root layout", () => {
  it.each([
    ["en", "Welcome", "Continue"],
    ["de", "Willkommen", "Weiter"],
  ])("renders onboarding in %s", async (languageCode, title, cta) => {
    mockedGetLocales.mockReturnValue([{ languageCode }]);
    await renderRouter("./app", { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: title })).toBeTruthy();
    expect(screen.getByRole("button", { name: cta })).toBeTruthy();
  });

  it("falls back to English for unsupported device locales", async () => {
    mockedGetLocales.mockReturnValue([{ languageCode: "fr" }]);
    await renderRouter("./app", { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: "Welcome" })).toBeTruthy();
  });

  it("renders a tab placeholder screen", async () => {
    mockedGetLocales.mockReturnValue([{ languageCode: "de" }]);
    await renderRouter("./app", { initialUrl: "/settings" });
    expect(
      await screen.findByRole("header", { name: "Einstellungen" }),
    ).toBeTruthy();
  });
});
