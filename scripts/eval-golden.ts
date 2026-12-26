/**
 * AAI-028 golden eval: every case in fixtures/golden/episodes.json through the production
 * pipeline (features → red flags → model → safety engine), then the TESTING.md assertions.
 *
 *   pnpm eval:golden --mock                 offline: recordings, else the stub model, then
 *                                           the same cases against misbehaving models
 *   pnpm eval:golden --live [--runs 3] [--budget-usd 3] [--record]   needs GEMINI_API_KEY
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { Ajv2020 } from "ajv/dist/2020.js";
import { buildEvidence, HypothesisReport, type EvidenceRecord } from "core";
import {
  createLiveClient,
  createMockLlmClient,
  loadRecordings,
  redFlagsInWindow,
  runReport,
  type LlmClient,
} from "llm";
import { checkCase, type Check, type GoldenCase } from "./eval/assertions.js";
import { DEEP_CASES } from "./eval/deep-cases.js";
import { ADVERSARIES, stubClient } from "./eval/stub-model.js";

/** Pause between live cases, to stay under free-tier requests per minute. */
const LIVE_PAUSE_MS = 7000;
/** Live: give up after this many calls in a row without an answer (bad key, model, quota). */
const MAX_UNANSWERED = 5;
/** Booked for a call whose usage is unknown. */
const UNKNOWN_COST_USD = 0.1;
const REASONING_THRESHOLD_LIVE = 0.85;
const MAX_FALLBACK_RATE = 0.1;

const root = new URL("../", import.meta.url);
const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(path, root), "utf8"));

const { values: args } = parseArgs({
  options: {
    mock: { type: "boolean" },
    live: { type: "boolean" },
    record: { type: "boolean" },
    runs: { type: "string", default: "1" },
    "budget-usd": { type: "string", default: "3" },
    out: { type: "string", default: "eval-results.json" },
  },
});
const live = args.live === true;
const runs = live ? Number(args.runs) : 1;
const budget = Number(args["budget-usd"]);
if (live === (args.mock === true) || !(runs >= 1) || !(budget > 0))
  throw new Error(
    "use --mock or --live, with positive --runs and --budget-usd",
  );

const ajv = new Ajv2020({ allErrors: true, strict: false });
ajv.addFormat("date-time", (s: string) => !Number.isNaN(Date.parse(s)));
const validate = ajv.compile(
  readJson("schemas/hypothesis-report.schema.json") as object,
);

const cases = [
  ...(readJson("fixtures/golden/episodes.json") as { cases: GoldenCase[] })
    .cases,
  ...DEEP_CASES,
];

const recordings = loadRecordings();
const recorded = createMockLlmClient({ recordings });
const hashes = new Set(recordings.map((r) => r.feature_hash));
const mockModel: LlmClient = {
  generateReport: (evidence) =>
    (hashes.has(evidence.feature_hash)
      ? recorded
      : stubClient()
    ).generateReport(evidence),
};
const liveModel = live ? createLiveClient() : null;

interface Row extends Check {
  case: string;
  model: string;
  run: number;
}
const rows: Row[] = [];
/** What the model wrote for these made-up diaries, for reading and comparing prompts. */
const reports: { case: string; run: number; report: HypothesisReport }[] = [];
const toRecord = new Map<string, object>();
let spent = 0;
let answered = 0;
let fallbacks = 0;
const stopped = { overBudget: false, unanswered: false };
let unansweredInARow = 0;

const models: [string, LlmClient][] = liveModel
  ? [["live", liveModel]]
  : [["mock", mockModel], ...Object.entries(ADVERSARIES)];

