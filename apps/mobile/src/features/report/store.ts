import { HypothesisReport } from "core";
import { z } from "zod";
import type { StoredEpisode } from "../../backend";
import { browserStore, type KeyValueStore } from "../../backend/mock";

export const DEMO_REPORT_KEY = "allergyai.demo.v1.report";

/** The latest demo report and the episode state it was built from. */
export const SavedReport = z.object({
  report: HypothesisReport,
  basis: z.string(),
  created_at: z.iso.datetime({ offset: true }),
  /** Bought as a single report, so it stays open without a subscription (D40). */
  bought: z.boolean().optional(),
});
export type SavedReport = z.infer<typeof SavedReport>;

/**
 * Changes whenever an episode is added, edited or deleted, or a check-in is saved, so "Generate again"
 * is offered only when there is something new to include.
 */
export function episodeBasis(
  episodes: readonly StoredEpisode[],
  checkInCount = 0,
): string {
  const latest = episodes.reduce(
    (max, e) => (e.updated_at > max ? e.updated_at : max),
    "",
  );
  return `${String(episodes.length)}|${latest}|${String(checkInCount)}`;
}

/** Reads the saved report; anything unreadable counts as no report (validated with zod). */
export function loadReport(store: KeyValueStore): SavedReport | null {
  try {
    const raw = store.getItem(DEMO_REPORT_KEY);
    if (raw === null) return null;
    const parsed = SavedReport.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveReport(store: KeyValueStore, saved: SavedReport): boolean {
  try {
    store.setItem(DEMO_REPORT_KEY, JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

/** True when a single report was bought and is saved on this device. */
export const hasBoughtReport = (): boolean =>
  loadReport(reportStore())?.bought === true;

let current: KeyValueStore | null = null;

/** The store the Report screen uses: browser storage on the demo build. */
export function reportStore(): KeyValueStore {
  current ??= browserStore();
  return current;
}

/** Tests only: give each test its own store. */
export function setReportStore(store: KeyValueStore | null): void {
  current = store;
}
