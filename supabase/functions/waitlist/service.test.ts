import { readFileSync } from "node:fs";
import { ok } from "core";
import { describe, expect, it } from "vitest";
import { EMAILS, FOOTER } from "./emails";
import {
  createResendSender,
  createToken,
  createWaitlistHandler,
  MAX_EMAILS_PER_HOUR,
  type OutgoingEmail,
  type WaitlistEntry,
  type WaitlistRepo,
} from "./service";

const SECRET = "test-secret";

function setup(sendWorks = true) {
  const rows = new Map<string, WaitlistEntry & { createdAt: Date }>();
  const outbox: OutgoingEmail[] = [];
  const clock = { now: new Date("2027-01-10T08:00:00Z") };
  const repo: WaitlistRepo = {
    countSentSince: (since) =>
      Promise.resolve(
        ok(
          [...rows.values()].filter(
            (r) =>
              r.confirmationSentAt && new Date(r.confirmationSentAt) >= since,
          ).length,
        ),
      ),
    deleteUnconfirmedBefore: (before) => {
      for (const r of rows.values())
        if (!r.confirmedAt && r.createdAt < before) rows.delete(r.id);
      return Promise.resolve(ok(null));
    },
    findOrCreate: (email, locale) => {
      let row = [...rows.values()].find((r) => r.email === email);
      if (!row) {
        row = {
          id: crypto.randomUUID(),
          email,
          locale,
          confirmationSentAt: null,
          confirmedAt: null,
          createdAt: clock.now,
        };
        rows.set(row.id, row);
      }
      return Promise.resolve(ok({ ...row }));
    },
    markSent: (id, at) => {
      const row = rows.get(id);
      if (row) row.confirmationSentAt = at.toISOString();
      return Promise.resolve(ok(null));
    },
    confirm: (id, at) => {
      const row = rows.get(id);
      if (!row) return Promise.resolve(ok(null));
      const first = row.confirmedAt === null;
      row.confirmedAt ??= at.toISOString();
      return Promise.resolve(ok({ entry: { ...row }, first }));
    },
    remove: (id) => {
      rows.delete(id);
      return Promise.resolve(ok(null));
    },
  };
  const handler = createWaitlistHandler({
    repo,
    send: (email) => {
      outbox.push(email);
      return Promise.resolve(sendWorks);
    },
    config: {
      name: "Demo",
      siteUrl: "https://demo.example",
      legalNotice: "Impressum",
      secret: SECRET,
    },
    now: () => clock.now,
  });
  const post = async (body: unknown) =>
    (
      await handler(
        new Request("https://fn.example", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      )
    ).status;
  const signup = (email: string, extra = {}) =>
    post({ action: "signup", email, locale: "de", consent: true, ...extra });
  const linkToken = (page: string) =>
    new RegExp(`/de/${page}/#(\\S+)`).exec(outbox.at(-1)?.text ?? "")?.[1];
  return { rows, outbox, clock, handler, post, signup, linkToken };
}

describe("waitlist", () => {
  it("confirms only through the emailed link, then welcomes once", async () => {
    const t = setup();
    expect(await t.signup(" Ada@Example.test ")).toBe(202);
    expect(t.outbox).toHaveLength(1);
    expect(t.outbox[0]?.to).toBe("ada@example.test");
    const [row] = [...t.rows.values()];
    expect(row?.confirmedAt).toBeNull();

    const token = t.linkToken("confirm");
    expect(await t.post({ action: "confirm", token })).toBe(200);
    expect(row?.confirmedAt).not.toBeNull();
    expect(await t.post({ action: "confirm", token })).toBe(200);
    expect(t.outbox.map((e) => e.subject)).toEqual([
      EMAILS.confirm.de.subject,
      EMAILS.welcome.de.subject,
    ]);
    expect(t.outbox.every((e) => !e.text.includes("{{"))).toBe(true);
  });

  it("deletes the address on unsubscribe", async () => {
    const t = setup();
    await t.signup("ada@example.test");
    const token = t.linkToken("unsubscribe");
    expect(await t.post({ action: "unsubscribe", token })).toBe(200);
    expect(t.rows.size).toBe(0);
  });

  it("rejects forged tokens and tokens made for the other action", async () => {
    const t = setup();
    await t.signup("ada@example.test");
    const id = [...t.rows.keys()][0] ?? "";
    for (const token of [
      "x",
      await createToken("other-secret", "confirm", id),
      await createToken(SECRET, "unsubscribe", id),
    ])
      expect(await t.post({ action: "confirm", token })).toBe(400);
  });

  it("answers the same for known addresses and does not email them again", async () => {
    const t = setup();
    await t.signup("ada@example.test");
    expect(await t.signup("ada@example.test")).toBe(202);
    expect(t.outbox).toHaveLength(1);
    t.clock.now = new Date(t.clock.now.getTime() + 11 * 60_000);
    await t.signup("ada@example.test");
    expect(t.outbox).toHaveLength(2);
  });

  it("forgets unconfirmed addresses after a week", async () => {
    const t = setup();
    await t.signup("ada@example.test");
    const token = t.linkToken("confirm");
    t.clock.now = new Date("2027-01-18T08:00:00Z");
    await t.signup("bob@example.test");
    expect([...t.rows.values()].map((r) => r.email)).toEqual([
      "bob@example.test",
    ]);
    expect(await t.post({ action: "confirm", token })).toBe(404);
  });

  it("stops bots, missing consent, bad input and floods", async () => {
    const t = setup();
    expect(await t.signup("bot@example.test", { website: "x" })).toBe(202);
    expect(await t.signup("a@example.test", { consent: false })).toBe(400);
    expect(await t.signup("not an address")).toBe(400);
    expect(await t.post(null)).toBe(400);
    expect(t.outbox).toHaveLength(0);
    for (let i = 0; i < MAX_EMAILS_PER_HOUR; i++)
      await t.signup(`p${String(i)}@example.test`);
    expect(await t.signup("one-more@example.test")).toBe(429);
  });

  it("reports a failed email and allows only the website's origin", async () => {
    expect(await setup(false).signup("ada@example.test")).toBe(503);
    const response = await setup().handler(
      new Request("https://fn.example", { method: "OPTIONS" }),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(
      "https://demo.example",
    );
  });

  it("uses exactly the texts in docs/marketing, which the phrase check scans", () => {
    const doc = readFileSync("docs/marketing/emails/waitlist.md", "utf8");
    for (const kind of [EMAILS.confirm, EMAILS.welcome])
      for (const { subject, body } of Object.values(kind)) {
        expect(doc).toContain(subject);
        expect(doc).toContain(body);
      }
    for (const footer of Object.values(FOOTER)) expect(doc).toContain(footer);
  });

  it("sends through Resend and treats a network error as not sent", async () => {
    const email = {
      to: "a@example.test",
      subject: "s",
      text: "t",
      headers: {},
    };
    const calls: unknown[] = [];
    const send = createResendSender(
      "key",
      "Demo <hi@demo.example>",
      (_, init) => {
        calls.push(JSON.parse(init?.body as string));
        return Promise.resolve(new Response("{}"));
      },
    );
    expect(await send(email)).toBe(true);
    expect(calls).toEqual([
      { ...email, from: "Demo <hi@demo.example>", to: ["a@example.test"] },
    ]);
    const offline = createResendSender("key", "x", () =>
      Promise.reject(new Error("offline")),
    );
    expect(await offline(email)).toBe(false);
  });
});
