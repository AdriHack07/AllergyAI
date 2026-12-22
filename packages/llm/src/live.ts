import { createAnthropicClient } from "./anthropic.js";
import { LLM_CONFIG, type LlmConfig } from "./config.js";
import { createGeminiClient } from "./gemini.js";
import type { LlmClient } from "./types.js";

/** The real client for the configured provider (DECISIONS D25). Server-side only. */
export function createLiveClient(config: LlmConfig = LLM_CONFIG): LlmClient {
  return config.provider === "gemini"
    ? createGeminiClient({ config })
    : createAnthropicClient({ config });
}
