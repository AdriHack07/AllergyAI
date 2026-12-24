import { renderRouter, screen } from "expo-router/testing-library";
import * as Localization from "expo-localization";

// These suites test other guards; consent is granted (AAI-013 has its own test).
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

// Tab screens need a session (AAI-012); the demo mock starts signed in.
jest.mock("../auth/create", () => ({
  createAuth: () =>
    jest
      .requireActual<typeof import("../auth/mock")>("../auth/mock")
      .createMockAuth(),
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
    expect(await screen.findByRole("header", { name: "Profil" })).toBeTruthy();
  });
});
