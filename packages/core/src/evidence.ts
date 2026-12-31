/**
 * AAI-150 how well a factor fits the entries, beyond counting. Used to hold bands back,
 * never shown as a number. Tuned and guarded with simulated diaries (scripts/trigger-sim).
 *
 * One observation is one day, because two entries on a day say little more than one.
 */
export interface DayObservation {
  /** A day with symptoms; otherwise a day to compare with. */
  sick: boolean;
  /** How bad it was: 0 on a day to compare with, about 1 on a usual sick day. */
  load: number;
  /**
   * The factor on that day: 0 or 1 for "there or not", a level for pollen, null when the
   * day can't tell.
   */
  value: (triggerId: string) => number | null;
  /** A graded factor averaged with the two days before, because some people react late. */
  recent: (triggerId: string) => number | null;
}

type Value = DayObservation["value"];
/** One day as the arithmetic below reads it. */
type Reading = Pick<DayObservation, "sick" | "load" | "value">;

export interface Candidate {
  triggerId: string;
  /** Values are levels, so more is more; otherwise only 0 and 1. */
  graded: boolean;
  /**
   * Share of the chance budget. Lower for factors that rarely matter by themselves, higher
   * for what the person already knows they react to.
   */
  weight: number;
}

export interface FitVerdict {
  /** Chance of a fit this good by coincidence, given how many factors were looked at. */
  chance: number;
  /** A factor that fits the same days better and leaves nothing for this one to add. */
  explainedBy: string | null;
  /** Another factor fits so similarly that the entries can't tell the two apart. */
  shared: boolean;
}

/** A factor has to fit at least this well (chance of coincidence) for each band. */
export const LOW_CHANCE = 0.1;
export const MODERATE_CHANCE = 0.01;
/** Too few days on either side can't be compared. */
const MIN_DAYS = 3;
/** One-sided z of about 10 % and 5 %. */
const SOME = 1.3;
const CLEAR = 1.64;

const logFactorials = [0];
function logFactorial(n: number): number {
  for (let i = logFactorials.length; i <= n; i++)
    logFactorials.push((logFactorials[i - 1] ?? 0) + Math.log(i));
  return logFactorials[n] ?? 0;
}
const logChoose = (n: number, k: number) =>
  logFactorial(n) - logFactorial(k) - logFactorial(n - k);

/**
 * Fisher's exact test, one-sided with the mid-p correction: the chance of at least
 * `sickWith` of the days with the factor being sick days if the two had no connection.
 */
export function fisherChance(
  sickWith: number,
  sick: number,
  otherWith: number,
  other: number,
): number {
  const withIt = sickWith + otherWith;
  let p = 0;
  for (let x = sickWith; x <= Math.min(withIt, sick); x++) {
    const term = Math.exp(
      logChoose(sick, x) +
        logChoose(other, withIt - x) -
        logChoose(sick + other, withIt),
    );
    p += x === sickWith ? term / 2 : term;
  }
  return Math.min(1, p);
}

