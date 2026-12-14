# RUN-LOG

Append one dated entry per run. Newest at the bottom.

## 2026-12-13 — setup run (Claude, planner)

**Merged**
- #1 Build kit (AGENTS.md/CLAUDE.md, DECISIONS, BACKLOG, TESTING, CI, golden fixtures, configs).
- #2 AAI-001 Monorepo scaffold.
- #3 AAI-002 Repo guardrails (`check:phrases`, `check:i18n`, `check:docs`, backlog-to-issues, PR template).
- #45 AAI-003 Expo app shell.
- Handoff PR: rules moved to vendor-neutral `AGENTS.md`, nightly prompt for JARVIS in `docs/KICKOFF.md`, this log.

**Setup done**
- Labels created; GitHub issues created for AAI-003..043.
- The Claude nightly scheduled task was created and then paused: JARVIS runs the build instead (DECISIONS D12).

**Waiting for Adrien (needs-human PRs)**
- None.

**Blocked**
- None yet. AAI-011's live-eval section will be `blocked: needs API key` until `ANTHROPIC_API_KEY` exists.

**Proposed DECISIONS changes**
- D11 Toolchain versions (TS 6 not 7, unscoped package names, coverage in root test, landing gate) — Proposed.

**Needs Adrien**
1. Branch protection on `main` (docs/KICKOFF.md, setup step 1). The planner's GitHub access can't change repo settings.
2. GitHub token and machine setup for JARVIS (docs/KICKOFF.md, steps 2–3), then schedule the nightly prompt.
3. `ANTHROPIC_API_KEY` secret + $50/month Console limit (can wait until ~AAI-011).
4. App name (AllergyAI vs Aitia or other) and brand inputs; until then neutral placeholders.
5. Before launch: Supabase EU project, Expo/Apple/Google accounts, domain + hosting, email sender, Open-Meteo commercial plan, legal review (MDR intended-purpose wording, privacy policy, Impressum, consent text).

## 2026-12-13 — grinder handoff (Claude, planner)

**Merged**
- Grinder handoff PR: `grind.json`, `pnpm grind:test` (hard gates, offline), `pnpm grind:build` / `grind:start` (mock-backend web preview on `$PORT`), safety lock (`config/safety-lock.json`, also in CI `copy-safety`), red-flag contract test + 23 locked cases, `docs/grinder/` (README, CHECKS, GRINDER-SPEC), AGENTS/KICKOFF/BACKLOG updated, DECISIONS D13.

**Waiting for Adrien (needs-human PRs)**
- None.

**Blocked**
- None.

**Proposed DECISIONS changes**
- D13 details: mock backend + mock providers for the preview, safety lock, red-flag contract API.

**Needs Adrien**
1. Read and approve the 23 checks in `docs/grinder/CHECKS.md` (JARVIS enters them in Notion with `goal`; say yes, then `approve`).
2. Have JARVIS implement `docs/grinder/GRINDER-SPEC.md` (repo bridge, scope-led first build, per-check guard) and pass its acceptance cases; add the `allergyai` entry to the grinder config.
3. Branch protection and the `GH_TOKEN` for the runner (docs/KICKOFF.md steps 1–2; the token now also needs *Checks: read*).
4. Tick **TARS grind?** for AllergyAI once 1–3 are done.

## 2026-12-14 — daytime run (Claude, after JARVIS's night failed)

**JARVIS's night run**
- No trace in the repo: no `grind/allergyai` branch and no grind PR exist, so the run failed before its first push (runner side, on the Mac). Check the grinder log in `~/.hermes/grinder/`.

**Merged**
- AAI-005 (part 1): symptom code list with EN/DE labels in `packages/core/src/symptoms.ts`, plus a test that every `symptom_codes` entry in `config/red-flags.json` exists in it. AAI-005 stays open for the zod schemas and the schema-equivalence test (needs `zod` added as a dependency).

**Blocked**
- None new. AAI-004 (Supabase local + CI `db` job) is the next open issue; skipped in this short run because it needs Docker in CI and a longer verification loop.

**Needs Adrien**
- Find out why the grinder stopped before pushing (log on the Mac mini).
