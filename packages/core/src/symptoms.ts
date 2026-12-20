/**
 * Symptom code list with EN/DE labels (AAI-005, part 1).
 * Codes are stable identifiers stored with each SymptomEntry; labels are UI copy.
 * Every code referenced by config/red-flags.json must exist here (see symptoms.test.ts).
 */
export interface SymptomDefinition {
  readonly code: string;
  readonly bodyArea:
    "nose" | "eyes" | "skin" | "airways" | "mouth_throat" | "gut" | "general";
  readonly label: { readonly en: string; readonly de: string };
}

export const SYMPTOMS: readonly SymptomDefinition[] = [
  {
    code: "sneezing",
    bodyArea: "nose",
    label: { en: "Sneezing", de: "Niesen" },
  },
  {
    code: "runny_nose",
    bodyArea: "nose",
    label: { en: "Runny nose", de: "Laufende Nase" },
  },
  {
    code: "blocked_nose",
    bodyArea: "nose",
    label: { en: "Blocked nose", de: "Verstopfte Nase" },
  },
  {
    code: "itchy_nose",
    bodyArea: "nose",
    label: { en: "Itchy nose", de: "Juckende Nase" },
  },
  {
    code: "itchy_eyes",
    bodyArea: "eyes",
    label: { en: "Itchy eyes", de: "Juckende Augen" },
  },
  {
    code: "watery_eyes",
    bodyArea: "eyes",
    label: { en: "Watery eyes", de: "Tränende Augen" },
  },
  {
    code: "red_eyes",
    bodyArea: "eyes",
    label: { en: "Red eyes", de: "Gerötete Augen" },
  },
  {
    code: "hives",
    bodyArea: "skin",
    label: { en: "Hives", de: "Nesselausschlag" },
  },
  {
    code: "itchy_skin",
    bodyArea: "skin",
    label: { en: "Itchy skin", de: "Juckende Haut" },
  },
  { code: "rash", bodyArea: "skin", label: { en: "Rash", de: "Ausschlag" } },
  {
    code: "face_swelling",
    bodyArea: "skin",
    label: { en: "Swelling of the face", de: "Schwellung im Gesicht" },
  },
  {
    code: "lip_swelling",
    bodyArea: "mouth_throat",
    label: { en: "Swelling of the lips", de: "Schwellung der Lippen" },
  },
  {
    code: "tongue_swelling",
    bodyArea: "mouth_throat",
    label: { en: "Swelling of the tongue", de: "Schwellung der Zunge" },
  },
  {
    code: "throat_swelling",
    bodyArea: "mouth_throat",
    label: { en: "Swelling of the throat", de: "Schwellung im Rachen" },
  },
  {
    code: "itchy_mouth",
    bodyArea: "mouth_throat",
    label: { en: "Itchy mouth or throat", de: "Juckreiz in Mund oder Rachen" },
  },
  { code: "cough", bodyArea: "airways", label: { en: "Cough", de: "Husten" } },
  {
    code: "wheezing",
    bodyArea: "airways",
    label: { en: "Wheezing", de: "Pfeifende Atmung" },
  },
  {
    code: "shortness_of_breath",
    bodyArea: "airways",
    label: { en: "Shortness of breath", de: "Kurzatmigkeit" },
  },
  {
    code: "breathing_difficulty",
    bodyArea: "airways",
    label: { en: "Difficulty breathing", de: "Atemnot" },
  },
  {
    code: "chest_tightness",
    bodyArea: "airways",
    label: { en: "Chest tightness", de: "Engegefühl in der Brust" },
  },
  { code: "nausea", bodyArea: "gut", label: { en: "Nausea", de: "Übelkeit" } },
  {
    code: "stomach_pain",
    bodyArea: "gut",
    label: { en: "Stomach pain", de: "Bauchschmerzen" },
  },
  {
    code: "diarrhoea",
    bodyArea: "gut",
    label: { en: "Diarrhoea", de: "Durchfall" },
  },
  {
    code: "headache",
    bodyArea: "general",
    label: { en: "Headache", de: "Kopfschmerzen" },
  },
  {
    code: "fatigue",
    bodyArea: "general",
    label: { en: "Tiredness", de: "Müdigkeit" },
  },
  {
    code: "dizziness_severe",
    bodyArea: "general",
    label: { en: "Severe dizziness", de: "Starker Schwindel" },
  },
  {
    code: "fainting",
    bodyArea: "general",
    label: {
      en: "Fainting or feeling faint",
      de: "Ohnmacht oder Ohnmachtsgefühl",
    },
  },
  {
    code: "collapse",
    bodyArea: "general",
    label: { en: "Collapse", de: "Zusammenbruch" },
  },
];

const CODES: ReadonlySet<string> = new Set(SYMPTOMS.map((s) => s.code));

export function isSymptomCode(code: string): boolean {
  return CODES.has(code);
}

/**
 * Accepted synonyms for older or external data (e.g. the golden set uses
 * `stuffy_nose`). Parsing maps them to the canonical code; the UI never shows them.
 */
export const SYMPTOM_ALIASES: Readonly<Record<string, string>> = {
  stuffy_nose: "blocked_nose",
};

export function canonicalSymptomCode(code: string): string {
  return SYMPTOM_ALIASES[code] ?? code;
}
