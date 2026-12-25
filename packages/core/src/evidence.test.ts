import { describe, expect, it } from "vitest";
import {
  addedZ,
  fisherChance,
  upperTail,
  weighEvidence,
  type DayObservation,
} from "./evidence.js";

const day = (
  sick: boolean,
  values: Record<string, number | null>,
  load = sick ? 1 : 0,
): DayObservation => {
  const value = (id: string) => values[id] ?? null;
  return { sick, load, value, recent: value };
};
const times = <T>(n: number, make: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => make(i));
const yesNo = (triggerId: string) => ({ triggerId, graded: false, weight: 1 });

describe("statistics", () => {
  it("matches hand-computed chances", () => {
    // 3 of 3 against 0 of 3: one table in 20, halved by the mid-p correction.
    expect(fisherChance(3, 3, 0, 3)).toBeCloseTo(1 / 40, 6);
    // 2 of 3 against 1 of 3: 9/20 halved, plus 1/20.
    expect(fisherChance(2, 3, 1, 3)).toBeCloseTo(0.275, 6);
    expect(upperTail(0)).toBeCloseTo(0.5, 6);
    expect(upperTail(1.6449)).toBeCloseTo(0.05, 4);
    expect(upperTail(-1.6449)).toBeCloseTo(0.95, 4);
  });
});

describe("weighEvidence", () => {
  const split = [
    ...times(8, () => day(true, { cat: 1, rain: 1 })),
    ...times(8, () => day(false, { cat: 0, rain: 1 })),
  ];

  it("asks for more when more factors were looked at", () => {
    const small = [
      ...times(4, () => day(true, { cat: 1 })),
      ...times(4, () => day(false, { cat: 0 })),
    ];
    const alone = weighEvidence(small, [yesNo("cat")]).get("cat")?.chance ?? 1;
    const others = times(9, (i) => `x${String(i)}`);
    const crowd = small.map((d, i) =>
      day(d.sick, {
        cat: d.value("cat"),
        ...Object.fromEntries(others.map((id) => [id, i % 2])),
      }),
    );
    const among =
      weighEvidence(crowd, ["cat", ...others].map(yesNo)).get("cat")?.chance ??
      0;
    expect(alone).toBeLessThan(0.05);
    expect(among).toBeCloseTo(alone * 10, 6);
  });

  it("has nothing to say about what never changes or is hardly known", () => {
    const v = weighEvidence(
      [...split, day(true, { dust: 1 }), day(false, { dust: 0 })],
      [yesNo("cat"), yesNo("rain"), yesNo("dust")],
    );
    expect(v.get("cat")?.chance).toBeLessThan(0.01);
    expect(v.get("rain")?.chance).toBe(1);
    expect(v.get("dust")?.chance).toBe(1);
  });

  it("hands a passenger over to the factor that fits better", () => {
    // Outdoors goes with the cat on most days, but only the cat decides.
    const days = [
      ...times(12, (i) => day(true, { cat: 1, outdoors: i < 9 ? 1 : 0 })),
      ...times(12, (i) => day(false, { cat: 0, outdoors: i < 3 ? 1 : 0 })),
    ];
    const v = weighEvidence(days, [yesNo("cat"), yesNo("outdoors")]);
    expect(v.get("cat")).toMatchObject({ explainedBy: null });
    expect(v.get("outdoors")?.explainedBy).toBe("cat");
    expect(addedZ(days, "outdoors", "cat")).toBeLessThan(1.3);
  });

  it("says when two factors can't be told apart", () => {
    const days = [
      ...times(10, () => day(true, { cat: 1, dust: 1 })),
      ...times(10, () => day(false, { cat: 0, dust: 0 })),
    ];
    const v = weighEvidence(days, [yesNo("cat"), yesNo("dust")]);
    for (const id of ["cat", "dust"])
      expect(v.get(id)).toMatchObject({ explainedBy: null, shared: true });
  });

  it("counts lasting stretches as less than separate days", () => {
    const graded = [{ triggerId: "birch", graded: true, weight: 1 }];
    const block = times(24, (i) => day(i >= 12, { birch: i >= 12 ? 2 : 1 }));
    // The same days in a mixed order.
    const mixed = times(24, (i) => block[(i * 7) % 24]).filter(
      (d) => d !== undefined,
    );
    const chance = (days: DayObservation[]) =>
      weighEvidence(days, graded).get("birch")?.chance ?? 1;
    const noisy = (days: DayObservation[]) =>
      days.map((d, i) =>
        day(i % 5 === 0 ? !d.sick : d.sick, { birch: d.value("birch") }),
      );
    expect(chance(noisy(block))).toBeGreaterThan(chance(noisy(mixed)));
  });
});

describe("graded factors", () => {
  const grass = (triggerId = "grass") => ({
    triggerId,
    graded: true,
    weight: 1,
  });
  const level = [0, 3, 1, 0, 2, 3, 0, 1, 3, 2, 0, 1, 2, 0, 3, 1];

  it("fits better when worse days had more of it (AAI-170)", () => {
    const chance = (load: (v: number) => number) =>
      weighEvidence(
        level.map((v) => day(v >= 2, { grass: v }, load(v))),
        [grass()],
      ).get("grass")?.chance ?? 1;
    // The same sick days; only how bad they were differs.
    expect(chance((v) => (v === 3 ? 1.3 : v === 2 ? 0.7 : 0))).toBeLessThan(
      chance((v) => (v === 3 ? 0.7 : v === 2 ? 1.3 : 0)),
    );
  });

  it("reads three days together when that fits better", () => {
    const late = level.map((v, i): DayObservation => {
      const recent = (v + (level[i - 1] ?? 0) + (level[i - 2] ?? 0)) / 3;
      return {
        sick: recent > 1.2,
        load: recent > 1.2 ? 1 : 0,
        value: () => v,
        recent: () => recent,
      };
    });
    const chance = (days: DayObservation[]) =>
      weighEvidence(days, [grass()]).get("grass")?.chance ?? 1;
    expect(chance(late)).toBeLessThan(
      chance(late.map((d) => ({ ...d, recent: d.value }))),
    );
  });
});
