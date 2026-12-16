/**
 * AAI-042: the legal pages are drafts until a lawyer has reviewed them. While this is
 * false, every legal page shows the "DRAFT – pending legal review" banner and is marked
 * noindex. `scripts/check-legal-flag.mjs` (CI) fails when it is true on a pull request
 * without the `legal-approved` label, so only Adrien can switch it.
 */
export const LEGAL_APPROVED = false;

export const LEGAL_PAGES = ["privacy", "terms", "imprint", "cookies"] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];
