import { err } from "core";
import type { Backend } from "./types";

/**
 * Supabase backend: typed stub until AAI-004/AAI-016 add the project and tables.
 * Every call returns `not_configured`, which screens show as an honest error.
 */
export function createSupabaseBackend(): Backend {
  const notConfigured = () => Promise.resolve(err("not_configured" as const));
  return {
    mode: "supabase",
    listEpisodes: notConfigured,
    getEpisode: notConfigured,
    createEpisode: notConfigured,
    updateEpisode: notConfigured,
    deleteEpisode: notConfigured,
  };
}
