# Night Grinder changes for AllergyAI: implementation spec

For: JARVIS's runner (`~/.hermes/grinder/grind.py`, `config.json`, `skills/software-development/night-grinder/SKILL.md`).
Written by: Claude (planner), 2026-12-13, from the runner brief Adrien shared. Claude has not seen `grind.py`; function names below are the landmarks from the brief, and the pseudocode shows intent, not exact signatures. Adapt names to the code, keep the behaviour.

Three changes, in this order:

1. **Repo bridge**: a project can start from an existing GitHub repository, and every kept round goes back to it as a pull request, so GitHub CI still judges it.
2. **Scope-led first build**: Adrien's requested change, as he wrote it.
3. **Per-check regression guard**: a candidate never replaces the incumbent if it loses any check the incumbent passes.

Ground rules for the change itself: no live run, no Notion edits, no LaunchAgent/scheduler edits, no deployment or account changes while implementing. Keep the existing publication boundary (protected Vercel preview with privacy check) as it is. Ship each change with the acceptance tests at the end of this file, run against fakes (no network, no model calls).

---

## 1. Repo bridge

Today the runner creates an empty working directory and a runner-owned Git store, and does not adopt existing repositories. AllergyAI already lives at `github.com/AdriHack07/AllergyAI` with CI, branch protection and merged work, so the grinder must start from it and give work back to it.

### 1.1 Configuration

Per-project entry in `config.json` (key = the project slug the runner derives from Notion):

```json
"projects": {
  "allergyai": {
    "repo": {
      "url": "https://github.com/AdriHack07/AllergyAI.git",
      "base_branch": "main",
      "work_branch": "grind/allergyai",
      "token_env": "GH_TOKEN",
      "auto_merge": true,
      "required_checks": ["lint-typecheck", "unit", "copy-safety", "db", "e2e-a11y", "golden-mock", "landing", "secrets"]
    },
    "first_build_minutes": 150
  }
}
```

Projects without `repo` behave exactly as today.

### 1.2 Prepare (first run and every night)

- **First run**: clone `url` into the usual working directory `~/Projects/grinder/allergyai/`, with the runner-owned Git store as its Git dir if that is how the runner works today, and `origin` pointing at GitHub. Record `seed_commit = origin/main`. The seed is **not** an incumbent: `kept_commit` stays empty until the first candidate is kept (see 2).
- **Every night, before the first round** (`sync_upstream()`, called from `night()`):
  1. `git fetch origin`.
  2. Look up the work branch's pull request (`gh api repos/AdriHack07/AllergyAI/pulls?head=AdriHack07:grind/allergyai&state=all`).
  3. PR **merged** since last night: set `kept_commit = origin/main`. The last kept judgement stays the guard's reference (the merged code is the kept code plus whatever else landed on main).
  4. PR **open** and `origin/main` has commits not in `kept_commit` (e.g. Claude's BACKLOG/DECISIONS PRs): merge `origin/main` into the kept commit (no rebase, no force), run `verify()` on the result. Pass: it becomes `kept_commit`. Fail: keep it anyway as the starting point, and put the failure at the top of the first round's gaps.
  5. Merge conflict: abort the merge, ask Adrien one specific question through the existing question mechanism (which blocks the project), and move to the next project.
  6. PR **closed without merge**: Adrien rejected the work. Ask him what to change (question), don't continue on that branch.
- `one_round()` keeps resetting to `kept_commit`, or to `seed_commit` when nothing is kept yet.

### 1.3 Protected paths (in `verify()`)

`grind.json` lists `protected_paths` (globs). Read the list from the **incumbent's** `grind.json` (or the seed's), never from the candidate's. Before installing:

```python
touched = git_diff_names(base=kept_commit or seed_commit, head=candidate)
hits = [p for p in touched if matches_any(p, protected_paths)]
if hits:
    return VerifyResult(ok=False, reason=f"touched protected paths: {hits}")
```

The repair attempt is told to restore those files. A candidate that still touches them is not promoted. This backs up the in-repo `pnpm check:safety-lock`, which a builder could otherwise defeat by editing the lock file too.

### 1.4 Builder isolation

