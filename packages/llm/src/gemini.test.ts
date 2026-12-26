import { extractFeatures, safeFallbackReport } from "core";
import { describe, expect, it } from "vitest";
import { GEMINI_CONFIG } from "./config.js";
import { buildGeminiRequest, createGeminiClient } from "./gemini.js";
import { createLiveClient } from "./live.js";

const evidence = extractFeatures({
  episodes: [],
  locale: "en",
  asOf: "2026-04-15T12:00:00Z",
});
const report = safeFallbackReport(evidence, {
  present: false,
  matched_rules: [],
});

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const okBody = (finishReason = "STOP", text = JSON.stringify(report)) => ({
  modelVersion: GEMINI_CONFIG.model,
  candidates: [
    {
      finishReason,
      content: { parts: [{ text: "hm", thought: true }, { text }] },
    },
  ],
  usageMetadata: {
    promptTokenCount: 1000,
    candidatesTokenCount: 400,
    thoughtsTokenCount: 100,
  },
});

/** A client whose HTTP calls return the given responses in order. */
const clientFor = (...responses: Response[]) =>
  createGeminiClient({
    fetch: () => Promise.resolve(responses.shift() ?? answer({}, 500)),
    sleep: () => Promise.resolve(),
  });

describe("Gemini client (D25)", () => {
  it("asks for JSON against the report schema, with supported keywords only", () => {
    const body = buildGeminiRequest(evidence);
    expect(body.generationConfig.thinkingConfig.thinkingLevel).toBe("LOW");
    const schema = JSON.stringify(body.generationConfig.responseFormat);
    expect(schema).toContain('"schema_version":{"type":"string","enum":["1"]}');
    expect(schema).not.toMatch(/"(maxLength|const|\$schema|pattern)":/);
    expect(schema).toContain('"trigger_label"');
  });

  it("returns the validated report; thinking counts as output", async () => {
    const result = await clientFor(answer(okBody())).generateReport(evidence);
    expect(result.ok && result.value.report).toEqual(report);
    expect(result.ok && result.value.usage).toMatchObject({
      inputTokens: 1000,
      outputTokens: 500,
      estimatedCostUsd: 0.00525,
    });
  });

  it("retries 429, then reports the status", async () => {
    const busy = () => answer({}, 429);
    expect(
      (await clientFor(busy(), answer(okBody())).generateReport(evidence)).ok,
    ).toBe(true);
    expect(
      await clientFor(busy(), busy(), busy(), busy()).generateReport(evidence),
    ).toEqual({ ok: false, error: { kind: "api_error", status: 429 } });
  });

  it("maps blocks, truncation, bad JSON and timeouts to typed errors", async () => {
    const kind = async (response: Response) => {
      const result = await clientFor(response).generateReport(evidence);
      return result.ok ? "ok" : result.error.kind;
    };
    expect(
      await kind(answer({ promptFeedback: { blockReason: "OTHER" } })),
    ).toBe("refusal");
    expect(await kind(answer(okBody("SAFETY")))).toBe("refusal");
    expect(await kind(answer(okBody("MAX_TOKENS")))).toBe("max_tokens");
    expect(await kind(answer(okBody("STOP", "no")))).toBe("invalid_json");
    const slow = createGeminiClient({
      fetch: () => {
        const error = new Error("slow");
        error.name = "TimeoutError";
        return Promise.reject(error);
      },
    });
    expect(await slow.generateReport(evidence)).toEqual({
      ok: false,
      error: { kind: "timeout" },
    });
  });

  it("is the live provider", () => {
    expect(createLiveClient()).toHaveProperty("generateReport");
    expect(GEMINI_CONFIG.provider).toBe("gemini");
  });
});
