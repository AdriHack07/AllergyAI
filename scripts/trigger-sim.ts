#!/usr/bin/env tsx
/**
 * `pnpm sim:triggers [diaries] [logger] [first seed] [--entries-only]`: how often the analysis is right
 * on simulated diaries. Read scripts/trigger-sim/README.md before quoting a number.
 */
import {
  average,
  current,
  entriesOnly,
  scoreAll,
} from "./trigger-sim/measure.js";
import { LOGGERS, type Logger } from "./trigger-sim/scenarios.js";

const flags = process.argv.slice(2);
const [diaries = "200", only, seed = "0"] = flags.filter(
  (f) => !f.startsWith("--"),
);
const run = flags.includes("--entries-only") ? entriesOnly : current;
const pct = (x: number | null) =>
  (x === null ? "-" : `${String(Math.round(x * 100))}%`).padStart(6);
const line = (name: string, cells: string[]) => {
  console.log(name.padEnd(34) + cells.join(" "));
};
for (const logger of Object.keys(LOGGERS) as Logger[]) {
  if (only !== undefined && only !== logger) continue;
  for (const weeks of [4, 8, 12]) {
    const scores = scoreAll(logger, weeks, Number(diaries), run, Number(seed));
    console.log(`\n${logger}, ${String(weeks)} weeks`);
    line("", [" found", " wrong", "wr.mod", "top ok", "  epis", "  fine"]);
    for (const s of scores)
      line(s.scenario, [
        pct(s.found),
        pct(s.wrong),
        pct(s.wrongModerate),
        pct(s.topRight),
        s.episodes.toFixed(1).padStart(6),
        s.fineDays.toFixed(1).padStart(6),
      ]);
    const a = average(scores);
    line("AVERAGE", [
      pct(a.found),
      pct(a.wrong),
      pct(a.wrongModerate),
      pct(a.topRight),
    ]);
  }
}
