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
