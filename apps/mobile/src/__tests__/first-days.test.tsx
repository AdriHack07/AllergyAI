import { Slot } from "expo-router";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import FirstDaysScreen from "../../app/first-days";
import TodayScreen from "../../app/(tabs)/log";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createMockCheckInStore, setCheckInStore } from "../checkins/store";
import { createGrantedMockConsentStore } from "../consent/mock";
import { premiumStore } from "../test-utils/premium";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

/** Today, with `count` earlier days on which "Fine" was tapped. */
async function open(count: number, url = "/log") {
  const checkIns = createMockCheckInStore(memoryStore());
  setCheckInStore(checkIns);
  for (let i = 1; i <= count; i += 1)
    await checkIns.create({
      checked_at: new Date(Date.now() - 2 * i * 86_400_000).toISOString(),
      timezone: "Europe/Vienna",
      exposures: [],
      location: null,
    });
  await renderRouter(
    {
      _layout: () => (
        <AppProviders
          locale="en"
          auth={createMockAuth()}
          backend={createMockBackend(memoryStore())}
          consentStore={createGrantedMockConsentStore()}
          premiumStore={premiumStore(false)}
        >
          <Slot />
        </AppProviders>
      ),
      log: TodayScreen,
      "first-days": FirstDaysScreen,
    },
    { initialUrl: url },
  );
}

const tapFine = async () => {
  await fireEvent.press(await screen.findByTestId("face-0"));
};

describe("the first goal (AAI-192)", () => {
  it("shows the day count after an entry, not before, and a gap costs nothing", async () => {
    await open(1);
    await screen.findByTestId("face-0");
    expect(screen.queryByTestId("first-goal")).toBeNull();
    await tapFine();
    expect(
      await screen.findByRole("img", { name: "Day 2 of your first 5" }),
    ).toBeTruthy();
  });

  it("the fifth day opens the look back, which names no trigger", async () => {
    await open(4);
    await tapFine();
    await fireEvent.press(await screen.findByTestId("first-days-open"));
    expect(
      await screen.findByRole("header", { name: "Your first five days" }),
    ).toBeTruthy();
    expect(screen.getByText("5 fine days")).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(
      /pollen|trigger|weather|outdoors/i,
    );
  });

  it("is gone from the sixth day", async () => {
    await open(5);
    await tapFine();
    await screen.findByText("Lovely. Enjoy it!");
    expect(screen.queryByTestId("first-goal")).toBeNull();
    expect(screen.queryByTestId("first-days-open")).toBeNull();
  });

  it("a direct link before the fifth day leads to Today", async () => {
    await open(2, "/first-days");
    expect(await screen.findByTestId("face-0")).toBeTruthy();
  });
});
