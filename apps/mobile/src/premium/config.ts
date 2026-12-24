import type { PlanId } from "./types";

/**
 * Everything about the offer that is not a price. Prices and the free trial are set in
 * App Store Connect and read from there, so changing them needs no app update.
 */
export const PRODUCT_IDS: Record<PlanId, string> = {
  yearly: "com.adrihack07.allergyai.premium.yearly",
  monthly: "com.adrihack07.allergyai.premium.monthly",
  /** A consumable: it can be bought again for a later report. */
  report: "com.adrihack07.allergyai.report",
};

/** Order on the paywall, and the plan chosen when it opens. */
export const PLAN_ORDER: readonly PlanId[] = ["yearly", "monthly", "report"];
export const DEFAULT_PLAN: PlanId = "yearly";

/**
 * Below this many of each, a report almost never has anything to say: in simulated diaries
 * 3 and 3 named a real trigger in 0 to 2 % of cases, 8 and 5 in about a quarter
 * (scripts/trigger-sim).
 */
export const MIN_EPISODES = 8;
export const MIN_FINE_DAYS = 5;

/** Apple's standard licence agreement; must be linked wherever a subscription is sold. */
export const TERMS_URL =
  "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/";
/** Release blocker: Apple requires this link too. Set it once the policy page is live. */
export const PRIVACY_URL: string | null = null;
