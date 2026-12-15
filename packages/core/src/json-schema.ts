/**
 * JSON Schema export for the zod `HypothesisReport` (AAI-005).
 * `normalizeJsonSchema` removes the differences that carry no contract meaning
 * (annotations, zod's date-time regex, the safe-integer maximum, redundant
 * `type: "string"` next to enums, `$ref`s) so two schemas can be compared.
 */
import { z } from "zod";
import { HypothesisReport } from "./schemas.js";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type JsonObject = { [k: string]: Json };

const ANNOTATIONS = new Set([
  "$schema",
  "$id",
  "title",
  "description",
  "$defs",
]);

export function reportJsonSchema(): JsonObject {
  return z.toJSONSchema(HypothesisReport, {
    target: "draft-2020-12",
  }) as JsonObject;
}

function isObject(v: Json | undefined): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function resolveRef(root: JsonObject, ref: string): Json {
  if (!ref.startsWith("#/")) throw new Error(`unsupported $ref ${ref}`);
  let node: Json = root;
  for (const part of ref.slice(2).split("/")) {
    if (!isObject(node)) throw new Error(`bad $ref ${ref}`);
    const next: Json | undefined = node[part];
    if (next === undefined) throw new Error(`bad $ref ${ref}`);
    node = next;
  }
  return node;
}

export function normalizeJsonSchema(schema: JsonObject): Json {
  const walk = (node: Json): Json => {
    if (Array.isArray(node)) return node.map(walk);
    if (!isObject(node)) return node;
    const ref = node.$ref;
    if (typeof ref === "string") return walk(resolveRef(schema, ref));
    const out: JsonObject = {};
    for (const [key, value] of Object.entries(node)) {
      if (ANNOTATIONS.has(key)) continue;
      if (key === "pattern" && node.format === "date-time") continue;
      if (key === "maximum" && value === Number.MAX_SAFE_INTEGER) continue;
      if (
        key === "type" &&
        value === "string" &&
        ("enum" in node || "const" in node)
      )
        continue;
      out[key] =
        key === "required" && Array.isArray(value)
          ? [...value].sort()
          : walk(value);
    }
    return out;
  };
  return walk(schema);
}
