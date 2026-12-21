import { safeFallbackReport, type Episode, type EvidenceRecord } from "core";
import { createAnthropicClient, type LlmClient } from "llm";
import { describe, expect, it, vi } from "vitest";
import { createHandler } from "./handler";
import type { AuditEntry, GenerateDeps, ReportRepo } from "./service";

const NOW = new Date("2026-04-15T12:00:00Z");
const CANARY = "CANARY-7f3a-note";

const episode = (id: string): Episode => ({
  id,
  started_at: "2026-04-14T08:30:00Z",
  timezone: "Europe/Vienna",
  severity: 1,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [{ category: "animal", item: "cat" }],
  notes: CANARY,
  location: null,
  context: null,
});

/** A model that answers with `text`, or a schema-valid report when text is null. */
const model = (text: string | null): LlmClient =>
  createAnthropicClient({
    createMessage: (body) => {
      const locale = body.messages[0]?.content.includes('"de"') ? "de" : "en";
      const evidence = {
        locale,
        observation_window: {
          start: NOW.toISOString(),
          end: NOW.toISOString(),
        },
        sample_size: 1,
        missing_data: [],
      } as unknown as EvidenceRecord;
      return Promise.resolve({
        model: body.model,
        stop_reason: "end_turn",
        content: [
          {
            type: "text",
            text:
              text ??
              JSON.stringify(
                safeFallbackReport(evidence, {
                  present: false,
                  matched_rules: [],
                }),
              ),
          },
        ],
        usage: { input_tokens: 1000, output_tokens: 500 },
      });
    },
  });

function setup(
  options: {
    consent?: boolean;
    episodes?: Episode[];
    spentUsd?: number;
    llm?: LlmClient;
  } = {},
) {
  const audits: AuditEntry[] = [];
  const logs: unknown[] = [];
  let calls = 0;
  const repo: ReportRepo = {
    hasConsent: () =>
      Promise.resolve({ ok: true, value: options.consent ?? true }),
    loadDiary: () =>
      Promise.resolve({
        ok: true,
        value: {
          episodes: options.episodes ?? [episode("e1")],
          checkIns: [],
        },
      }),
    reserve: ({ perDay, monthlyUsd }) => {
      if (calls >= perDay)
        return Promise.resolve({ ok: false, error: "rate_limited" });
      if ((options.spentUsd ?? 0) >= monthlyUsd)
        return Promise.resolve({ ok: false, error: "budget_exhausted" });
      calls++;
      return Promise.resolve({ ok: true, value: `audit-${String(calls)}` });
    },
    finish: (_id, audit, report) => {
      audits.push(audit);
      return Promise.resolve({ ok: true, value: report ? "report-1" : null });
    },
  };
  const deps: GenerateDeps = {
    repo,
    llm: options.llm ?? model(null),
    now: () => NOW,
    log: (event) => logs.push(event),
  };
  const handler = createHandler((token) =>
    Promise.resolve(token === "good" ? deps : null),
  );
  const call = async (token = "good", body: unknown = { locale: "en" }) => {
    const res = await handler(
      new Request("http://local/generate-report", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: (await res.json()) as unknown };
  };
  return { call, audits, logs };
}

describe("generate-report (AAI-027)", () => {
  it("happy path: 200 with a report and an audit row", async () => {
    const t = setup();
    const res = await t.call();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: "report-1",
      report: { sample_size: 1, overall_status: "insufficient_evidence" },
    });
    expect(t.audits[0]).toMatchObject({
      outcome: "ok",
      prompt_version: "v1",
      input_tokens: 1000,
      output_tokens: 500,
      est_cost_usd: 0.014,
    });
  });

  it("bad token 401, bad body 400, no episodes 409", async () => {
    expect((await setup().call("bad")).status).toBe(401);
    expect((await setup().call("good", { locale: "fr" })).status).toBe(400);
    expect((await setup({ episodes: [] }).call()).status).toBe(409);
  });

  it("no consent: 403 and nothing is booked", async () => {
    const t = setup({ consent: false });
    expect((await t.call()).status).toBe(403);
    expect(t.audits).toEqual([]);
  });

  it("6th call in a day: 429", async () => {
    const t = setup();
    for (let i = 0; i < 5; i++) expect((await t.call()).status).toBe(200);
    expect((await t.call()).status).toBe(429);
  });

  it("spend guard: 503 budget_exhausted", async () => {
    expect(await setup({ spentUsd: 40 }).call()).toEqual({
      status: 503,
      body: { error: "budget_exhausted" },
    });
  });

  it("invalid model output: fallback report stored, outcome fallback", async () => {
    const t = setup({ llm: model("not json") });
    const res = await t.call();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ report: { hypotheses: [] } });
    expect(t.audits[0]).toMatchObject({
      outcome: "fallback",
      est_cost_usd: 0.1,
    });
  });

  it("no answer from the model: 502, audited as error", async () => {
    const llm: LlmClient = {
      generateReport: () =>
        Promise.resolve({ ok: false, error: { kind: "timeout" } }),
    };
    const t = setup({ llm });
    expect((await t.call()).status).toBe(502);
    expect(t.audits[0]?.outcome).toBe("error");
  });

  it("a note never reaches logs, console or the audit row", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (m) => vi.spyOn(console, m),
    );
    const t = setup({ llm: model(`{"oops":"${CANARY}"}`) });
    await t.call();
    const captured = JSON.stringify([
      t.logs,
      t.audits,
      spies.map((s) => s.mock.calls),
    ]);
    expect(captured).not.toContain(CANARY);
    expect(t.logs).toHaveLength(1);
    spies.forEach((s) => {
      s.mockRestore();
    });
  });
});
