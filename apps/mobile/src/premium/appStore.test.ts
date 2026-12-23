import type { ProductSubscriptionIOS, Purchase } from "expo-iap";
import { createAppStorePremiumStore, type Iap } from "./appStore";
import { PRODUCT_IDS } from "./config";

const product = (
  id: string,
  price: number,
  over: Partial<ProductSubscriptionIOS> = {},
) =>
  ({
    id,
    platform: "ios",
    type: "subs",
    displayPrice: `€${String(price)}`,
    price,
    currency: "EUR",
    subscriptionGroupIdIOS: "group",
    subscriptionOffers: [],
    ...over,
  }) as unknown as ProductSubscriptionIOS;

const weekTrial = {
  subscriptionOffers: [
    {
      id: "",
      displayPrice: "€0.00",
      price: 0,
      type: "introductory",
      paymentMode: "free-trial",
      period: { unit: "week", value: 1 },
      periodCount: 1,
    },
  ],
} as unknown as Partial<ProductSubscriptionIOS>;

const purchase = (productId: string, purchaseState = "purchased") =>
  ({ productId, purchaseState }) as unknown as Purchase;

function fake(over: Partial<Record<keyof Iap, unknown>> = {}) {
  const on: {
    updated?: (p: Purchase) => void;
    failed?: (e: { code: string }) => void;
  } = {};
  const iap = {
    initConnection: jest.fn().mockResolvedValue(true),
    fetchProducts: jest.fn(({ type }: { type: string }) =>
      Promise.resolve(
        type === "subs"
          ? [
              product(PRODUCT_IDS.monthly, 5),
              product(PRODUCT_IDS.yearly, 30, weekTrial),
            ]
          : [{ id: PRODUCT_IDS.report, displayPrice: "€5" }],
      ),
    ),
    getPendingTransactionsIOS: jest.fn().mockResolvedValue([]),
    requestPurchase: jest.fn().mockResolvedValue(null),
    finishTransaction: jest.fn().mockResolvedValue(undefined),
    getActiveSubscriptions: jest.fn().mockResolvedValue([]),
    restorePurchases: jest.fn().mockResolvedValue(undefined),
    deepLinkToSubscriptions: jest.fn().mockResolvedValue(undefined),
    isEligibleForIntroOfferIOS: jest.fn().mockResolvedValue(true),
    purchaseUpdatedListener: jest.fn((l: typeof on.updated) => {
      on.updated = l;
      return { remove: jest.fn() };
    }),
    purchaseErrorListener: jest.fn((l: typeof on.failed) => {
      on.failed = l;
      return { remove: jest.fn() };
    }),
    ...over,
  };
  return { iap, on, store: createAppStorePremiumStore(iap as unknown as Iap) };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("App Store premium store", () => {
  it("lists yearly first, with the store's price and trial", async () => {
    const { store } = fake();
    expect(await store.plans()).toEqual({
      ok: true,
      value: [
        {
          id: "yearly",
          price: "€30",
          pricePerMonth: expect.stringContaining("2.50") as string,
          trialDays: 7,
        },
        { id: "monthly", price: "€5", pricePerMonth: null, trialDays: null },
        { id: "report", price: "€5", pricePerMonth: null, trialDays: null },
      ],
    });
  });

  it("promises no trial to someone who already had one", async () => {
    const { store } = fake({
      isEligibleForIntroOfferIOS: jest.fn().mockResolvedValue(false),
    });
    const r = await store.plans();
    expect(r.ok && r.value[0]?.trialDays).toBeNull();
  });

  it("is unavailable when the store knows none of the products", async () => {
    const { store } = fake({ fetchProducts: jest.fn().mockResolvedValue([]) });
    expect(await store.plans()).toEqual({ ok: false, error: "unavailable" });
  });

  it("finishes a purchase, reports it and tells listeners", async () => {
    const { store, iap, on } = fake();
    const changed = jest.fn();
    store.onChange(changed);
    const result = store.buy("yearly");
    await flush();
    expect(iap.requestPurchase).toHaveBeenCalledWith({
      type: "subs",
      request: { apple: { sku: PRODUCT_IDS.yearly } },
    });
    on.updated?.(purchase(PRODUCT_IDS.yearly));
    expect(await result).toEqual({ ok: true, value: "purchased" });
    expect(iap.finishTransaction).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("keeps a paid report open in StoreKit until it is created", async () => {
    const open = purchase(PRODUCT_IDS.report);
    const { store, iap, on } = fake({
      getPendingTransactionsIOS: jest
        .fn()
        .mockResolvedValue([purchase(PRODUCT_IDS.yearly), open]),
    });
    const result = store.buy("report");
    await flush();
    expect(iap.requestPurchase).toHaveBeenCalledWith({
      type: "in-app",
      request: { apple: { sku: PRODUCT_IDS.report } },
    });
    on.updated?.(open);
    expect(await result).toEqual({ ok: true, value: "purchased" });
    expect(iap.finishTransaction).not.toHaveBeenCalled();
    expect(await store.reportCredits()).toEqual({ ok: true, value: 1 });
    expect(await store.spendReportCredit()).toEqual({ ok: true, value: null });
    expect(iap.finishTransaction).toHaveBeenCalledWith({
      purchase: open,
      isConsumable: true,
    });
  });

  it("has nothing to spend without a paid report", async () => {
    const { store, iap } = fake();
    expect(await store.spendReportCredit()).toEqual({
      ok: false,
      error: "failed",
    });
    expect(iap.finishTransaction).not.toHaveBeenCalled();
  });

  it("does not finish or unlock a purchase that waits for approval", async () => {
    const { store, iap, on } = fake();
    const changed = jest.fn();
    store.onChange(changed);
    const result = store.buy("monthly");
    await flush();
    on.updated?.(purchase(PRODUCT_IDS.monthly, "pending"));
    expect(await result).toEqual({ ok: true, value: "pending" });
    expect(iap.finishTransaction).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
  });

  it.each([
    ["user-cancelled", { ok: true, value: "cancelled" }],
    ["deferred-payment", { ok: true, value: "pending" }],
    ["network-error", { ok: false, error: "network" }],
    ["purchase-error", { ok: false, error: "failed" }],
  ])("maps %s, and a second try works", async (code, expected) => {
    const { store, on } = fake();
    const first = store.buy("yearly");
    await flush();
    on.failed?.({ code });
    expect(await first).toEqual(expected);
    const second = store.buy("yearly");
    await flush();
    on.updated?.(purchase(PRODUCT_IDS.yearly));
    expect(await second).toEqual({ ok: true, value: "purchased" });
  });

  it("reports a refused request", async () => {
    const { store } = fake({
      requestPurchase: jest.fn().mockRejectedValue({ code: "sku-not-found" }),
    });
    expect(await store.buy("yearly")).toEqual({
      ok: false,
      error: "unavailable",
    });
  });

  it("tells listeners about a purchase approved later", async () => {
    const { store, on } = fake();
    const changed = jest.fn();
    store.onChange(changed);
    await store.isActive();
    on.updated?.(purchase(PRODUCT_IDS.yearly));
    await flush();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("is active only with one of our subscriptions running", async () => {
    const subs = (productId: string, isActive: boolean) => ({
      getActiveSubscriptions: jest
        .fn()
        .mockResolvedValue([{ productId, isActive }]),
    });
    const active = async (o: ReturnType<typeof subs>) =>
      fake(o).store.isActive();
    expect(await active(subs(PRODUCT_IDS.yearly, true))).toEqual({
      ok: true,
      value: true,
    });
    expect(await active(subs(PRODUCT_IDS.yearly, false))).toEqual({
      ok: true,
      value: false,
    });
    expect(await active(subs("other", true))).toEqual({
      ok: true,
      value: false,
    });
  });

  it("restores by asking Apple again", async () => {
    const { store, iap } = fake({
      getActiveSubscriptions: jest
        .fn()
        .mockResolvedValue([
          { productId: PRODUCT_IDS.monthly, isActive: true },
        ]),
    });
    expect(await store.restore()).toEqual({ ok: true, value: true });
    expect(iap.restorePurchases).toHaveBeenCalledTimes(1);
  });

  it("connects again after a failed connection", async () => {
    const { store, iap } = fake({
      initConnection: jest
        .fn()
        .mockRejectedValueOnce({ code: "network-error" })
        .mockResolvedValue(true),
    });
    expect(await store.isActive()).toEqual({ ok: false, error: "network" });
    expect(await store.isActive()).toEqual({ ok: true, value: false });
    expect(iap.initConnection).toHaveBeenCalledTimes(2);
  });
});
