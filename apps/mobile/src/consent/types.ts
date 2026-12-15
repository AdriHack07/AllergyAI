import type { ConsentRecord, ConsentType, Result } from "core";

export type ConsentError = "storage_unavailable" | "not_configured";

/** Where consent records live: the browser in the demo, public.consents with Supabase. */
export interface ConsentStore {
  list(): Promise<Result<ConsentRecord[], ConsentError>>;
  grant(types: readonly ConsentType[]): Promise<Result<null, ConsentError>>;
  withdraw(type: ConsentType): Promise<Result<null, ConsentError>>;
}
