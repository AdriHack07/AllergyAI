import { act, render, waitFor } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createMockCheckInStore, setCheckInStore } from "../checkins/store";
import { createMockConsentStore } from "../consent/mock";
import { fakeNotifier } from "../test-utils/notifier";
import { loadReminder, REMINDER_SLOT, saveReminder } from "./store";
import { reminderId } from "./sync";

jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en" }]),
}));

const LATE = { hour: 23, minute: 59 };
const TODAY = reminderId(new Date());

let changeState: (state: AppStateStatus) => void = () => undefined;
let checkIns = createMockCheckInStore(memoryStore());

beforeEach(() => {
  Object.assign(globalThis, { localStorage: memoryStore() });
  checkIns = createMockCheckInStore(memoryStore());
  setCheckInStore(checkIns);
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    changeState = listener;
    return { remove: () => undefined };
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  setCheckInStore(null);
  Reflect.deleteProperty(globalThis, "localStorage");
});

async function start(fake: ReturnType<typeof fakeNotifier>, consented = true) {
  const consent = createMockConsentStore(memoryStore());
  if (consented) await consent.grant(["health_data"]);
  await render(
    <AppProviders
      locale="en"
      auth={createMockAuth()}
      backend={createMockBackend(memoryStore(), undefined, null, "local")}
      consentStore={consent}
      notifier={fake.notifier}
    >
      {null}
    </AppProviders>,
  );
}

const fine = () =>
  checkIns.create({
    checked_at: new Date().toISOString(),
    timezone: "Europe/Vienna",
    exposures: [],
    location: null,
  });

describe("reminders (AAI-161)", () => {
  it("plans two weeks, and drops today once an entry is made", async () => {
    const fake = fakeNotifier();
    saveReminder(LATE);
    await start(fake);
    await waitFor(() => {
      expect(fake.planned.size).toBe(14);
    });
    expect(fake.planned.has(TODAY)).toBe(true);
    await fine();
    // Leaving the app is enough: nothing in the logging code knows about reminders.
    await act(async () => {
      changeState("background");
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(fake.planned.has(TODAY)).toBe(false);
    });
    expect(fake.planned.size).toBe(13);
  });

  it("removes every reminder when there is no consent or no time any more", async () => {
    for (const [time, consented] of [
      [LATE, false],
      [null, true],
    ] as const) {
      const fake = fakeNotifier();
      fake.planned.set(TODAY, new Date());
      fake.planned.set("something-else", new Date());
      saveReminder(time);
      await start(fake, consented);
      await waitFor(() => {
        expect([...fake.planned.keys()]).toEqual(["something-else"]);
      });
    }
  });

  it("treats a damaged setting as off", () => {
    localStorage.setItem(REMINDER_SLOT, '{"time":{"hour":99,"minute":0}}');
    expect(loadReminder()).toBeNull();
    localStorage.setItem(REMINDER_SLOT, "{");
    expect(loadReminder()).toBeNull();
  });
});
