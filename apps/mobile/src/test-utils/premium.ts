import { memoryStore } from "../backend/mock";
import { createDemoPremiumStore, DEMO_PREMIUM_KEY } from "../premium/demo";

/** The demo purchase store, with or without Premium. */
export function premiumStore(active: boolean) {
  const store = memoryStore();
  if (active) store.setItem(DEMO_PREMIUM_KEY, "1");
  return createDemoPremiumStore(store);
}
