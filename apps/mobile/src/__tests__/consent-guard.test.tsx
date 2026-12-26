import { fireEvent } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { createMockConsentStore } from "../consent/mock";
import type { ConsentStore } from "../consent/types";
import { memoryStore } from "../backend/mock";
import { WIPED_FLAG } from "../features/deletion/demoWipe";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en" }]),
}));

// Signed in (demo auth), so only the consent guard is under test.
jest.mock("../auth/create", () => ({
  createAuth: () =>
    jest
      .requireActual<typeof import("../auth/mock")>("../auth/mock")
      .createMockAuth(),
}));

let mockConsents: ConsentStore = createMockConsentStore(memoryStore());
jest.mock("../consent/create", () => ({
  createConsentStore: () => mockConsents,
}));

describe("consent guard (AAI-013)", () => {
  beforeEach(() => {
    mockConsents = createMockConsentStore(memoryStore());
  });

  it.each(["/log", "/timeline", "/report", "/trigger", "/profile/data"])(
    "without health consent %s is unreachable and shows the consent screen",
    async (url) => {
      await renderRouter("./app", { initialUrl: url });
      expect(
        await screen.findByRole("header", { name: "Your consent" }),
      ).toBeTruthy();
      expect(
        screen.queryByRole("header", { name: "How are you feeling?" }),
      ).toBeNull();
    },
  );

  it("boxes start unticked and Continue needs the health box", async () => {
    await renderRouter("./app", { initialUrl: "/log" });
    await screen.findByRole("header", { name: "Your consent" });
    expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(3);
    expect(screen.queryAllByRole("checkbox", { checked: true })).toHaveLength(
      0,
    );
    await fireEvent.press(screen.getByTestId("consent-continue"));
    expect(
      screen.queryByRole("header", { name: "How are you feeling?" }),
    ).toBeNull();
    const records = await mockConsents.list();
    expect(records.ok && records.value).toEqual([]);
  });

  it("granting health consent only opens Log after setup and records just that consent", async () => {
    await renderRouter("./app", { initialUrl: "/log" });
    await fireEvent.press(await screen.findByTestId("consent-health_data"));
    await fireEvent.press(screen.getByTestId("consent-continue"));
    // Both setup questions can be skipped (AAI-180).
    await screen.findByRole("header", { name: "Where's home?" });
    await fireEvent.press(screen.getByTestId("setup-skip"));
    await screen.findByRole("header", { name: "When should we ask?" });
    await fireEvent.press(screen.getByTestId("setup-skip"));
    expect(
      await screen.findByRole("header", { name: "How are you feeling?" }),
    ).toBeTruthy();
    const records = await mockConsents.list();
    expect(records.ok && records.value.map((r) => r.consent_type)).toEqual([
      "health_data",
    ]);
  });

  it("withdrawing health consent in Settings closes Log again", async () => {
    await mockConsents.grant(["health_data", "ai_processing"]);
    await renderRouter("./app", { initialUrl: "/profile/privacy" });
    expect(await screen.findByText("AI reports: consent given")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("consent-toggle-ai_processing"));
    expect(await screen.findByText("AI reports: no consent")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("consent-toggle-health_data"));
    expect(
      await screen.findByRole("header", { name: "Your consent" }),
    ).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Profile" })).toBeNull();
  });

  it("after a wipe, confirms the deletion on the consent screen (AAI-033)", async () => {
    const flags = new Map([[WIPED_FLAG, "1"]]);
    Object.assign(globalThis, {
      sessionStorage: {
        getItem: (k: string) => flags.get(k) ?? null,
        removeItem: (k: string) => flags.delete(k),
      },
    });
    try {
      await renderRouter("./app", { initialUrl: "/settings" });
      expect(await screen.findByTestId("wipe-done")).toHaveTextContent(
        "Everything was deleted from this device.",
      );
      expect(screen.getByRole("header", { name: "Your consent" })).toBeTruthy();
      expect(screen.queryByRole("header", { name: "Profile" })).toBeNull();
      expect(flags.size).toBe(0);
    } finally {
      Reflect.deleteProperty(globalThis, "sessionStorage");
    }
  });

  it("Report asks for AI consent when only health consent is given", async () => {
    await mockConsents.grant(["health_data"]);
    await renderRouter("./app", { initialUrl: "/report" });
    expect(await screen.findByText("Consent needed for reports")).toBeTruthy();
  });
});
