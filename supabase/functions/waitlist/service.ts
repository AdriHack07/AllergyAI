/**
 * AAI-041 launch sign-up list with double opt-in. An address is only used after its owner
 * presses the button behind the emailed link. Never logs addresses or tokens.
 */
import { err, ok, type Result } from "core";
import { z } from "zod";
import { json } from "../_shared/http";
import { renderEmail, type Locale } from "./emails";

/** Raise when the consent sentence next to the form changes. */
export const CONSENT_TEXT_VERSION = "v1";
export const RESEND_AFTER_MS = 10 * 60_000;
export const UNCONFIRMED_KEPT_MS = 7 * 24 * 60 * 60_000;
export const MAX_EMAILS_PER_HOUR = 60;

export interface WaitlistEntry {
  id: string;
  email: string;
  locale: Locale;
  confirmationSentAt: string | null;
  confirmedAt: string | null;
}
type Stored<T> = Promise<Result<T, "storage_unavailable">>;

export interface WaitlistRepo {
  countSentSince(since: Date): Stored<number>;
  deleteUnconfirmedBefore(before: Date): Stored<null>;
  /** The entry for this address, created if it is new. */
  findOrCreate(
    email: string,
    locale: Locale,
    consentTextVersion: string,
  ): Stored<WaitlistEntry>;
  markSent(id: string, at: Date): Stored<null>;
  /** `first` is false when the address was confirmed before; null when there is no such entry. */
  confirm(
    id: string,
    at: Date,
  ): Stored<{ entry: WaitlistEntry; first: boolean } | null>;
  remove(id: string): Stored<null>;
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  headers: Record<string, string>;
}
export type SendEmail = (email: OutgoingEmail) => Promise<boolean>;

export interface WaitlistConfig {
  /** App name shown in emails. */
  name: string;
  /** Address of the website without a trailing slash; also the only allowed browser origin. */
  siteUrl: string;
  /** Impressum line at the end of each email. */
  legalNotice: string;
  /** Signs the links. Changing it breaks the links in emails already sent. */
  secret: string;
}

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("signup"),
    email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    locale: z.enum(["en", "de"]),
    consent: z.literal(true),
    website: z.string().max(500).default(""),
  }),
  z.object({
    action: z.enum(["confirm", "unsubscribe"]),
    token: z.string().max(200),
  }),
]);

type Purpose = "confirm" | "unsubscribe";
const ARTICLE: Record<Locale, string> = {
  de: "/de/ratgeber/allergietagebuch-fuehren/",
  en: "/en/guides/how-to-keep-an-allergy-diary/",
};

const hmacKey = (secret: string) =>
  crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
const message = (purpose: Purpose, id: string) =>
  new TextEncoder().encode(`${purpose}:${id}`);

/** `<entry id>.<signature>`: nothing secret has to be stored to check it later. */
export async function createToken(
  secret: string,
  purpose: Purpose,
  id: string,
): Promise<string> {
  const signature = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(secret),
    message(purpose, id),
  );
  const hex = Array.from(new Uint8Array(signature), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return `${id}.${hex}`;
}

/** The entry id if the token was made for this purpose, otherwise null. */
export async function readToken(
  secret: string,
  purpose: Purpose,
  token: string,
): Promise<string | null> {
  const match = /^([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(token);
  if (!match?.[1] || !match[2]) return null;
  const signature = Uint8Array.from(match[2].match(/../g) ?? [], (pair) =>
    parseInt(pair, 16),
  );
  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret),
    signature,
    message(purpose, match[1]),
  );
  return valid ? match[1] : null;
}

