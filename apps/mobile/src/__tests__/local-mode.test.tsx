import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Slot } from "expo-router";
import { Linking } from "react-native";
import ConsentScreen from "../../app/consent";
import ReportScreen from "../../app/report";
import ProfilePageScreen from "../../app/profile/[page]";
import SettingsScreen from "../../app/(tabs)/settings";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createMockConsentStore } from "../consent/mock";
import { premiumStore } from "../test-utils/premium";
import { createMockProfileStore } from "../profile/mock";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

jest.mock("../legal/site.json", () => ({ site: "https://example.test" }));

/** The on-phone release (D28): no account, no AI, no demo wording. */
async function open(url: string, consented: boolean, premium = true) {
  const consent = createMockConsentStore(memoryStore());
  if (consented) await consent.grant(["health_data"]);
  await renderRouter(
    {
      _layout: () => (
        <AppProviders
          locale="en"
          auth={createMockAuth()}
          backend={createMockBackend(memoryStore(), undefined, null, "local")}
          consentStore={consent}
          profileStore={createMockProfileStore(memoryStore())}
          premiumStore={premiumStore(premium)}
        >
          <Slot />
        </AppProviders>
      ),
      consent: ConsentScreen,
      report: ReportScreen,
      settings: SettingsScreen,
      "profile/[page]": ProfilePageScreen,
    },
    { initialUrl: url },
  );
}

describe("on-phone release screens", () => {
  it("asks only for the health data consent", async () => {
    await open("/consent", false);
    expect(await screen.findByTestId("consent-health_data")).toBeTruthy();
    expect(screen.queryByTestId("consent-ai_processing")).toBeNull();
    expect(screen.queryByTestId("consent-photo_storage")).toBeNull();
  });

  it("offers reports without an AI consent", async () => {
    await open("/report", true);
    expect(await screen.findByText("No episodes yet")).toBeTruthy();
    expect(screen.queryByTestId("demo-banner")).toBeNull();
  });

  it("has delete, but no sign-out, sample data or demo label in Settings", async () => {
    await open("/profile/data", true);
    expect(await screen.findByTestId("wipe")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("screen-back"));
    expect(await screen.findByTestId("open-data")).toBeTruthy();
    expect(screen.getByText("Your entries stay on this phone.")).toBeTruthy();
    for (const id of ["sign-out", "add-samples", "demo-banner"])
      expect(screen.queryByTestId(id)).toBeNull();
  });

  it("links the privacy policy and the Impressum in Profile", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue();
    await open("/settings", true);
    await fireEvent.press(await screen.findByTestId("legal-privacy"));
    expect(openURL).toHaveBeenCalledWith("https://example.test/en/privacy/");
    await fireEvent.press(screen.getByTestId("legal-imprint"));
    expect(openURL).toHaveBeenCalledWith("https://example.test/en/imprint/");
  });

  it.each([true, false])(
    "before deleting everything, says the subscription goes on (Premium: %s)",
    async (premium) => {
      await open("/profile/data", true, premium);
      await fireEvent.press(await screen.findByTestId("wipe"));
      expect(screen.queryAllByTestId("wipe-subscription")).toHaveLength(
        premium ? 1 : 0,
      );
    },
  );
});
