import { json } from "../_shared/http";
import { adminClient, serve, setting } from "../_shared/runtime";
import { createSupabaseWaitlistRepo } from "./repo";
import { createResendSender, createWaitlistHandler } from "./service";

/** Closed (503) until every setting is there, so no address is stored that can't be confirmed. */
function handler(): (request: Request) => Promise<Response> {
  const apiKey = setting("RESEND_API_KEY");
  const from = setting("WAITLIST_FROM");
  const name = setting("WAITLIST_NAME");
  const siteUrl = setting("WAITLIST_SITE_URL");
  const legalNotice = setting("WAITLIST_LEGAL_NOTICE");
  const secret = setting("WAITLIST_SECRET");
  if (!apiKey || !from || !name || !siteUrl || !legalNotice || !secret)
    return () => Promise.resolve(json(503, { error: "unavailable" }));
  return createWaitlistHandler({
    repo: createSupabaseWaitlistRepo(adminClient()),
    send: createResendSender(apiKey, from),
    config: { name, siteUrl, legalNotice, secret },
  });
}
serve(handler());
