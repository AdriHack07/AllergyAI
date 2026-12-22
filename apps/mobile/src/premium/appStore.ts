import type { Purchase, SubscriptionOffer } from "expo-iap";
import { err, ok, type Result } from "core";
import { PLAN_ORDER, PRODUCT_IDS } from "./config";
import type {
  Plan,
  PlanId,
  PremiumError,
  PremiumStore,
  PurchaseOutcome,
} from "./types";

/** The parts of expo-iap this app uses, so tests can pass a fake. */
export type Iap = Pick<
  typeof import("expo-iap"),
  | "initConnection"
  | "fetchProducts"
  | "requestPurchase"
  | "finishTransaction"
  | "getActiveSubscriptions"
  | "restorePurchases"
  | "deepLinkToSubscriptions"
  | "isEligibleForIntroOfferIOS"
  | "purchaseUpdatedListener"
  | "purchaseErrorListener"
>;

const skus = Object.values(PRODUCT_IDS);
const DAYS = { day: 1, week: 7, month: 30, year: 365, unknown: 0 } as const;

/** Length of an offer in days; null when the store does not say. */
function daysOf({ period, periodCount }: SubscriptionOffer): number | null {
  if (!period) return null;
  return DAYS[period.unit] * period.value * (periodCount ?? 1) || null;
}

const codeOf = (e: unknown): string =>
  typeof e === "object" && e !== null && "code" in e ? String(e.code) : "";

function toError(e: unknown): PremiumError {
  switch (codeOf(e)) {
    case "network-error":
    case "remote-error":
    case "service-error":
    case "service-timeout":
    case "service-disconnected":
      return "network";
    case "iap-not-available":
    case "billing-unavailable":
    case "sku-not-found":
      return "unavailable";
    default:
      return "failed";
  }
}

/** Errors that are answers: the person closed the sheet, or someone must approve. */
function toOutcome(e: unknown): Result<PurchaseOutcome, PremiumError> {
  switch (codeOf(e)) {
    case "user-cancelled":
      return ok("cancelled");
    case "pending":
    case "deferred-payment":
      return ok("pending");
    case "already-owned":
      return ok("purchased");
    default:
      return err(toError(e));
  }
}

/** Billed amount / 12 in the store's currency, rounded up so it never understates. */
function perMonth(price: number, currency: string): string | null {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
    }).format(Math.ceil((price / 12) * 100) / 100);
  } catch {
    return null;
  }
}

/**
 * App Store purchases through StoreKit 2 (expo-iap), without a server: StoreKit checks
 * Apple's signature on the device and knows the active subscriptions offline.
 */
export function createAppStorePremiumStore(iap: Iap): PremiumStore {
  const listeners = new Set<() => void>();
  let connection: Promise<void> | null = null;
  let settle: ((r: Result<PurchaseOutcome, PremiumError>) => void) | null =
    null;

  const answer = (r: Result<PurchaseOutcome, PremiumError>) => {
    settle?.(r);
    settle = null;
  };

  const received = async (purchase: Purchase) => {
    if (!skus.includes(purchase.productId)) return;
    if (purchase.purchaseState === "pending") {
      answer(ok("pending"));
      return;
    }
    try {
      await iap.finishTransaction({ purchase, isConsumable: false });
    } catch {
      // Paid either way. StoreKit delivers an unfinished transaction again next launch.
    }
    answer(ok("purchased"));
    for (const listener of listeners) listener();
  };

  /** Connects once; a failed attempt is retried on the next call. */
  const connect = (): Promise<void> => {
    connection ??= (async () => {
      const updated = iap.purchaseUpdatedListener((p) => void received(p));
      const failed = iap.purchaseErrorListener((e) => {
        answer(toOutcome(e));
      });
      try {
        await iap.initConnection();
      } catch (e) {
        updated.remove();
        failed.remove();
        connection = null;
        throw e;
      }
    })();
    return connection;
  };

  const isActive = async (): Promise<Result<boolean, PremiumError>> => {
    try {
      await connect();
      const active = await iap.getActiveSubscriptions(skus);
      return ok(active.some((s) => s.isActive && skus.includes(s.productId)));
    } catch (e) {
      return err(toError(e));
    }
  };

  return {
    mode: "app_store",
    isActive,
    async plans() {
      try {
        await connect();
        const products =
          (await iap.fetchProducts({ skus, type: "subs" })) ?? [];
        const plans: Plan[] = [];
        for (const id of PLAN_ORDER) {
          const p = products.find((x) => x.id === PRODUCT_IDS[id]);
          if (p?.platform !== "ios" || p.type !== "subs") continue;
          const trial = p.subscriptionOffers?.find(
            (o) => o.type === "introductory" && o.paymentMode === "free-trial",
          );
          // Apple gives one trial per person and subscription group.
          const eligible =
            trial !== undefined &&
            Boolean(p.subscriptionGroupIdIOS) &&
            (await iap.isEligibleForIntroOfferIOS(
              p.subscriptionGroupIdIOS ?? "",
            ));
          plans.push({
            id,
            price: p.displayPrice,
            pricePerMonth:
              id === "yearly" && p.price ? perMonth(p.price, p.currency) : null,
            trialDays: eligible ? daysOf(trial) : null,
          });
        }
        return plans.length > 0 ? ok(plans) : err("unavailable");
      } catch (e) {
        return err(toError(e));
      }
    },
    async buy(id: PlanId) {
      if (settle) return err("failed");
      try {
        await connect();
      } catch (e) {
        return err(toError(e));
      }
      return new Promise((resolve) => {
        settle = resolve;
        // The result arrives through the listeners; only a refused request ends here.
        iap
          .requestPurchase({
            type: "subs",
            request: { apple: { sku: PRODUCT_IDS[id] } },
          })
          .catch((e: unknown) => {
            answer(toOutcome(e));
          });
      });
    },
    async restore() {
      try {
        await connect();
        await iap.restorePurchases();
      } catch (e) {
        return codeOf(e) === "user-cancelled" ? isActive() : err(toError(e));
      }
      return isActive();
    },
    async manage() {
      try {
        await iap.deepLinkToSubscriptions();
        return ok(null);
      } catch (e) {
        return err(toError(e));
      }
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
