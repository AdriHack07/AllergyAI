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

## 2026-12-15 — nightly run (Claude, 01:30–06:30 Berlin)

**Merged**
- V0/V1 foundations: #49 AAI-005 schemas, #56 AAI-004 Supabase local, #57 AAI-006 provider interface, #62 AAI-007 Open-Meteo adapter, #63 AAI-008 LLM gateway, #64 AAI-010 fixture spike, #65 AAI-011 V0 feasibility report, #58 AAI-009 threat model + data lifecycle docs.
- App: #51/#53/#68 AAI-017 Log screen (mock and Supabase backends), #52 AAI-018 red-flag detector + banner, #54 AAI-019 timeline/detail/edit/delete, #55 offline E2E suite on the mock preview, #59 AAI-015 rounded location + city search, #60 AAI-024 context on episode detail, #66 AAI-012 email OTP auth, #67 AAI-016 episode model + RLS, #69 AAI-014 profile and settings, #71 AAI-020 offline queue with idempotent retry, #73 AAI-022 honest empty/error states, #76 AAI-031 Trends screen, #77 AAI-034 seeded demo data ("Add sample entries" in Settings on the demo build; `pnpm seed:demo` for local Supabase).
- Report engine (no UI yet): #72 AAI-023 context snapshot core + tables, #74 AAI-025 deterministic feature extraction, #75 AAI-026 safety rules engine (band clamp, banned phrases, safe fallback).
- CI: #78 Lighthouse config ran only the performance category, so the `landing` job could never pass the a11y/best-practices/SEO assertions; the preset is removed, thresholds unchanged.
- Landing: #79 AAI-039 Astro scaffold (EN/DE, hreflang, shared tokens, no client JS), #80 AAI-040 page content (hero, safety note, how it works, is/is not, privacy promises, FAQ), #82 AAI-043 Open Graph image, sitemap, robots.txt; Lighthouse ≥ 0.95 in all four categories.
- #81 test fix: the axe helper waits for the page title before scanning (a `document-title` false alarm failed once locally).

**Waiting for Adrien (needs-human PRs)**
- #50 GitHub Pages demo preview (D14): merge it, then Settings → Pages → Source: "GitHub Actions". The try-it link is https://adrihack07.github.io/AllergyAI/ after that.
- #61 CI pins the Supabase CLI and runs the integration tests. Also fixes tonight's `db` job failure "Failed to resolve latest Supabase CLI release: rate limit exceeded".
- #70 AAI-013 explicit consent: the consent wording is marked "Draft, pending legal review". Up to date with main, all tests pass locally.

**Blocked**
- Nothing newly blocked. AAI-041 waitlist can be built against Mailpit locally; real sending needs the email sender + domain (DECISIONS "What only Adrien supplies" #6, #8). AAI-027 (inference endpoint) waits on #70; AAI-028/029/032/033 wait on AAI-027. AAI-021 (photos) waits on #70. AAI-038 stays blocked on the Expo account.
- The Deno edge-function wrappers (AAI-023 trigger, AAI-027) can't be run in this environment (no edge-runtime image); CI or a Supabase project will be the first real run.

**Proposed DECISIONS changes**
- D14 GitHub Pages preview (in #50). D15 feature extraction thresholds (merged with #74, status Proposed).

**Needs Adrien**
1. Merge #50 and switch the Pages source to GitHub Actions (two clicks), so the demo has a link.
2. Merge #61.
3. Read the consent wording in #70 and merge it (legal review before launch stays open).
4. Skim the landing page draft copy (AAI-040, screenshots in #80) when convenient; tone and branding are yours to change. A domain (for the landing URL and email) is needed before it goes live.
5. Still open from before: `ANTHROPIC_API_KEY` secret + $50/month Console cap (for live eval), and the app name.

## 2026-12-16 — nightly run (Claude, 01:30–06:30 Berlin)

**Merged** (all on the demo build, i.e. the mock backend)
- #84 report view component and #85 **Report tab**: "Create report" builds a cautious report from the logged entries with the real safety engine (rule-based stand-in for the LLM until AAI-027, DECISIONS D16); evidence links open the episodes; "Generate again" when entries change. Part of AAI-029.
- #86 AAI-036 **About this analysis** screen + `docs/KNOWN-LIMITATIONS.md` (now required by `check:docs`).
- #87 tab icons; #88 AAI-035 axe on every route + 200% zoom check on Log and Report (found and fixed cut-off tab labels).
- #89 AAI-032 **download your data** as JSON (`schemas/export.schema.json`) or CSV, in Settings. #90 AAI-033 **Delete everything** on the demo, with confirmation.
- #93/#94/#95/#96 AAI-044 (new, V2) **"I feel fine today" check-ins**: core features count symptom-free days (DECISIONS D17), Log screen card with a show/delete list, `check_ins` table with owner-only RLS + pgTAP.

**Waiting for Adrien (needs-human PRs)**
- #50 Pages demo preview: merge, then Settings → Pages → Source "GitHub Actions".
- #61 CI pins the Supabase CLI (the `db` job hit "rate limit exceeded" again tonight; a re-run fixed it).
- #70 AAI-013 consent (unblocks AAI-021, AAI-027 and the server halves of 029/032/033).
- #91 CI runs the demo-build E2E + axe suite (`pnpm e2e:mock`); today it only runs locally.
- #97 AAI-042 legal page drafts (EN/DE privacy, terms, imprint, cookies) behind a DRAFT banner + noindex; `LEGAL_APPROVED` can only flip with the `legal-approved` label.

**Blocked**
- AAI-041 waitlist: needs Docker/Mailpit for its tests (#61 adds the integration step) and an email sender + domain for real sending.
- AAI-027 inference endpoint waits on #70; then AAI-028/030 and the server halves of 029/032/033/037.
- AAI-038 pilot builds: Expo account.

**Proposed DECISIONS changes**
- D16 demo reports via a rule-based stand-in; D17 symptom-free check-ins (both merged, status Proposed).

**Needs Adrien**
1. Merge #50 and set the Pages source to GitHub Actions.
2. Merge #61, #91 and the consent PR #70.
3. Legal pages (#97): have them reviewed and supply the operator details for the Impressum (name, address, contact).
4. Still open: app name, domain + email sender, `ANTHROPIC_API_KEY` + $50/month cap.