export function createWaitlistHandler(deps: {
  repo: WaitlistRepo;
  send: SendEmail;
  config: WaitlistConfig;
  now?: () => Date;
}): (request: Request) => Promise<Response> {
  const { repo, send, config, now = () => new Date() } = deps;
  const cors = {
    "access-control-allow-origin": new URL(config.siteUrl).origin,
    "access-control-allow-methods": "POST",
    "access-control-allow-headers": "content-type",
    vary: "origin",
  };

  async function email(
    kind: "confirm" | "welcome",
    entry: WaitlistEntry,
  ): Promise<boolean> {
    const link = async (purpose: Purpose) =>
      `${config.siteUrl}/${entry.locale}/${purpose}/#${await createToken(config.secret, purpose, entry.id)}`;
    const unsubscribe = await link("unsubscribe");
    const { subject, body } = renderEmail(kind, entry.locale, {
      name: config.name,
      confirm_link: await link("confirm"),
      unsubscribe_link: unsubscribe,
      article_link: config.siteUrl + ARTICLE[entry.locale],
      legal_notice: config.legalNotice,
    });
    return send({
      to: entry.email,
      subject,
      text: body,
      headers: { "List-Unsubscribe": `<${unsubscribe}>` },
    });
  }

  async function signup(
    address: string,
    locale: Locale,
  ): Promise<Result<null, "too_many" | "unavailable">> {
    const at = now();
    const ago = (ms: number) => new Date(at.getTime() - ms);
    const cleaned = await repo.deleteUnconfirmedBefore(
      ago(UNCONFIRMED_KEPT_MS),
    );
    const sent = await repo.countSentSince(ago(60 * 60_000));
    if (!cleaned.ok || !sent.ok) return err("unavailable");
    if (sent.value >= MAX_EMAILS_PER_HOUR) return err("too_many");
    const found = await repo.findOrCreate(
      address,
      locale,
      CONSENT_TEXT_VERSION,
    );
    if (!found.ok) return err("unavailable");
    const { confirmedAt, confirmationSentAt, id } = found.value;
    const recent =
      confirmationSentAt !== null &&
      new Date(confirmationSentAt) > ago(RESEND_AFTER_MS);
    if (confirmedAt !== null || recent) return ok(null);
    // Marked first: a repeated request must not send a second email meanwhile.
    const marked = await repo.markSent(id, at);
    if (!marked.ok || !(await email("confirm", found.value)))
      return err("unavailable");
    return ok(null);
  }

  async function handle(request: Request): Promise<Response> {
    if (request.method !== "POST") return json(405, { error: "post_only" });
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json(400, { error: "invalid" });
    const body = parsed.data;

    if (body.action === "signup") {
      // Honeypot: people never see this field, so a filled one is a bot. It gets the normal answer.
      if (body.website !== "") return json(202, { ok: true });
      const result = await signup(body.email, body.locale);
      if (result.ok) return json(202, { ok: true });
      return json(result.error === "too_many" ? 429 : 503, {
        error: result.error,
      });
    }

    const id = await readToken(config.secret, body.action, body.token);
    if (!id) return json(400, { error: "invalid" });
    if (body.action === "unsubscribe") {
      const removed = await repo.remove(id);
      return removed.ok
        ? json(200, { ok: true })
        : json(503, { error: "unavailable" });
    }
    const confirmed = await repo.confirm(id, now());
    if (!confirmed.ok) return json(503, { error: "unavailable" });
    if (!confirmed.value) return json(404, { error: "expired" });
    // The sign-up counts even if the welcome email fails.
    if (confirmed.value.first) await email("welcome", confirmed.value.entry);
    return json(200, { ok: true });
  }

  return async (request) => {
    const response =
      request.method === "OPTIONS"
        ? new Response(null, { status: 204 })
        : await handle(request);
    for (const [name, value] of Object.entries(cors))
      response.headers.set(name, value);
    return response;
  };
}

/** Sends through Resend (DECISIONS D8). `from` must use a domain verified there. */
export function createResendSender(
  apiKey: string,
  from: string,
  fetcher: typeof fetch = fetch,
): SendEmail {
  return async (email) => {
    try {
      const response = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ from, ...email, to: [email.to] }),
      });
      return response.ok;
    } catch {
      return false;
    }
  };
}
