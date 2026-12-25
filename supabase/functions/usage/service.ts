/**
 * AAI-112 usage collector (D32). POST takes a batch of counts from the app, GET gives the
 * weekly loop its readout. Plain TypeScript like the other functions (D22).
 *
 * The app has no sign-in, so POST is open: every batch is checked against the fixed list in
 * packages/core and a daily limit caps abuse. Never read or log the IP address or headers here.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { UsageBatch, daysBetween } from "core";
import { bearerToken, json } from "../_shared/http";

export const MAX_BODY_CHARS = 100_000;
export const MAX_BATCHES_PER_DAY = 20_000;
/** Counts wait on the phone while it is offline; older ones are refused. */
const MAX_AGE_DAYS = 120;

export interface UsageStore {
  record(batch: UsageBatch): Promise<"ok" | "repeat" | "full" | "error">;
  readout(): Promise<unknown>;
}

export function createUsageStore(admin: SupabaseClient): UsageStore {
  return {
    async record(batch) {
      const response = await admin.rpc("record_usage", {
        batch,
        per_day: MAX_BATCHES_PER_DAY,
      });
      const result: unknown = response.data;
      if (response.error) return "error";
      return result === "ok" || result === "repeat" || result === "full"
        ? result
        : "error";
    },
    async readout() {
      const response = await admin.rpc("usage_readout");
      return response.error ? null : (response.data as unknown);
    },
  };
}

async function sameToken(a: string, b: string): Promise<boolean> {
  const digest = async (s: string) =>
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    );
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  return x.reduce((diff, byte, i) => diff | (byte ^ (y[i] ?? 0)), 0) === 0;
}

export function createUsageHandler(
  store: UsageStore,
  /** Secret shared with the weekly workflow. Without it the readout stays closed. */
  readoutToken: string | undefined,
  now: () => Date = () => new Date(),
): (request: Request) => Promise<Response> {
  return async (request) => {
    if (request.method === "GET") {
      const token = bearerToken(request);
      if (!token || !readoutToken || !(await sameToken(token, readoutToken)))
        return json(401, { error: "unauthorized" });
      const rows = await store.readout();
      return rows === null
        ? json(500, { error: "storage_unavailable" })
        : json(200, rows);
    }
    if (request.method !== "POST")
      return json(405, { error: "method_not_allowed" });
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_CHARS)
      return json(413, { error: "too_large" });
    const text = await request.text();
    if (text.length > MAX_BODY_CHARS) return json(413, { error: "too_large" });
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return json(400, { error: "bad_request" });
    }
    const batch = UsageBatch.safeParse(raw);
    const today = now().toISOString().slice(0, 10);
    const daysOk =
      batch.success &&
      batch.data.counts.every((c) => {
        const age = daysBetween(c.day, today);
        return age >= -1 && age <= MAX_AGE_DAYS;
      });
    if (!batch.success || !daysOk) return json(400, { error: "bad_request" });
    const result = await store.record(batch.data);
    if (result === "error") return json(500, { error: "storage_unavailable" });
    if (result === "full") return json(503, { error: "daily_limit" });
    return json(200, { result });
  };
}
