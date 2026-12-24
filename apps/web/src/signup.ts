import { withBase } from "./content.js";
import type { Lang } from "./pages-list.js";

export type SignUpAnswer = "sent" | "invalid" | "busy" | "later";

/** What to tell the visitor for each answer of the waitlist endpoint (AAI-041). */
export function answerFor(status: number): SignUpAnswer {
  if (status === 202) return "sent";
  if (status === 400) return "invalid";
  if (status === 429) return "busy";
  return "later";
}

/**
 * The form appears only when both build variables are set: PUBLIC_WAITLIST_URL (the endpoint) and
 * PUBLIC_PRIVACY_PATH (the published privacy policy, e.g. "/{lang}/privacy/"). Consent without a
 * policy to read would not count, so one without the other keeps the "coming soon" text.
 */
export function signUp(
  env: { waitlistUrl?: string; privacyPath?: string },
  lang: Lang,
  base: string,
): { url: string; privacyHref: string } | null {
  if (!env.waitlistUrl || !env.privacyPath) return null;
  return {
    url: env.waitlistUrl,
    privacyHref: withBase(base, env.privacyPath.replace("{lang}", lang)),
  };
}