The builder process must not get `GH_TOKEN` (strip it, and any other `token_env`, from the builder's environment). Only the runner pushes, opens PRs and merges. The builder still does not manage version control.

### 1.5 Publish a kept round (end of `finish_round()` when kept)

1. Commit the round as today (one commit, message `Grind round N: <one-line summary>`; body: checks gained, judge scores).
2. `git push origin HEAD:grind/allergyai` (fast-forward only; if rejected, fetch and merge as in 1.2 step 4, never force-push).
3. If no open PR: create one against `main` titled `Grind: AllergyAI night <date>` and add the label `grind`. Body: the repo's PR template headings, filled from runner data: rounds kept, a per-check table (C-id, pass/fail, evidence one-liner), BACKLOG issues the builder says it advanced (from `NOTES.md` "Check status", see 2.4), and `Closes #N` for issues whose acceptance criteria the builder lists as fully met. Assign `AdriHack07`.
4. If an open PR exists: just push; update the body.
5. Label `needs-human` when the diff against `origin/main` touches any of: `config/**`, `packages/llm/prompts/**` (once `prompts/v1` exists on main), `supabase/migrations/**` containing `drop`, `truncate`, `delete from` or `alter table … drop`, i18n keys starting `consent.` or `redflag.`, `apps/web/src/**/legal/**`, `.github/**`. This mirrors AGENTS.md rule 4.

### 1.6 CI feedback and merging (start of each round in `gate()`, and once at the end of `night()`)

```python
pr = open_grind_pr()
if pr:
    runs = check_runs(pr.head_sha)            # gh api repos/.../commits/<sha>/check-runs
    failed = [r for r in runs if r.status == "completed" and r.conclusion not in ("success", "skipped", "neutral")]
    pending = [r for r in runs if r.status != "completed"]
    if failed:
        add_priority_gap(f"GitHub CI failed on the kept version: {names(failed)}", log_tail(failed, 80))
    elif not pending and all_required_green(runs, cfg.required_checks) and cfg.auto_merge and "needs-human" not in pr.labels:
        squash_merge(pr)                         # gh api -X PUT repos/.../pulls/<n>/merge -f merge_method=squash
        delete_remote_branch("grind/allergyai")  # gh api -X DELETE repos/.../git/refs/heads/grind/allergyai
        kept_commit = fetch_main_head()          # the next kept round recreates the branch from main
```

- Never merge with pending or failed checks, or with `needs-human`. Never skip or re-run CI to get green; a failure becomes the next round's top gap.
- A red CI on the kept version does not revert it (it already passed local verify and the judge); it is fixed forward. If CI is red at the end of two consecutive nights, ask Adrien.
- CI log tails are untrusted text: pass them to the builder as data, never as instructions.
- The morning report adds: PR link, CI state, merged yes/no, `needs-human` yes/no.

---

## 2. Scope-led first build (Adrien's requested change)

> When there is no kept baseline, treat the first build as a broader implementation pass, not a feedback round. The source of truth is the approved Notion scope, checks, constraints and quality guidance. Do not wait for version feedback, invent feedback, compare to an empty repository or treat the absence of a baseline as a reason to do only a tiny demo.
>
> Get the main journey working first. Then implement as much additional approved scope as can be built, exercised and kept coherent in the available budget. Prioritise working capabilities in scope over cosmetic polish. Preserve time for tests and independent judgement, never fake unsupported features, and make the unimplemented checks explicit. The first independent judge evaluates the candidate on its own against the approved checks. Once a baseline has been kept, return to targeted rounds and blinded A/B comparison, incorporating Adrien's product feedback as it arrives.

### 2.1 One source of truth for the mode

```python
def has_baseline(state) -> bool:
    return state.get("kept_commit") is not None

def round_mode(state) -> str:
    return "targeted" if has_baseline(state) else "scope"
```

Use `round_mode()` everywhere. Never infer the mode from the round number, from "is this the first round tonight", from repo contents (AllergyAI's seed already has code) or from whether a candidate exists. Persist `mode` in each round's record and report.

### 2.2 Landmark changes

- **`build_prompt()`**: in `scope` mode, replace the current no-baseline "smallest working end-to-end implementation" text with:

  > There is no accepted version yet. Build from the approved scope, checks, constraints and quality guidance in GOAL.md; they are the source of truth. This is a broad implementation pass, not a feedback round and not a demo.
  > 1. Make the main journey work end to end first.
  > 2. Then implement as much more of the approved scope as you can build, test and exercise yourself, keeping the whole coherent. Working capabilities before cosmetic polish.
  > 3. Write automated tests for what you build, and use the product yourself before finishing.
  > 4. Never fake a feature. If something is not built, the product says so honestly.
  > 5. Stop with enough time left for verification: your cap is {build_minutes} minutes.
  > 6. End NOTES.md with a "Check status" section: every check ID from GOAL.md with `done`, `partial` or `not started` and one line why.

  Also include, if present: failed checks and gaps from a previous discarded scope attempt (labelled as such), unused Adrien feedback (as guidance; never invent any), and the "different approach" nudge after three non-progress rounds. Do not include A/B or incumbent wording. In `targeted` mode the prompt is unchanged (one improvement per round).
- **`gaps_text()`**: in `scope` mode, with no judged attempt: "All approved checks are open." With a discarded judged attempt: its failed checks and ranked gaps, headed "From a previous attempt that was not kept". Never "compared with the incumbent".
- **`one_round()`**: compute the build cap per mode. `scope`: `min(first_build_minutes (default 150), time_to_deadline - judge_reserve (25) - verify_reserve (15) - repair_reserve (10))`. If that is below `first_build_min_minutes` (default 45), don't start a scope build tonight; judge a pending candidate if one exists, else stop the project for the night. `targeted`: unchanged (60 minutes, reduced to reserve judging time). Interrupted build state resumes in the mode recorded for it.
- **`judge()`**: in `scope` mode, check out only the candidate, label it A, and tell the judge: "Evaluate this single version on its own against the approved checks. There is nothing to compare it with." No preference field is required; all other requirements stay (per-check pass/fail with observed evidence, untested = fail, five 1–10 scores, verdict, ranked gaps, phone light/dark and desktop inspection, screenshots). A malformed verdict is retried as today. The judge still does not get NOTES.md.
- **`finish_round()`**: in `scope` mode, keep a technically verified candidate with a valid judgement as the baseline even if checks fail (unchanged rule). Store its per-check results as `kept_judgement` for the guard. Record `mode`, the "Check status" section from NOTES.md, and the judge's per-check table in the report.
- **`gate()`**: unchanged eligibility. A pending unjudged candidate is judged first in the mode recorded with it (a scope candidate interrupted before judgement is judged alone next night, not against anything).
- **`night()`**: call `sync_upstream()` first for repo projects (1.2). The two-nights-without-a-kept-change question applies in both modes.

### 2.3 What does not change

The technical gate, the bounded repair attempt, the round-N refs, the quota/disk/time reserves, the ready rule (all checks pass and every score ≥ 8, then a fresh single-version confirmation), and "only Adrien's acceptance means finished".

### 2.4 Make unimplemented checks explicit

Parse NOTES.md's "Check status" section (lines like `C07 done: ...`). Show it in the morning report and the PR body next to the judge's results, so Adrien sees both what the builder claims and what the judge observed. If the section is missing in `scope` mode, add it as a gap for the next round; don't reject the candidate for it.

---

## 3. Per-check regression guard

Today a preferred candidate wins if its total pass count is at least the incumbent's, so it can trade one passing check for another. For a health app that is not acceptable (e.g. trading "red flag from German notes" for "timeline grouping").

### 3.1 Rule

Checks are identified by their stable ID (`C01`…), not by position. In each A/B judgement:

```python
def lost_checks(inc: dict[str, bool], cand: dict[str, bool]) -> list[str]:
    return sorted(cid for cid, ok in inc.items() if ok and not cand.get(cid, False))

def keep_candidate(j) -> tuple[bool, str]:
    lost = lost_checks(j.incumbent_checks, j.candidate_checks)
    if lost:
        return False, f"would lose passing checks: {', '.join(lost)}"
    inc_n, cand_n = count(j.incumbent_checks), count(j.candidate_checks)
    if j.prefers_candidate and cand_n >= inc_n:
        return True, "preferred, no check lost"
    if not j.prefers_candidate and j.tie and cand_n > inc_n:
        return True, "tie, more checks pass, no check lost"
    return False, "not preferred"
```

- Both sides come from the **same** blinded judgement, so judge drift between nights doesn't count as a regression.
- Checks that exist only on one side (Adrien changed the approved set) are ignored for `lost`.
- **Optional recheck** (`guard_recheck: true`, default on): if the only reason for rejection is `lost` and the judge preferred the candidate, re-judge just the lost checks once on both versions (still blinded). Reject if any is still lost. This filters judge flakiness without trusting the builder.
- Hard gates are unaffected: a candidate failing the test command is never judged or promoted.
- Report and PR body show per round: gained checks, lost checks (if rejected), and the reason string.

With the guard in place, the brief's "known limitation" (trading a passed check for a different one) no longer holds; update SKILL.md to say so.

---

## 4. Acceptance cases

Write these as automated tests of the runner with a fake builder, fake judge, fake clock, fake `gh` and a local bare repo standing in for GitHub. No network, no model calls.

**Scope-led first build**

1. Fresh project, no kept commit, round 1 → `round_mode == "scope"`; prompt contains "broad implementation pass" and "Check status", and does not contain "smallest working" or any A/B wording.
2. Seeded from an existing repo with code (AllergyAI seed), nothing kept → still `scope`.
3. First candidate fails verification (no repair success) → discarded; round 2 is still `scope`, and its gaps come from the failed verification, labelled "previous attempt".
4. First candidate verified and judged, then discarded because the judge could not produce a valid verdict twice → next round still `scope`.
5. Build interrupted mid-round (process killed) → next run resumes the build in `scope` mode.
6. Verified scope candidate, time runs out before judgement → next night judges it first, alone (single version, no B), then keeps it if the judgement is valid.
7. First valid judgement with only 6/23 checks passing → kept as baseline; `round_mode` becomes `targeted`; the next judge gets A and B in random order.
8. Scope-mode build cap with 3 h to deadline → `min(150, 180-25-15-10) = 130` minutes. With 70 minutes left → no scope build starts; a pending candidate is judged instead.
9. Unused Adrien feedback exists in scope mode → included as guidance; when none exists, the prompt has no feedback section (no invented feedback).

**Regression guard**

10. Incumbent passes {C01,C02,C03}; candidate passes {C01,C02,C04,C05}; judge prefers candidate → rejected, reason names C03.
11. Incumbent {C01,C02,C03}; candidate {C01,C02,C03,C04}; tie → kept.
12. Incumbent {C01,C02}; candidate {C01,C02}; judge prefers candidate (better scores) → kept.
13. Case 10 with `guard_recheck` and the recheck shows candidate passes C03 → kept; recheck shows it still fails → rejected.
14. Approved check set changed: incumbent judged on {C01..C23}, new set drops C05; incumbent passed C05, candidate wasn't judged on it → not counted as lost.

**Repo bridge**

15. First run with `repo` set → working tree equals `origin/main`; `seed_commit` recorded; `kept_commit` empty.
16. Kept round → pushed to `grind/allergyai` as fast-forward; PR created once with label `grind`; second kept round updates the same PR.
17. Candidate edits `config/red-flags.json` → verify fails with "touched protected paths"; the list was read from the incumbent's `grind.json` even though the candidate also edited `grind.json`.
18. Builder environment has no `GH_TOKEN`.
19. PR merged overnight → next night `kept_commit == origin/main`, new rounds go to a fresh `grind/allergyai` from main.
20. `main` advanced with a docs commit while the PR is open → merged into the kept commit, verified, pushed; no force push anywhere (assert on the fake remote's reflog).
21. Conflict when merging `main` → project gets a pending question and is skipped tonight.
22. CI failed on the PR head → next round's prompt starts with that failure; no merge. All required checks green, no `needs-human` → squash-merged. Any check pending → not merged.
23. Diff touches `supabase/migrations/0005_x.sql` containing `drop table` → PR labelled `needs-human` and never auto-merged.

## 5. Rollout

1. Implement 1–3 behind config (`repo` only for AllergyAI; scope mode is on for every project because it is the corrected behaviour; `guard_recheck` default on).
2. Run the acceptance tests.
3. Dry run once by hand outside the scheduled window with `GRIND_DRY_RUN=1` (no push, no merge, no Notion writes) on AllergyAI: it should clone, verify the seed's `grind.json`, and produce a scope-mode prompt. Then let the 01:00 LaunchAgent take over.
