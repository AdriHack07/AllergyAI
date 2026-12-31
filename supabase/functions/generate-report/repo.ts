/**
 * ReportRepo on Supabase. `user` carries the caller's JWT, so Row Level Security limits all
 * diary reads to their rows; `admin` (service role) writes the report and the audit row.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { err, ok } from "core";
import { z } from "zod";
import { createSupabaseBackend } from "../../../apps/mobile/src/backend/supabase";
import { loadServerCheckIns } from "../../../apps/mobile/src/checkins/supabase";
import { createSupabaseConsentStore } from "../../../apps/mobile/src/consent/supabase";
import type { ReportRepo } from "./service";

/** The signed-in user's episodes and check-ins (RLS limits the rows). */
export async function loadDiary(
  user: SupabaseClient,
): ReturnType<ReportRepo["loadDiary"]> {
  const [episodes, checkIns] = await Promise.all([
    createSupabaseBackend(user).listEpisodes(),
    loadServerCheckIns(user),
  ]);
  if (!episodes.ok || !checkIns.ok) return err("storage_unavailable");
  return ok({ episodes: episodes.value, checkIns: checkIns.value });
}

export function createSupabaseReportRepo(
  user: SupabaseClient,
  admin: SupabaseClient,
  userId: string,
): ReportRepo {
  return {
    async hasConsent() {
      const list = await createSupabaseConsentStore(user).list();
      if (!list.ok) return err("storage_unavailable");
      const active = new Set(
        list.value
          .filter((c) => c.withdrawn_at === null)
          .map((c) => c.consent_type),
      );
      return ok(active.has("health_data") && active.has("ai_processing"));
    },
    loadDiary: () => loadDiary(user),
    async reserve({ perDay, monthlyUsd, reservedUsd }) {
      const reservation = await admin.rpc("reserve_inference", {
        target_user: userId,
        per_day: perDay,
        monthly_usd: monthlyUsd,
        reserved_usd: reservedUsd,
      });
      const row = z
        .object({
          audit_id: z.string().nullable(),
          refusal: z.string().nullable(),
        })
        .safeParse(reservation.data as unknown);
      if (reservation.error || !row.success) return err("storage_unavailable");
      const { audit_id, refusal } = row.data;
      if (refusal === "rate_limited" || refusal === "budget_exhausted")
        return err(refusal);
      return audit_id ? ok(audit_id) : err("storage_unavailable");
    },
    async finish(auditId, audit, report) {
      let reportId: string | null = null;
      if (report) {
        const inserted = await admin
          .from("reports")
          .insert({ user_id: userId, report })
          .select("id")
          .single<{ id: string }>();
        if (inserted.error) return err("storage_unavailable");
        reportId = inserted.data.id;
      }
      const { error } = await admin
        .from("inference_audit")
        .update({ ...audit, report_id: reportId })
        .eq("id", auditId);
      return error ? err("storage_unavailable") : ok(reportId);
    },
  };
}
