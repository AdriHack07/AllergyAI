/**
 * Deterministic red-flag detector (AAI-018, DECISIONS D13 contract).
 * Rules, keywords and the emergency message come only from config/red-flags.json.
 * The LLM never decides red flags.
 */
import config from "../../../config/red-flags.json" with { type: "json" };

export interface RedFlagInput {
  symptoms: readonly string[];
  severity: number;
  onset_to_peak_minutes: number | null;
  notes?: string | null;
}

export interface RedFlagResult {
  red_flag: boolean;
  rule_ids: string[];
}

interface RuleConfig {
  id: string;
  symptom_codes: string[];
  severity_rule?: string;
  keywords: Record<string, string[]>;
}

type SeverityCheck = (input: RedFlagInput) => boolean;

/** Lowercase, unify apostrophes, map umlauts to ae/oe/ue/ss, collapse whitespace. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/\s+/g, " ")
    .trim();
}

const escapeRegExp = (s: string): string =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Keyword as a whole-word pattern ("ohnmacht" does not match inside other words). */
function keywordPattern(keyword: string): RegExp {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(normalizeText(keyword))}(?![\\p{L}\\p{N}])`,
    "u",
  );
}

const SEVERITY_RULE =
  /^severity == (\d) && onset_to_peak_minutes != null && onset_to_peak_minutes <= (\d+)$/;

/** Supports the one severity-rule shape the config uses; anything else is a programmer error. */
function parseSeverityRule(rule: string): SeverityCheck {
  const m = SEVERITY_RULE.exec(rule.trim());
  if (!m?.[1] || !m[2])
    throw new Error(`Unsupported severity_rule in red-flags.json: ${rule}`);
  const severity = Number(m[1]);
  const maxMinutes = Number(m[2]);
  return (input) =>
    input.severity === severity &&
    input.onset_to_peak_minutes !== null &&
    input.onset_to_peak_minutes <= maxMinutes;
}

const RULES = (config.rules as RuleConfig[]).map((rule) => ({
  id: rule.id,
  codes: new Set(rule.symptom_codes),
  severity: rule.severity_rule ? parseSeverityRule(rule.severity_rule) : null,
  // Keywords match in every language whatever the UI locale (safer).
  patterns: Object.values(rule.keywords).flat().map(keywordPattern),
}));

export function detectRedFlags(input: RedFlagInput): RedFlagResult {
  const notes = normalizeText(input.notes ?? "");
  const rule_ids = RULES.filter(
    (rule) =>
      input.symptoms.some((code) => rule.codes.has(code)) ||
      (rule.severity?.(input) ?? false) ||
      (notes !== "" && rule.patterns.some((p) => p.test(notes))),
  ).map((rule) => rule.id);
  return { red_flag: rule_ids.length > 0, rule_ids };
}

export type RedFlagLocale = "en" | "de";

/** Emergency number for a country (ISO 3166-1 alpha-2), default 112. */
export function emergencyNumber(country?: string | null): string {
  const numbers = config.emergency_number as Record<string, string>;
  return (
    (country && numbers[country.toUpperCase()]) ?? numbers.default ?? "112"
  );
}

/** First dialable number, for tel: links ("112 / 144" → "112"). */
export function emergencyDialNumber(country?: string | null): string {
  return emergencyNumber(country).split("/")[0]?.trim() ?? "112";
}

/** The emergency message exactly as in config/red-flags.json, with the number filled in. */
export function emergencyMessage(
  locale: RedFlagLocale,
  country?: string | null,
): string {
  return config.message[locale].replace(
    "{emergency_number}",
    emergencyNumber(country),
  );
}
