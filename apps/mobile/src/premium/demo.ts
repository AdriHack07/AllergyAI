import { err, ok } from "core";
import { browserStore, type KeyValueStore } from "../backend/mock";
import type { Plan, PremiumStore } from "./types";

export const DEMO_PREMIUM_KEY = "allergyai.demo.v1.premium";
export const DEMO_CREDITS_KEY = "allergyai.demo.v1.report_credits";

/** Adrien's prices (D40). Real builds show what is set in App Store Connect. */
const DEMO_PLANS: Plan[] = [
  { id: "yearly", price: "€30.00", pricePerMonth: "€2.50", trialDays: null },
  { id: "monthly", price: "€5.00", pricePerMonth: null, trialDays: null },
  { id: "report", price: "€5.00", pricePerMonth: null, trialDays: null },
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
  const credits = () => Number(store.getItem(DEMO_CREDITS_KEY) ?? "0") || 0;
  const write = (key: string, value: number): boolean => {
    try {
      store.setItem(key, String(value));
      return true;
    } catch {
      return false;
    }
  };
  return {
    mode: "demo",
    plans: () => Promise.resolve(ok(DEMO_PLANS)),
    isActive,
    reportCredits() {
      try {
        return Promise.resolve(ok(credits()));
      } catch {
        return Promise.resolve(err("failed" as const));
      }
    },
    spendReportCredit: () =>
      Promise.resolve(
        write(DEMO_CREDITS_KEY, Math.max(0, credits() - 1))
          ? ok(null)
          : err("failed"),
      ),
    buy: (id) =>
      Promise.resolve(
        (
          id === "report"
            ? write(DEMO_CREDITS_KEY, credits() + 1)
            : write(DEMO_PREMIUM_KEY, 1)
        )
          ? ok("purchased" as const)
          : err("failed"),
      ),
    restore: isActive,
    // There is no system page to open here, so the demo simply ends Premium.
    manage: () =>
      Promise.resolve(write(DEMO_PREMIUM_KEY, 0) ? ok(null) : err("failed")),
    onChange: () => () => undefined,
  };
}
