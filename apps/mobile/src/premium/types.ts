import type { Result } from "core";

/** The two subscriptions, and one report bought on its own (DECISIONS D40). */
export type PlanId = "yearly" | "monthly" | "report";

/** A plan as the store sells it. Prices come from the store, never from the app. */
export interface Plan {
  id: PlanId;
  /** Localised billed amount, e.g. "€29.99". */
  price: string;
  /** Yearly plan only: the billed amount divided by 12, localised. */
  pricePerMonth: string | null;
  /** Free days this person still gets, or null when there is no trial for them. */
  trialDays: number | null;
}

export type PurchaseOutcome =
  | "purchased"
  | "cancelled"
  /** Waiting for someone else, e.g. a parent's approval (Ask to Buy). */
  | "pending";

export type PremiumError = "unavailable" | "network" | "failed";

/**
 * Buying and checking Premium. The store account is the only record of a subscription or
 * an unused report: the app saves neither and sends nothing anywhere (DECISIONS D40),
 * except one count without an id if the person agreed to share usage counts (D32).
 */
export interface PremiumStore {
  readonly mode: "demo" | "app_store" | "none";
  plans(): Promise<Result<Plan[], PremiumError>>;
  isActive(): Promise<Result<boolean, PremiumError>>;
  /** Single reports that are paid for but not created yet. */
  reportCredits(): Promise<Result<number, PremiumError>>;
  /** Uses up one credit. Call it only once the report is saved. */
  spendReportCredit(): Promise<Result<null, PremiumError>>;
  buy(id: PlanId): Promise<Result<PurchaseOutcome, PremiumError>>;
  /** Asks the store again; true when an active subscription was found. */
  restore(): Promise<Result<boolean, PremiumError>>;
  /** Opens the system page where a subscription is changed or cancelled. */
  manage(): Promise<Result<null, PremiumError>>;
  /** Called when a purchase arrives outside `buy` (renewal, approval, other device). */
  onChange(listener: () => void): () => void;
}
