import { err, ok } from "core";
import type { PremiumStore } from "./types";

/** Platforms without a store (web, Android for now): Premium can't be bought. */
export function createNoPremiumStore(): PremiumStore {
  const unavailable = () => Promise.resolve(err("unavailable" as const));
  return {
    mode: "none",
    plans: unavailable,
    isActive: () => Promise.resolve(ok(false)),
    reportCredits: () => Promise.resolve(ok(0)),
    spendReportCredit: unavailable,
    buy: unavailable,
    restore: unavailable,
    manage: unavailable,
    onChange: () => () => undefined,
  };
}