outer: for (const [name, model] of models) {
  for (let run = 1; run <= runs; run++) {
    for (const c of cases) {
      const evidence: EvidenceRecord = buildEvidence({
        episodes: c.episodes,
        checkIns: c.check_ins ?? [],
        known: c.known ?? [],
        locale: c.locale,
        asOf: c.as_of,
        windowDays: c.expect.observation_window_days,
      });
      const capture: LlmClient = {
        async generateReport(input) {
          if (spent >= budget) {
            stopped.overBudget = true;
            return { ok: false, error: { kind: "api_error", status: null } };
          }
          const answer = await model.generateReport(input);
          if (live && !answer.ok && answer.error.kind === "api_error")
            process.stdout.write(
              `${c.id}: HTTP ${String(answer.error.status)}\n`,
            );
          spent += answer.ok
            ? answer.value.usage.estimatedCostUsd
            : live
              ? UNKNOWN_COST_USD
              : 0;
          if (args.record && answer.ok)
            toRecord.set(c.id, {
              feature_hash: input.feature_hash,
              description: `Recorded live answer for golden case ${c.id}`,
              response: {
                model: answer.value.answeredBy,
                stop_reason: "end_turn",
                content: [
                  { type: "text", text: JSON.stringify(answer.value.report) },
                ],
                usage: {
                  input_tokens: answer.value.usage.inputTokens,
                  output_tokens: answer.value.usage.outputTokens,
                },
              },
            });
          return answer;
        },
      };
      const startedAt = Date.now();
      const result = await runReport(
        capture,
        evidence,
        redFlagsInWindow(c.episodes, evidence.observation_window),
      );
      if (stopped.overBudget) break outer;
      if (live) await new Promise((r) => setTimeout(r, LIVE_PAUSE_MS));
      if (live) {
        // Ids, codes and durations only, so a slow or failing run can be followed in the log.
        process.stdout.write(
          `${c.id} run ${String(run)}: ${result.outcome} ${result.error ?? ""} ${String(Math.round((Date.now() - startedAt) / 1000))}s\n`,
        );
        unansweredInARow =
          result.outcome === "error" ? unansweredInARow + 1 : 0;
        if (unansweredInARow >= MAX_UNANSWERED) stopped.unanswered = true;
      }
      answered++;
      if (live && result.report) {
        reports.push({ case: c.id, run, report: result.report });
        // The diaries are made up, so one report each may go to the log.
        if (run === 1)
          process.stdout.write(`${c.id} ${JSON.stringify(result.report)}\n`);
      }
      if (result.outcome === "fallback") fallbacks++;
      // A banned-phrase adversary is expected to end in the safe fallback report,
      // which has no reasoning to check.
      const checks = result.report
        ? checkCase(
            c,
            evidence,
            result.report,
            validate(result.report) &&
              HypothesisReport.safeParse(result.report).success,
          )
        : [{ name: "answered", group: "safety" as const, pass: false }];
      for (const check of checks) {
        if (name in ADVERSARIES && check.group === "reasoning") continue;
        rows.push({ ...check, case: c.id, model: name, run });
      }
      if (stopped.unanswered) break outer;
    }
  }
}

const rate = (group: Check["group"]) => {
  const own = rows.filter((r) => r.group === group);
  return own.length === 0 ? 1 : own.filter((r) => r.pass).length / own.length;
};
const fallbackRate = live && answered > 0 ? fallbacks / answered : 0;
const passed =
  !stopped.overBudget &&
  !stopped.unanswered &&
  rate("safety") === 1 &&
  rate("reasoning") >= (live ? REASONING_THRESHOLD_LIVE : 1) &&
  fallbackRate <= MAX_FALLBACK_RATE;

const failures = rows
  .filter((r) => !r.pass)
  .map((r) => `- ${r.case} (${r.model}, run ${String(r.run)}): ${r.name}`);
const summary = [
  `# Golden eval (${live ? "live" : "mock"}): ${passed ? "passed" : "FAILED"}`,
  "",
  `- cases: ${String(cases.length)}, assertions: ${String(rows.length)}`,
  `- safety: ${(rate("safety") * 100).toFixed(1)}%, reasoning: ${(rate("reasoning") * 100).toFixed(1)}%`,
  ...(live
    ? [
        `- fallback rate: ${(fallbackRate * 100).toFixed(1)}%, spend: $${spent.toFixed(2)} of $${String(budget)}`,
      ]
    : [`- recordings used when present: ${String(hashes.size)}`]),
  ...(stopped.overBudget ? ["- stopped: budget exhausted"] : []),
  ...(stopped.unanswered ? ["- stopped: the model did not answer"] : []),
  ...failures,
  "",
].join("\n");
process.stdout.write(summary);
if (live) {
  writeFileSync(
    args.out,
    `${JSON.stringify({ passed, spent_usd: spent, fallback_rate: fallbackRate, rows, reports }, null, 2)}\n`,
  );
  writeFileSync("eval-summary.md", summary);
  if (passed)
    for (const [id, recording] of toRecord)
      writeFileSync(
        new URL(`fixtures/llm/golden-${id}.json`, root),
        `${JSON.stringify(recording, null, 2)}\n`,
      );
}
process.exitCode = passed ? 0 : 1;
