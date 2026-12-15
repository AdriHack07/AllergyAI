import { z } from "zod";
import { err, ok, type Result } from "./result.js";

/**
 * Explicit consent (GDPR Art. 9(2)(a), AAI-013). Each type is a separate, unticked choice.
 * - health_data: required to store and process episodes at all.
 * - ai_processing: required for AI reports; logging works without it.
 * - photo_storage: optional.
 */
export const CONSENT_TYPES = [
  "health_data",
  "ai_processing",
  "photo_storage",
] as const;
export const ConsentType = z.enum(CONSENT_TYPES);
export type ConsentType = z.infer<typeof ConsentType>;

/** Bump when the consent text changes; older grants then no longer count. */
export const CONSENT_VERSION = "v1";

export const ConsentRecord = z.object({
  consent_type: ConsentType,
  version: z.string().min(1),
  granted_at: z.iso.datetime({ offset: true }),
  withdrawn_at: z.iso.datetime({ offset: true }).nullable(),
});
export type ConsentRecord = z.infer<typeof ConsentRecord>;

/** Consent types currently granted for the current text version and not withdrawn. */
export function activeConsents(
  records: readonly ConsentRecord[],
  version: string = CONSENT_VERSION,
): Set<ConsentType> {
  return new Set(
    records
      .filter((r) => r.version === version && r.withdrawn_at === null)
      .map((r) => r.consent_type),
  );
}

export interface ConsentRequired {
  readonly status: 403;
  readonly code: "consent_required";
  readonly consent_type: ConsentType;
}

/**
 * Gate for server-side processing (edge functions call this before doing any work).
 * AI reports need both health_data and ai_processing.
 */
export function assertConsent(
  records: readonly ConsentRecord[],
  needed: ConsentType,
  version: string = CONSENT_VERSION,
): Result<null, ConsentRequired> {
  const active = activeConsents(records, version);
  const required: ConsentType[] =
    needed === "health_data" ? ["health_data"] : ["health_data", needed];
  const missing = required.find((t) => !active.has(t));
  return missing
    ? err({ status: 403, code: "consent_required", consent_type: missing })
    : ok(null);
}
