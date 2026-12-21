import { createClient } from "@supabase/supabase-js";
import { safeFallbackReport } from "core";
import type { LlmClient } from "llm";
import { describe, expect, it } from "vitest";
import { createSupabaseBackend } from "../../apps/mobile/src/backend/supabase";
import { createSupabaseConsentStore } from "../../apps/mobile/src/consent/supabase";
import { createSupabaseReportRepo } from "../functions/generate-report/repo";
import { generateReport } from "../functions/generate-report/service";
import { localServiceRoleKey, localSupabase, signInFreshUser } from "./local";

// AAI-027: the Supabase repo behind generate-report, with a stand-in model.
const options = { auth: { persistSession: false, autoRefreshToken: false } };

const llm: LlmClient = {
  generateReport: (evidence) =>
    Promise.resolve({
      ok: true,
      value: {
        report: safeFallbackReport(evidence, {
          present: false,
          matched_rules: [],
        }),
        usage: {
          model: "stand-in",
          inputTokens: 10,
          outputTokens: 10,
          cacheReadInputTokens: 0,
          estimatedCostUsd: 0.001,
        },
        answeredBy: "stand-in",
      },
    }),
};

describe("generate-report on local Supabase", () => {
  it(
    "needs consent, stores report and audit, stops at the daily limit",
    { timeout: 90_000 },
    async () => {
      const { apiUrl, anonKey, mailpitUrl } = localSupabase();
      const admin = createClient(apiUrl, localServiceRoleKey(), options);
      const user = createClient(apiUrl, anonKey, options);
      await signInFreshUser(user, mailpitUrl);
      const { data } = await user.auth.getUser();
      const userId = data.user?.id ?? "";
      const deps = {
        repo: createSupabaseReportRepo(user, admin, userId),
        llm,
      };
      const consents = createSupabaseConsentStore(user);

      expect(await generateReport(deps, "en")).toEqual({
        ok: false,
        error: "consent_required",
      });
      await consents.grant(["health_data", "ai_processing"]);
      const created = await createSupabaseBackend(user).createEpisode({
        started_at: new Date(Date.now() - 3_600_000).toISOString(),
        timezone: "Europe/Vienna",
        severity: 1,
        duration_minutes: null,
        onset_to_peak_minutes: null,
        symptoms: ["sneezing"],
        exposures: [],
        notes: "",
        location: null,
        context: null,
        red_flag_rules: [],
      });
      expect(created.ok).toBe(true);

      for (let i = 0; i < 5; i++)
        expect((await generateReport(deps, "en")).ok).toBe(true);
      expect(await generateReport(deps, "en")).toEqual({
        ok: false,
        error: "rate_limited",
      });

      const reports = await user.from("reports").select("id");
      expect(reports.data).toHaveLength(5);
      const audit = await admin
        .from("inference_audit")
        .select("outcome, report_id, feature_hash")
        .eq("user_id", userId);
      expect(audit.data).toHaveLength(5);
      expect(audit.data?.every((a) => a.outcome === "ok" && a.report_id)).toBe(
        true,
      );
    },
  );
});
