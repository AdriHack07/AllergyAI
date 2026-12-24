/**
 * AAI-010 end-to-end fixture spike (offline, no API key):
 * golden case G03 → context (fixture snapshot, else mock provider) → minimal feature extraction
 * → mock LLM (recorded response keyed by feature_hash) → report validated with zod and with ajv
 * against schemas/hypothesis-report.schema.json, then printed as JSON.
 *
 * The feature extraction here is a throwaway spike; the real one is AAI-025 in packages/core.
 * Run: pnpm spike:e2e   (SPIKE_PRINT_HASH=1 prints only the feature hash, for re-recording)
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import {
  Coords,
  EvidenceRecord,
  POLLEN_TYPES,
  type HypothesisReport,
} from "core";
import { createMockLlmClient } from "llm";
import { createMockProvider } from "providers";

const root = new URL("../", import.meta.url);
const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(path, root), "utf8"));

interface GoldenEpisode {
  id: string;
  started_at: string;
  location: { lat: number; lon: number } | null;
  context?: {
    status: string;
    pollen_grains_m3?: Partial<Record<string, number | null>>;
  };
}
interface GoldenCase {
  id: string;
  locale: "en" | "de";
  as_of: string;
  episodes: GoldenEpisode[];
  expect: {
    sample_size: number;
    overall_status: string;
    top_trigger_in: string[];
  };
}
interface Golden {
  default_observation_window_days: number;
  cases: GoldenCase[];
}

/** Spike-only "high" pollen thresholds in grains/m³ (rough; replaced by AAI-025). */
const HIGH_POLLEN: Record<(typeof POLLEN_TYPES)[number], number> = {
  alder: 100,
  birch: 100,
  grass: 50,
  mugwort: 50,
  olive: 100,
  ragweed: 20,
};

function fail(message: string): never {
  process.stderr.write(`spike:e2e FAILED: ${message}\n`);
  process.exit(1);
}

async function pollenFor(
  ep: GoldenEpisode,
): Promise<Partial<Record<string, number | null>>> {
  if (ep.context?.status === "ok" && ep.context.pollen_grains_m3)
    return ep.context.pollen_grains_m3;
  const location = Coords.safeParse(ep.location);
  if (!location.success) return {};
  const provider = createMockProvider();
  const snapshot = await provider.getContext({
    ...location.data,
    at: ep.started_at,
    variables: ["pollen"],
  });
  return snapshot.ok && snapshot.value.status === "ok"
    ? (snapshot.value.pollen_grains_m3 ?? {})
    : {};
}

async function main(): Promise<void> {
  const golden = readJson("fixtures/golden/episodes.json") as Golden;
  const g03 =
    golden.cases.find((c) => c.id === "G03") ?? fail("golden case G03 missing");

  const end = new Date(g03.as_of);
  const start = new Date(
    end.getTime() - golden.default_observation_window_days * 86_400_000,
  );
  const episodes = g03.episodes.filter((e) => {
    const t = new Date(e.started_at);
    return t >= start && t <= end;
  });

  const pollen = await Promise.all(episodes.map(pollenFor));
  const candidates = POLLEN_TYPES.map((type) => {
    const ids = episodes
      .filter((_, i) => (pollen[i]?.[type] ?? 0) >= HIGH_POLLEN[type])
      .map((e) => e.id);
    return {
      trigger_id: `pollen.${type}`,
      category: "pollen" as const,
      episode_ids: ids,
      co_occurrence_count: ids.length,
      exposure_without_symptom_count: null, // needs symptom-free days, not logged in G03
      confounders: ["season", "time_outdoors_not_logged"],
    };
  }).filter((c) => c.co_occurrence_count > 0);

  const features = {
    feature_version: "spike-0",
    locale: g03.locale,
    observation_window: { start: start.toISOString(), end: end.toISOString() },
    sample_size: episodes.length,
    candidates,
    missing_data: ["symptom_free_days"],
  };
  const feature_hash = createHash("sha256")
    .update(JSON.stringify(features))
    .digest("hex");
  if (process.env.SPIKE_PRINT_HASH === "1") {
    process.stdout.write(`${feature_hash}\n`);
    return;
  }
  const evidence = EvidenceRecord.parse({ ...features, feature_hash });

  const result = await createMockLlmClient().generateReport(evidence);
  if (!result.ok) fail(`mock LLM returned ${JSON.stringify(result.error)}`);
  const report: HypothesisReport = result.value.report;

  const ajv = new Ajv2020({ allErrors: true, strict: false });
  ajv.addFormat("date-time", (s: string) => !Number.isNaN(Date.parse(s)));
  const validate = ajv.compile(
    readJson("schemas/hypothesis-report.schema.json") as object,
  );
  if (!validate(report)) fail(`schema: ${ajv.errorsText(validate.errors)}`);

  if (report.sample_size !== g03.expect.sample_size)
    fail("sample_size differs from golden");
  if (report.overall_status !== g03.expect.overall_status)
    fail("overall_status differs");
  const top = report.hypotheses[0]?.trigger_id ?? "";
  if (!g03.expect.top_trigger_in.includes(top))
    fail(`top trigger ${top} not expected`);

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

await main();
