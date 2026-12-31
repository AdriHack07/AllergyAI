import { renderRouter, screen } from "expo-router/testing-library";
import * as Localization from "expo-localization";
import { memoryStore } from "../backend/mock";
import {
  createGrantedMockConsentStore,
  createMockConsentStore,
} from "../consent/mock";

// Most of these start as someone who has set the app up; a new user has no consent yet.
let mockConsents = createGrantedMockConsentStore();
jest.mock("../consent/create", () => ({
  createConsentStore: () => mockConsents,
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

const newUser = () => createMockConsentStore(memoryStore());

describe("root layout", () => {
  beforeEach(() => {
    mockConsents = createGrantedMockConsentStore();
  });

  it("opens Today, not the welcome screen, for someone who has set it up", async () => {
    mockedGetLocales.mockReturnValue([{ languageCode: "en" }]);
    await renderRouter("./app", { initialUrl: "/" });
    expect(
      await screen.findByRole("header", { name: "How are you feeling?" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("header", {
        name: "What might be behind your bad days?",
      }),
    ).toBeNull();
  });

  it.each([
    ["en", "What might be behind your bad days?", "Continue"],
    ["de", "Was könnte hinter deinen schlechten Tagen stecken?", "Weiter"],
  ])("renders onboarding in %s", async (languageCode, title, cta) => {
    mockConsents = newUser();
    mockedGetLocales.mockReturnValue([{ languageCode }]);
    await renderRouter("./app", { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: title })).toBeTruthy();
    expect(screen.getByRole("button", { name: cta })).toBeTruthy();
  });

  it("falls back to English for unsupported device locales", async () => {
    mockConsents = newUser();
    mockedGetLocales.mockReturnValue([{ languageCode: "fr" }]);
    await renderRouter("./app", { initialUrl: "/" });
    expect(
      await screen.findByRole("header", {
        name: "What might be behind your bad days?",
      }),
    ).toBeTruthy();
  });

  it("renders a tab placeholder screen", async () => {
    mockedGetLocales.mockReturnValue([{ languageCode: "de" }]);
    await renderRouter("./app", { initialUrl: "/settings" });
    expect(await screen.findByRole("header", { name: "Profil" })).toBeTruthy();
  });
});
