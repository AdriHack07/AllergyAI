import { readdirSync, readFileSync } from "node:fs";
import { err, type Result } from "core";
import { LLM_CONFIG, type LlmConfig } from "./config.js";
import { parseReportResponse } from "./parse.js";
import type {
  LlmClient,
  LlmError,
  RawLlmResponse,
  ReportResult,
} from "./types.js";

/**
 * A recorded LLM exchange in fixtures/llm/*.json, keyed by the evidence record's feature_hash.
 * `response` is replayed through the production parser; `simulate` reproduces transport failures.
 */
export interface LlmRecording {
  readonly feature_hash: string;
  readonly description?: string;
  readonly response?: RawLlmResponse;
  readonly simulate?: "timeout" | "api_error";
}

export const DEFAULT_RECORDINGS_DIR = new URL(
  "../../../fixtures/llm/",
  import.meta.url,
);

export function loadRecordings(
  dir: URL = DEFAULT_RECORDINGS_DIR,
): LlmRecording[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map(
      (name) =>
        JSON.parse(readFileSync(new URL(name, dir), "utf8")) as LlmRecording,
    );
}

/** Deterministic client for CI and previews: no network, no API key. */
export function createMockLlmClient(
  options: { recordings?: readonly LlmRecording[]; config?: LlmConfig } = {},
): LlmClient {
  const config = options.config ?? LLM_CONFIG;
  const byHash = new Map(
    (options.recordings ?? loadRecordings()).map(
      (r) => [r.feature_hash, r] as const,
    ),
  );
  return {
    generateReport(evidence): Promise<Result<ReportResult, LlmError>> {
      const recording = byHash.get(evidence.feature_hash);
      if (!recording) {
        return Promise.resolve(
          err({ kind: "no_recording", featureHash: evidence.feature_hash }),
        );
      }
      if (recording.simulate === "timeout")
        return Promise.resolve(err({ kind: "timeout" }));
      if (recording.simulate === "api_error" || !recording.response) {
        return Promise.resolve(err({ kind: "api_error", status: 500 }));
      }
      return Promise.resolve(parseReportResponse(recording.response, config));
    },
  };
}
