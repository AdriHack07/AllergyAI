import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { Slot } from "expo-router";
import ProfilePageScreen from "../../app/profile/[page]";
import SettingsScreen from "../../app/(tabs)/settings";
import SetupScreen from "../../app/setup";
import TabsLayout from "../../app/(tabs)/_layout";
import TodayScreen from "../../app/(tabs)/log";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createGrantedMockConsentStore } from "../consent/mock";
import { locateDevice } from "../features/location/locate";
import { createMockProfileStore, DEMO_PROFILE_KEY } from "../profile/mock";
import { loadReminder, REMINDER_SLOT } from "../reminders/store";
import { fakeNotifier } from "../test-utils/notifier";
import { premiumStore } from "../test-utils/premium";
import type { Notifier } from "../reminders";

jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));
jest.mock("../features/location/locate", () => ({
  ...jest.requireActual<typeof import("../features/location/locate")>(
    "../features/location/locate",
  ),
  locateDevice: jest.fn(() =>
    Promise.resolve({ ok: true, value: { lat: 48.21, lon: 16.37 } }),
  ),
}));

const saved = memoryStore();
beforeEach(() => {
  saved.setItem(REMINDER_SLOT, "");
  Object.assign(globalThis, { localStorage: saved });
});
afterEach(() => {
  Reflect.deleteProperty(globalThis, "localStorage");
});

/** The on-phone release right after consent. */
async function open(notifier: Notifier | null, url = "/setup") {
  const profiles = memoryStore();
  await renderRouter(
    {
      _layout: () => (
        <AppProviders
          locale="en"
          auth={createMockAuth()}
          backend={createMockBackend(memoryStore(), undefined, null, "local")}
          consentStore={createGrantedMockConsentStore(["health_data"])}
          profileStore={createMockProfileStore(profiles)}
          premiumStore={premiumStore(false)}
          notifier={notifier}
        >
          <Slot />
        </AppProviders>
      ),
      setup: SetupScreen,
      log: TodayScreen,
      settings: SettingsScreen,
      "profile/[page]": ProfilePageScreen,
    },
    { initialUrl: url },
  );
  return profiles;
}

it("a tap on the reminder leads to Today from any tab", async () => {
  const { notifier, tap } = fakeNotifier();
  await renderRouter(
    {
      _layout: () => (
        <AppProviders
          locale="en"
          auth={createMockAuth()}
          backend={createMockBackend(memoryStore(), undefined, null, "local")}
          consentStore={createGrantedMockConsentStore(["health_data"])}
          premiumStore={premiumStore(false)}
          notifier={notifier}
        >
          <Slot />
        </AppProviders>
      ),
      "(tabs)/_layout": TabsLayout,
      "(tabs)/log": TodayScreen,
      "(tabs)/settings": SettingsScreen,
    },
    { initialUrl: "/settings" },
  );
  await screen.findByTestId("open-language");
  await act(async () => {
    tap();
    await Promise.resolve();
  });
  expect(await today()).toBeTruthy();
  expect(screen).toHavePathname("/log");
});

const today = () =>
  screen.findByRole("header", { name: "How are you feeling?" });

describe("setup after consent (AAI-180)", () => {
  it("two answers, then Today: home is saved rounded, the reminder is on", async () => {
    const { notifier, planned } = fakeNotifier();
    const profiles = await open(notifier);
    await fireEvent.press(await screen.findByTestId("location-use-mine"));
    expect(locateDevice).toHaveBeenCalled();
    await screen.findByRole("header", { name: "When should we ask?" });
    await fireEvent.press(screen.getByTestId(`setup-time-${String(21 * 60)}`));
    await fireEvent.press(
      screen.getByRole("button", { name: /^Remind me at 9\sPM$/ }),
    );
    expect(await today()).toBeTruthy();
    expect(JSON.parse(profiles.getItem(DEMO_PROFILE_KEY) ?? "")).toMatchObject({
      home: { lat: 48.21, lon: 16.37 },
    });
    expect(loadReminder()).toEqual({ hour: 21, minute: 0 });
    expect(planned.size).toBeGreaterThanOrEqual(13);
  });

  it("a no to the system's question still ends in Today, without a reminder", async () => {
    const { notifier, planned } = fakeNotifier({ allow: false });
    await open(notifier);
    await fireEvent.press(await screen.findByTestId("setup-skip"));
    await fireEvent.press(await screen.findByTestId("setup-remind"));
    expect(await today()).toBeTruthy();
    expect(loadReminder()).toBeNull();
    expect(planned.size).toBe(0);
  });

  it("never asks the system when the reminder is skipped", async () => {
    const { notifier, asked } = fakeNotifier();
    await open(notifier);
    await fireEvent.press(await screen.findByTestId("setup-skip"));
    await fireEvent.press(await screen.findByTestId("setup-skip"));
    expect(await today()).toBeTruthy();
    expect(asked()).toBe(0);
  });

  it("asks only for home where the phone can't remind", async () => {
    await open(null);
    await fireEvent.press(await screen.findByTestId("setup-skip"));
    expect(await today()).toBeTruthy();
  });
});

describe("reminder in Profile", () => {
  it("is switched on and off there", async () => {
    const { notifier, planned } = fakeNotifier();
    await open(notifier, "/profile/reminder");
    await fireEvent.press(await screen.findByTestId("reminder-8"));
    expect(
      await screen.findByRole("radio", { name: /^8\sAM$/, checked: true }),
    ).toBeTruthy();
    expect(planned.size).toBeGreaterThanOrEqual(13);
    await fireEvent.press(screen.getByTestId("reminder-off"));
    expect(
      await screen.findByRole("radio", { name: "Off", checked: true }),
    ).toBeTruthy();
    expect(planned.size).toBe(0);
  });

  it("says so when notifications are off in the phone's settings", async () => {
    const { notifier } = fakeNotifier({ allow: false });
    await open(notifier, "/profile/reminder");
    await fireEvent.press(await screen.findByTestId("reminder-8"));
    expect(await screen.findByTestId("reminder-open-settings")).toBeTruthy();
    expect(loadReminder()).toBeNull();
  });

  it("has no row where the phone can't remind", async () => {
    await open(null, "/settings");
    expect(await screen.findByTestId("open-home")).toBeTruthy();
    expect(screen.queryByTestId("open-reminder")).toBeNull();
  });
});
