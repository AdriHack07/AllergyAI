import { err, ok } from "core";
import { browserStore, type KeyValueStore } from "../backend/mock";
import type { Plan, PremiumStore } from "./types";

export const DEMO_PREMIUM_KEY = "allergyai.demo.v1.premium";

/** Example prices for the demo build. The real ones come from the App Store. */
const DEMO_PLANS: Plan[] = [
  { id: "yearly", price: "€29.99", pricePerMonth: "€2.50", trialDays: 7 },
  { id: "monthly", price: "€4.99", pricePerMonth: null, trialDays: null },
];

/** Demo build: "buying" only flips a switch in this browser. Nothing is charged. */
export function createDemoPremiumStore(
  store: KeyValueStore = browserStore(),
): PremiumStore {
  const isActive = () => {
    try {
      return Promise.resolve(ok(store.getItem(DEMO_PREMIUM_KEY) === "1"));
    } catch {
      return Promise.resolve(err("failed" as const));
    }
  };
  const set = (active: boolean): boolean => {
    try {
      store.setItem(DEMO_PREMIUM_KEY, active ? "1" : "0");
      return true;
    } catch {
      return false;
    }
  };
  return {
    mode: "demo",
    plans: () => Promise.resolve(ok(DEMO_PLANS)),
    isActive,
    buy: () =>
      Promise.resolve(set(true) ? ok("purchased" as const) : err("failed")),
    restore: isActive,
    // There is no system page to open here, so the demo simply ends Premium.
    manage: () => Promise.resolve(set(false) ? ok(null) : err("failed")),
    onChange: () => () => undefined,
  };
}
