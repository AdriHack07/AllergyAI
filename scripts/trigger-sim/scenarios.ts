import type { Person } from "./world.js";

/**
 * How people log. "typical" forgets a third of bad days and most fine ones. The shares are
 * guesses: replace them once real, consented usage counts exist (DECISIONS D32).
 */
export const LOGGERS = {
  keen: { logsBad: 0.95, logsFine: 0.7, notesBad: 0.6, notesFine: 0.4 },
  typical: { logsBad: 0.7, logsFine: 0.35, notesBad: 0.3, notesFine: 0.4 },
  badDaysOnly: { logsBad: 0.7, logsFine: 0.08, notesBad: 0.3, notesFine: 0.4 },
} as const;
export type Logger = keyof typeof LOGGERS;

export interface Scenario {
  name: string;
  /** Day of the year the diary starts. */
  startDay: number;
  person: Omit<Person, "logsBad" | "logsFine" | "notesBad" | "notesFine">;
}

const MAR1 = 60;
const APR20 = 110;
const JUL10 = 191;
const OCT1 = 274;

export const SCENARIOS: readonly Scenario[] = [
  {
    name: "birch, spring",
    startDay: MAR1,
    person: { triggers: ["pollen.birch"], background: 0.06 },
  },
  {
    name: "grass, early summer",
    startDay: APR20,
    person: { triggers: ["pollen.grass"], background: 0.06 },
  },
  {
    name: "ragweed with mugwort in the air",
    startDay: JUL10,
    person: { triggers: ["pollen.ragweed"], background: 0.06 },
  },
  {
    name: "mugwort with ragweed in the air",
    startDay: JUL10,
    person: { triggers: ["pollen.mugwort"], background: 0.06 },
  },
  {
    name: "birch and grass",
    startDay: MAR1 + 25,
    person: { triggers: ["pollen.birch", "pollen.grass"], background: 0.06 },
  },
  {
    name: "animals, autumn",
    startDay: OCT1,
    person: { triggers: ["animal.animals"], background: 0.06 },
  },
  {
    name: "animals, in birch season",
    startDay: MAR1,
    person: { triggers: ["animal.animals"], background: 0.06 },
  },
  {
    name: "cleaning products, autumn",
    startDay: OCT1,
    person: { triggers: ["household.cleaning_products"], background: 0.06 },
  },
  {
    name: "cold air, autumn",
    startDay: OCT1,
    person: { triggers: ["weather.cold"], background: 0.06 },
  },
  {
    name: "fine dust, autumn",
    startDay: OCT1,
    person: { triggers: ["air_quality.fine_dust"], background: 0.06 },
  },
  {
    name: "ozone, summer",
    startDay: 150,
    person: { triggers: ["air_quality.ozone"], background: 0.06 },
  },
  // Nothing the app can see is behind these. Every named trigger is a false one.
  {
    name: "nothing, spring",
    startDay: MAR1,
    person: { triggers: [], background: 0.3 },
  },
  {
    name: "nothing, summer",
    startDay: JUL10,
    person: { triggers: [], background: 0.3 },
  },
  {
    name: "nothing, autumn, has a pet",
    startDay: OCT1,
    person: { triggers: [], petOwner: true, background: 0.4 },
  },
  // Three bad weeks for another reason, while birch happens to bloom or not.
  {
    name: "nothing, bad weeks in spring",
    startDay: MAR1,
    person: { triggers: [], background: 0.1, badSpell: [20, 41] },
  },
  {
    name: "nothing, bad weeks in summer",
    startDay: JUL10,
    person: { triggers: [], background: 0.1, badSpell: [10, 31] },
  },
];
