import { safeFallbackReport } from "core";
import { describe, expect, it } from "vitest";
import type { Caller } from "../_shared/auth";
import { createReportEndpoint } from "./endpoint";
import { chooseLlm, standInLlm } from "./provider";
import type { ReportRepo } from "./service";

const caller = { userId: "u1" } as Caller;
const post = (token: string | null = "t") =>
  new Request("http://x.test/generate-report", {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: JSON.stringify({ locale: "en" }),
  });

const repo: ReportRepo = {
  hasConsent: () => Promise.resolve({ ok: true, value: false }),
  loadDiary: () => Promise.reject(new Error("secret note")),
  reserve: () => Promise.reject(new Error("not reached")),
  finish: () => Promise.reject(new Error("not reached")),
};

function endpoint(llm: typeof standInLlm | null, used: ReportRepo = repo) {
  const events: unknown[] = [];
  const serve = createReportEndpoint({
    authenticate: (token) => Promise.resolve(token === "t" ? caller : null),
    repoFor: () => used,
    llm,
    log: (e) => events.push(e),
  });
  return { serve, events };
}

describe("generate-report endpoint", () => {
  it("answers the preflight and marks replies readable", async () => {
    const { serve } = endpoint(standInLlm);
    const preflight = await serve(
      new Request("http://x.test", { method: "OPTIONS" }),
    );
    expect(preflight.status).toBe(204);
    const refused = await serve(post(null));
    expect(refused.status).toBe(401);
    expect(refused.headers.get("access-control-allow-origin")).toBe("*");
    expect((await serve(post())).status).toBe(403);
  });

  it("fails closed without a model, touching no storage", async () => {
    const { serve } = endpoint(null);
    const reply = await serve(post());
    expect(reply.status).toBe(503);
    expect(await reply.json()).toEqual({ error: "model_unavailable" });
  });

  it("logs a code only when something throws", async () => {
    const { serve, events } = endpoint(standInLlm, {
      ...repo,
      hasConsent: () => Promise.resolve({ ok: true, value: true }),
    });
    const reply = await serve(post());
    expect(reply.status).toBe(500);
    expect(await reply.json()).toEqual({ error: "internal" });
    expect(events).toEqual([
      { function: "generate-report", error: "internal" },
    ]);
  });
});

describe("chooseLlm", () => {
  const local = "http://kong:8000";
  const hosted = "https://abc.supabase.co";

  it("uses the stand-in only with the switch on a local stack", () => {
    const settings = { apiKey: null };
    expect(chooseLlm({ ...settings, flag: "mock", supabaseUrl: local })).toBe(
      standInLlm,
    );
    expect(
      chooseLlm({ ...settings, flag: "mock", supabaseUrl: hosted }),
    ).toBeNull();
    expect(
      chooseLlm({ ...settings, flag: null, supabaseUrl: local }),
    ).toBeNull();
  });

  it("uses the real client once there is a key", () => {
    const llm = chooseLlm({ flag: null, supabaseUrl: hosted, apiKey: "k" });
    expect(llm).not.toBeNull();
    expect(llm).not.toBe(standInLlm);
  });

  it("the stand-in claims nothing", async () => {
    const evidence = {
      locale: "en",
      observation_window: {
        start: "2026-01-01T00:00:00Z",
        end: "2026-02-01T00:00:00Z",
      },
      sample_size: 1,
      missing_data: [],
    } as unknown as Parameters<typeof safeFallbackReport>[0];
    const answer = await standInLlm.generateReport(evidence);
    expect(answer.ok && answer.value.report.hypotheses).toEqual([]);
  });
});
