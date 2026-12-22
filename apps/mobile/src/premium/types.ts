import type { Result } from "core";

export type PlanId = "yearly" | "monthly";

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
 * Buying and checking Premium. The store account is the only record of a purchase:
 * nothing about it is saved by the app or sent anywhere else (DECISIONS D40).
 */
export interface PremiumStore {
  readonly mode: "demo" | "app_store" | "none";
  plans(): Promise<Result<Plan[], PremiumError>>;
  isActive(): Promise<Result<boolean, PremiumError>>;
  buy(id: PlanId): Promise<Result<PurchaseOutcome, PremiumError>>;
  /** Asks the store again; true when an active subscription was found. */
  restore(): Promise<Result<boolean, PremiumError>>;
  /** Opens the system page where a subscription is changed or cancelled. */
  manage(): Promise<Result<null, PremiumError>>;
  /** Called when a purchase arrives outside `buy` (renewal, approval, other device). */
  onChange(listener: () => void): () => void;
}
