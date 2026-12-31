import { act, fireEvent } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { createMockAuth } from "../auth/mock";
import type { AuthClient } from "../auth/types";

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

let mockAuth: AuthClient = createMockAuth({ signedIn: false });
jest.mock("../auth/create", () => ({ createAuth: () => mockAuth }));

describe("auth guard (AAI-012)", () => {
  beforeEach(() => {
    mockAuth = createMockAuth({ signedIn: false });
  });

  it.each(["/log", "/timeline", "/settings"])(
    "signed-out user opening %s lands on onboarding",
    async (url) => {
      await renderRouter("./app", { initialUrl: url });
      expect(
        await screen.findByRole("header", {
          name: "What might be behind your bad days?",
        }),
      ).toBeTruthy();
      expect(screen.queryByRole("header", { name: "Profile" })).toBeNull();
    },
  );

  it("signed-out user can reach sign-in, and signing in opens the app", async () => {
    await renderRouter("./app", { initialUrl: "/sign-in" });
    expect(await screen.findByRole("header", { name: "Sign in" })).toBeTruthy();
    await fireEvent.changeText(
      screen.getByTestId("auth-email"),
      "a@example.org",
    );
    await fireEvent.press(screen.getByTestId("auth-send"));
    await fireEvent.changeText(
      await screen.findByTestId("auth-code"),
      "123456",
    );
    await fireEvent.press(screen.getByTestId("auth-verify"));
    expect(
      await screen.findByRole("header", { name: "How are you feeling?" }),
    ).toBeTruthy();
  });

  it("shows a translated error for a bad email", async () => {
    await renderRouter("./app", { initialUrl: "/sign-in" });
    await fireEvent.changeText(await screen.findByTestId("auth-email"), "nope");
    await fireEvent.press(screen.getByTestId("auth-send"));
    expect(
      await screen.findByText("⚠ Please enter a valid email address."),
    ).toBeTruthy();
  });

  it("signed-in user cannot open sign-in, and signing out returns to onboarding", async () => {
    mockAuth = createMockAuth();
    await renderRouter("./app", { initialUrl: "/sign-in" });
    expect(
      await screen.findByRole("header", { name: "How are you feeling?" }),
    ).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Sign in" })).toBeNull();
    await renderRouter("./app", { initialUrl: "/settings" });
    expect(await screen.findByRole("header", { name: "Profile" })).toBeTruthy();
    await act(async () => {
      await mockAuth.signOut();
    });
    expect(
      await screen.findByRole("header", {
        name: "What might be behind your bad days?",
      }),
    ).toBeTruthy();
  });
});
