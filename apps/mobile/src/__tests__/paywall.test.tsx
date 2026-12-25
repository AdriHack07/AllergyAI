import { Text } from "react-native";
import { Slot } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { err, ok } from "core";
import { AppProviders } from "../AppProviders";
import type { PremiumStore } from "../premium";
import { MIN_EPISODES, MIN_FINE_DAYS } from "../premium/config";
import { createDemoPremiumStore } from "../premium/demo";
import { createNoPremiumStore } from "../premium/none";
import { PremiumGate } from "../premium/PremiumGate";
import { memoryStore } from "../backend/mock";
import { setUsage } from "../usage";
import { createUsage, USAGE_KEY } from "../usage/store";
import Paywall from "../../app/paywall";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

function render(store: PremiumStore, episodes = 9, fineDays = 6) {
  return renderRouter(
    {
      _layout: () => (
        <AppProviders premiumStore={store}>
          <Slot />
        </AppProviders>
      ),
      trends: () => (
        <PremiumGate episodes={episodes} fineDays={fineDays}>
          <Text>Birch pollen 7 of 9</Text>
        </PremiumGate>
      ),
      paywall: Paywall,
    },
    { initialUrl: "/trends" },
  );
}

const demo = () => createDemoPremiumStore(memoryStore());

describe("PremiumGate", () => {
  it("does not render what it locks", async () => {
    await render(demo());
    await screen.findByTestId("premium-locked");
    expect(screen.queryByText(/Birch/)).toBeNull();
    expect(screen.getByText(/enough entries to compare/)).toBeTruthy();
  });

  it("says so when there is too little to compare", async () => {
    await render(demo(), 2, 1);
    expect(await screen.findByText("Needed to compare:")).toBeTruthy();
    expect(
      screen.getByRole("img", {
        name: `Entries with symptoms: 2 of ${String(MIN_EPISODES)}`,
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("img", {
        name: `Fine days: 1 of ${String(MIN_FINE_DAYS)}`,
      }),
    ).toBeTruthy();
  });

  it("stays locked when the store can't be asked", async () => {
    await render({
      ...demo(),
      isActive: () => Promise.resolve(err("network")),
    });
    expect(await screen.findByTestId("premium-locked")).toBeTruthy();
  });

  it("keeps a subscriber unlocked when a later check fails", async () => {
    let answer: Awaited<ReturnType<PremiumStore["isActive"]>> = ok(true);
    let changed: () => void = () => undefined;
    await render({
      ...demo(),
      isActive: () => Promise.resolve(answer),
      onChange: (l) => {
        changed = l;
        return () => undefined;
      },
    });
    await screen.findByText(/Birch/);
    answer = err("network");
    await act(async () => {
      changed();
      await Promise.resolve();
    });
    expect(screen.getByText(/Birch/)).toBeTruthy();
  });
});

describe("Paywall", () => {
  const open = async (store: PremiumStore) => {
    await render(store);
    await fireEvent.press(await screen.findByTestId("premium-open"));
  };

  it("names price, renewal, restore and terms before buying", async () => {
    await open(demo());
    expect(
      await screen.findByRole("button", {
        name: "Subscribe for €30.00 a year",
      }),
    ).toBeTruthy();
    expect(screen.getByTestId("paywall-terms")).toHaveTextContent(
      /^€30\.00 a year, renews until you cancel/,
    );
    expect(screen.getByText(/not a diagnosis/)).toBeTruthy();
    expect(screen.getByTestId("paywall-restore")).toBeTruthy();
    expect(screen.getByTestId("paywall-terms-link")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("plan-monthly"));
    expect(screen.getByTestId("paywall-terms")).toHaveTextContent(
      /^€5\.00 a month, renews/,
    );
  });

  it("names the trial when the store offers one", async () => {
    await open({
      ...demo(),
      plans: () =>
        Promise.resolve(
          ok([
            {
              id: "yearly" as const,
              price: "€30.00",
              pricePerMonth: "€2.50",
              trialDays: 7,
            },
          ]),
        ),
    });
    expect(await screen.findByTestId("paywall-terms")).toHaveTextContent(
      /^Free for 7 days, then €30\.00 a year\. Renews until you cancel/,
    );
  });

  it("sells no single report before there is enough to compare", async () => {
    await open(demo());
    expect(await screen.findByTestId("plan-report")).toBeDisabled();
    expect(screen.getByText(/From 8 entries with symptoms/)).toBeTruthy();
  });

  it("unlocks after buying", async () => {
    await open(demo());
    await fireEvent.press(await screen.findByTestId("paywall-buy"));
    await screen.findByText("Premium is active");
    await fireEvent.press(screen.getByTestId("paywall-close"));
    expect(await screen.findByText(/Birch/)).toBeTruthy();
  });

  it("stays locked and quiet when the person cancels", async () => {
    await open({ ...demo(), buy: () => Promise.resolve(ok("cancelled")) });
    await fireEvent.press(await screen.findByTestId("paywall-buy"));
    await waitFor(() => {
      expect(screen.getByTestId("paywall-buy")).toBeEnabled();
    });
    expect(screen.queryByTestId("paywall-message")).toBeNull();
  });

  it("says when a restore finds nothing", async () => {
    await open(demo());
    await fireEvent.press(await screen.findByTestId("paywall-restore"));
    expect(await screen.findByText(/No active subscription/)).toBeTruthy();
  });

  it("offers a retry when prices can't be loaded, and nothing to buy", async () => {
    await open({ ...demo(), plans: () => Promise.resolve(err("network")) });
    expect(await screen.findByTestId("paywall-retry")).toBeTruthy();
    expect(screen.queryByTestId("paywall-buy")).toBeNull();
  });

  it("explains itself where there is no store", async () => {
    await open(createNoPremiumStore());
    expect(await screen.findByText(/can't be bought here/)).toBeTruthy();
    expect(screen.queryByTestId("paywall-restore")).toBeNull();
  });
});

describe("usage counts on the paywall", () => {
  afterEach(() => {
    setUsage(null);
  });

  it("counts steps without plan or price, and only after a yes", async () => {
    const storage = memoryStore();
    const u = createUsage({
      mode: "demo",
      storage,
      meta: () => ({ app_version: "1.0.0", locale: "en", platform: "ios" }),
    });
    setUsage(u);
    await render({ ...demo(), buy: () => Promise.resolve(ok("cancelled")) });
    await fireEvent.press(
      await screen.findByRole("button", { name: /Premium/ }),
    );
    await fireEvent.press(await screen.findByTestId("paywall-buy"));
    expect(storage.getItem(USAGE_KEY)).toBeNull();
    u.choose(true);
    await fireEvent.press(await screen.findByTestId("paywall-buy"));
    await fireEvent.press(await screen.findByTestId("paywall-close"));
    const { counts } = JSON.parse(storage.getItem(USAGE_KEY) ?? "{}") as {
      counts: { name: string; props: Record<string, string> }[];
    };
    expect(
      counts.filter((c) => c.name === "paywall_action").map((c) => c.props),
    ).toEqual([
      { action: "start_purchase" },
      { action: "cancelled" },
      { action: "dismissed" },
    ]);
  });
});
