import { readFileSync } from "node:fs";
import type { EvidenceRecord } from "core";

export const PROMPT_VERSION = "v1";

const promptsDir = new URL(`../prompts/${PROMPT_VERSION}/`, import.meta.url);
const read = (name: string): string =>
  readFileSync(new URL(name, promptsDir), "utf8");

export const SYSTEM_PROMPT: string = read("system.md");
const DATA_BLOCK_TEMPLATE: string = read("data-block.md");

/**
 * Renders the user turn. The evidence record is serialised as JSON, and any "<" is escaped so
 * free text can never close the <evidence_record> block early.
 */
export function renderDataBlock(evidence: EvidenceRecord): string {
  const json = JSON.stringify(evidence, null, 2).replaceAll("<", "\\u003c");
  return DATA_BLOCK_TEMPLATE.replace("{{EVIDENCE_JSON}}", () => json).replace(
    "{{LOCALE}}",
    evidence.locale,
  );
}
