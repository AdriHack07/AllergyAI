import { detectRedFlags, SYMPTOMS, topSymptoms, type Episode } from "core";
import type { IconName } from "../../components/Icon";
import { COMMON_SYMPTOMS } from "./form";

const ICONS: Partial<Record<string, IconName>> = {
  sneezing: "wind",
  runny_nose: "drop",
  blocked_nose: "blocked",
  itchy_nose: "wind",
  itchy_eyes: "eye",
  watery_eyes: "watery",
  red_eyes: "eye",
  cough: "cough",
  hives: "sun",
  itchy_skin: "sun",
  rash: "sun",
};
export const symptomIcon = (code: string): IconName => ICONS[code] ?? "plus";

const isRedFlag = (code: string) =>
  detectRedFlags({
    symptoms: [code],
    severity: 1,
    onset_to_peak_minutes: null,
    notes: "",
  }).red_flag;

/**
 * The symptoms offered first: what this person logs most, then the common ones.
 * Red-flag symptoms stay under "Other", so a wrong tap doesn't raise an alarm.
 */
export function quickSymptoms(
  episodes: readonly Pick<Episode, "symptoms">[],
  keep: readonly string[] = [],
  count = 5,
): string[] {
  const usual = topSymptoms(episodes, SYMPTOMS.length);
  return [
    ...new Set([
      ...keep.filter((code) => !isRedFlag(code)),
      ...usual.filter((code) => !isRedFlag(code)),
      ...COMMON_SYMPTOMS,
    ]),
  ].slice(0, count);
}
