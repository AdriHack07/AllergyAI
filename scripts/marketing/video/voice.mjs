#!/usr/bin/env node
// Downloads the voice named in config.json into <dir>/voice.onnx and checks it.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const { voice } = JSON.parse(
  readFileSync(new URL("config.json", import.meta.url), "utf8"),
);
const dir = process.argv[2] ?? "voice";

async function get(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

const model = await get(voice.url);
const sum = createHash("sha256").update(model).digest("hex");
if (sum !== voice.sha256) throw new Error(`Unexpected voice file: ${sum}`);
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "voice.onnx"), model);
writeFileSync(join(dir, "voice.onnx.json"), await get(`${voice.url}.json`));
console.log(`Voice saved in ${dir}`);
