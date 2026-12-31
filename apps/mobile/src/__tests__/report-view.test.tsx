import { fireEvent, render, screen } from "@testing-library/react-native";
import {
  HypothesisReport,
  safeFallbackReport,
  type EvidenceRecord,
} from "core";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import { ReportView } from "../features/report/ReportView";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

const window = {
  start: "2026-09-01T12:00:00Z",
  end: "2026-11-30T12:00:00Z",
};
const noFlag = { present: false, matched_rules: [] };

const base = (over: Partial<HypothesisReport>): HypothesisReport =>
  HypothesisReport.parse({
    schema_version: "1",
    locale: "en",
    observation_window: window,
    sample_size: 2,
    red_flag: noFlag,
    overall_status: "insufficient_evidence",
    hypotheses: [],
    missing_information: [
      { key: "more_episodes", explanation: "Two episodes are too few." },
    ],
    next_logging_step: "Log the next episode with the place and time.",
    limitations: ["Patterns in a few entries can be coincidence."],
    ...over,
  });

const possible = base({
  sample_size: 7,
  overall_status: "possible_patterns",
  hypotheses: [
    {
      rank: 1,
      trigger_id: "pollen.birch",
      trigger_label: "Birch pollen",
      category: "pollen",
      confidence_band: "moderate",
      association_summary:
        "Birch pollen was high on most days with symptoms; this may be associated with them.",
      evidence: [
        { episode_ids: ["e1", "e2"], statement: "High birch pollen." },
      ],
      counterevidence: [
        { episode_ids: ["e3"], statement: "One episode on a low-pollen day." },
      ],
      confounders: ["Grass pollen was also high on two of these days."],
      supporting_episode_count: 5,
    },
    {
      rank: 2,
      trigger_id: "animal.cat",
      trigger_label: "Cat",
      category: "animal",
      confidence_band: "low",
      association_summary: "A cat was nearby in three episodes.",
      evidence: [],
      counterevidence: [],
      confounders: [],
      supporting_episode_count: 3,
    },
  ],
});

const evidence: EvidenceRecord = {
  feature_version: "features-1",
  feature_hash: "x",
  locale: "en",
  observation_window: window,
  sample_size: 4,
  candidates: [],
  missing_data: ["symptom_free_days"],
};

const fixturesFor = (locale: "en" | "de") => ({
  insufficient: base({}),
  possible,
  redFlag: base({
    red_flag: { present: true, matched_rules: ["throat_swelling"] },
  }),
  fallback: safeFallbackReport({ ...evidence, locale }, noFlag),
});
const fixtures = fixturesFor("en");

type Node = { children?: (Node | string)[] | null } | Node[] | string | null;
/** All rendered strings in document order (smaller and easier to review than the full tree). */
function visibleText(node: Node): string[] {
  if (node === null) return [];
  if (typeof node === "string") return [node];
  if (Array.isArray(node)) return node.flatMap(visibleText);
  return (node.children ?? []).flatMap(visibleText);
}

const labels: Record<string, string> = { e1: "3 Nov", e2: "9 Nov" };

async function show(
  report: HypothesisReport,
  locale: "en" | "de" = "en",
  onOpen: (id: string) => void = () => undefined,
) {
  return render(
    <AppProviders locale={locale} backend={createMockBackend(memoryStore())}>
      <ReportView
        report={report}
        episodeLabel={(id) => labels[id] ?? null}
        onOpenEpisode={onOpen}
        onOpenAbout={() => undefined}
      />
    </AppProviders>,
  );
}

describe.each(["en", "de"] as const)("ReportView (%s)", (locale) => {
  it.each(Object.keys(fixtures) as (keyof typeof fixtures)[])(
    "renders the %s report",
    async (name) => {
      const { toJSON } = await show(fixturesFor(locale)[name], locale);
      const json = JSON.stringify(toJSON());
      // No raw i18n keys leak into the UI.
      expect(json).not.toMatch(/"report\.[a-zA-Z.]+"/);
      expect(screen.getByTestId("report-status")).toBeTruthy();
      expect(screen.getByTestId("report-limitations")).toBeTruthy();
      expect(screen.getByTestId("report-footer")).toBeTruthy();
      // Reviewed snapshot of the visible text, in reading order.
      expect(visibleText(toJSON())).toMatchSnapshot();
    },
  );
});

describe("ReportView behaviour", () => {
  it("shows the emergency banner first when a red flag is present", async () => {
    const { toJSON } = await show(fixtures.redFlag);
    const json = JSON.stringify(toJSON());
    expect(screen.getByTestId("emergency-banner")).toBeTruthy();
    expect(json.indexOf("emergency-banner")).toBeLessThan(
      json.indexOf("report-status"),
    );
  });

  it("shows no banner without a red flag", async () => {
    await show(fixtures.possible);
    expect(screen.queryByTestId("emergency-banner")).toBeNull();
  });

  it("shows each band as text and icon, never colour alone", async () => {
    await show(fixtures.possible);
    expect(screen.getByTestId("band-pollen.birch")).toHaveTextContent(
      "●● Confidence: moderate",
    );
    expect(screen.getByTestId("band-animal.cat")).toHaveTextContent(
      "●○ Confidence: low",
    );
  });

  it("shows sample size and window, and the not-a-diagnosis footer", async () => {
    await show(fixtures.possible);
    expect(screen.getByText(/Based on 7 episodes logged between/)).toBeTruthy();
    expect(screen.getByTestId("report-footer")).toHaveTextContent(
      /This is not a diagnosis/,
    );
  });

  it("links evidence to its episodes and skips deleted ones", async () => {
    const onOpen = jest.fn();
    await show(fixtures.possible, "en", onOpen);
    await fireEvent.press(screen.getByLabelText("Open episode from 9 Nov"));
    expect(onOpen).toHaveBeenCalledWith("e2");
    // e3 has no label (deleted), so it gets no link.
    expect(screen.queryByTestId("report-episode-e3")).toBeNull();
  });

  it("shows at most 5 episode links per observation, then a count", async () => {
    const ids = ["a", "b", "c", "d", "e", "f", "g"];
    for (const id of ids) labels[id] = `day ${id}`;
    const many = base({
      sample_size: 7,
      hypotheses: [
        {
          ...possible.hypotheses[0]!,
          evidence: [{ episode_ids: ids, statement: "Seen often." }],
        },
      ],
    });
    await show(many);
    expect(screen.getByTestId("report-episode-e")).toBeTruthy();
    expect(screen.queryByTestId("report-episode-f")).toBeNull();
    expect(screen.getByText("and 2 more")).toBeTruthy();
  });

  it("says when there is not enough evidence", async () => {
    await show(fixtures.insufficient, "de");
    expect(screen.getByText("Noch nicht genug Hinweise")).toBeTruthy();
  });
});