/** Upper tail of the normal distribution (Abramowitz and Stegun 26.2.17). */
export function upperTail(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly =
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const tail = (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * poly;
  return z >= 0 ? tail : 1 - tail;
}

const mean = (xs: readonly number[]) =>
  xs.reduce((sum, x) => sum + x, 0) / xs.length;

function correlation(a: readonly number[], b: readonly number[]): number {
  const [ma, mb] = [mean(a), mean(b)];
  let [ab, aa, bb] = [0, 0, 0];
  a.forEach((x, i) => {
    const y = (b[i] ?? 0) - mb;
    ab += (x - ma) * y;
    aa += (x - ma) ** 2;
    bb += y ** 2;
  });
  return aa * bb === 0 ? 0 : ab / Math.sqrt(aa * bb);
}

/** How much one day resembles the one before: 0 not at all, towards 1 very much. */
function persistence(xs: readonly number[]): number {
  const m = mean(xs);
  let [lag, all] = [0, 0];
  xs.forEach((x, i) => {
    all += (x - m) ** 2;
    if (i > 0) lag += (x - m) * ((xs[i - 1] ?? m) - m);
  });
  return all === 0 ? 0 : Math.min(0.95, Math.max(0, lag / all));
}

/** z of a correlation over `n` independent days, with `used` other factors held fixed. */
function zOf(r: number, n: number, used: number): number {
  const df = n - 2 - used;
  if (df < 2) return 0;
  const t = r * Math.sqrt(df / Math.max(1e-9, 1 - r * r));
  return Math.sign(t) * Math.sqrt(df * Math.log(1 + (t * t) / df));
}

/** Columns of the days on which every named factor is known. */
function columns(days: readonly Reading[], ids: readonly string[]) {
  const rows = days.flatMap((d) => {
    const values = ids.map((id) => d.value(id)).filter((v) => v !== null);
    return values.length === ids.length ? [{ load: d.load, values }] : [];
  });
  return {
    load: rows.map((r) => r.load),
    of: ids.map((_, i) => rows.map((r) => r.values[i] ?? 0)),
  };
}

/** z of the link between a graded factor and how bad the days were. */
function gradedZ(days: readonly Reading[], id: string): number {
  const { load, of } = columns(days, [id]);
  const values = of[0] ?? [];
  // A season and a bad week both last, so neighbouring days are not separate evidence.
  const alike = persistence(load) * persistence(values);
  const separate = (values.length * (1 - alike)) / (1 + alike);
  return zOf(correlation(load, values), separate, 0);
}

/** z of what `id` still adds once `given` is held fixed (partial correlation). */
export function addedZ(
  days: readonly Reading[],
  id: string,
  given: string,
): number {
  const { load, of } = columns(days, [id, given]);
  const [a = [], b = []] = of;
  const [sa, sb, ab] = [
    correlation(load, a),
    correlation(load, b),
    correlation(a, b),
  ];
  const left = (1 - sb ** 2) * (1 - ab ** 2);
  return left < 1e-9
    ? 0
    : zOf((sa - sb * ab) / Math.sqrt(left), load.length, 1);
}

/**
 * Reads each graded factor the way that fits better: that day alone, or with the two days
 * before. The simulated diaries show no more false names from having this choice.
 */
function bestReadings(
  days: readonly DayObservation[],
  candidates: readonly Candidate[],
): Reading[] {
  const late = new Set(
    candidates
      .filter(
        ({ graded, triggerId }) =>
          graded &&
          gradedZ(
            days.map((d) => ({ ...d, value: d.recent })),
            triggerId,
          ) > gradedZ(days, triggerId),
      )
      .map((c) => c.triggerId),
  );
  return days.map((d) => {
    const value: Value = (id) => (late.has(id) ? d.recent(id) : d.value(id));
    return { sick: d.sick, load: d.load, value };
  });
}

/** Judges all factors together: what looks convincing depends on how many were tried. */
export function weighEvidence(
  observed: readonly DayObservation[],
  candidates: readonly Candidate[],
): Map<string, FitVerdict> {
  const days = bestReadings(observed, candidates);
  const testable = candidates.filter(({ triggerId }) => {
    const known = days.filter((d) => d.value(triggerId) !== null);
    const sick = known.filter((d) => d.sick).length;
    return (
      sick >= MIN_DAYS &&
      known.length - sick >= MIN_DAYS &&
      new Set(known.map((d) => d.value(triggerId))).size > 1
    );
  });
  const graded = testable.filter((c) => c.graded);
  const raw = testable.map((c) => {
    const id = c.triggerId;
    if (!c.graded) {
      const count = (sick: boolean, there: boolean) =>
        days.filter((d) => {
          const v = d.value(id);
          return d.sick === sick && v !== null && (!there || v > 0);
        }).length;
      return {
        ...c,
        p: fisherChance(
          count(true, true),
          count(true, false),
          count(false, true),
          count(false, false),
        ),
      };
    }
    // Two seasons in a row hide each other; holding one fixed can show the other.
    const alone = upperTail(gradedZ(days, id));
    const beside = graded
      .filter((g) => g.triggerId !== id)
      .map((g) => 2 * upperTail(addedZ(days, id, g.triggerId)));
    return { ...c, p: Math.min(alone, ...beside) };
  });

  // Holm's step-down correction, with weights.
  raw.sort((a, b) => a.p / a.weight - b.p / b.weight);
  let budget = raw.reduce((sum, c) => sum + c.weight, 0);
  let worst = 0;
  const judged = raw.map((c) => {
    worst = Math.max(worst, Math.min(1, (c.p * budget) / c.weight));
    budget -= c.weight;
    return { triggerId: c.triggerId, chance: worst };
  });

  const convincing = judged.filter((j) => j.chance <= LOW_CHANCE);
  return new Map(
    candidates.map(({ triggerId }): [string, FitVerdict] => {
      const chance = judged.find((j) => j.triggerId === triggerId)?.chance ?? 1;
      let explainedBy: string | null = null;
      let shared = false;
      if (chance <= LOW_CHANCE) {
        let best = 0;
        for (const rival of convincing) {
          if (rival.triggerId === triggerId) continue;
          const mine = addedZ(days, triggerId, rival.triggerId);
          const theirs = addedZ(days, rival.triggerId, triggerId);
          if (mine < SOME && theirs >= SOME && theirs > best) {
            best = theirs;
            explainedBy = rival.triggerId;
          }
          if (mine < CLEAR) shared = true;
        }
      }
      return [triggerId, { chance, explainedBy, shared }];
    }),
  );
}
