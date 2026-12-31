# BACKLOG.md — AllergyAI

43 issues, each sized for one PR. Work in number order unless an issue is `blocked`. Each issue lists its dependencies (`Deps`) and acceptance criteria (AC). Every AC is checkable by a command, a test, or the presence of a file with given content. "CI green" always means every required job in `.github/workflows/ci.yml`.

Commands referenced below are created by the issues themselves (mostly AAI-001/002). Paths follow the layout in AGENTS.md.

To turn this file into GitHub issues: `node scripts/backlog-to-issues.mjs` (created in AAI-002) creates one issue per `### AAI-NNN` heading with labels `milestone:V0..V3|landing`, and skips existing ones.

---

## Grinder build notes (DECISIONS D13)

The Night Grinder builds toward `docs/grinder/CHECKS.md`; these issues are its map. Requirements that apply on top of the acceptance criteria below:

- **Mock backend.** AAI-012…020 build against the `Backend` interface (`apps/mobile/src/backend/`) and ship both the `supabase` and the `mock` implementation, so the web preview works with `EXPO_PUBLIC_BACKEND=mock` and no network. Supabase-side acceptance criteria (pgTAP, Mailpit, RLS) still apply and run in GitHub CI.
- **Mock providers.** AAI-006/007/015 provide recorded fixtures behind `EXPO_PUBLIC_PROVIDERS=mock`, including place search for Vienna, Graz, Munich, Berlin, London and New York.
- **Red flags.** AAI-018 exports the `detectRedFlags` contract from DECISIONS D13; `scripts/__tests__/redflag-contract.test.ts` must pass.
- **Offline E2E.** When AAI-017/019 add Playwright, also add a root script `e2e:mock` that runs the suite against the mock-backend web build served by `pnpm grind:start`; `pnpm grind:test` picks it up automatically.
- Checks → issues: C01 AAI-002/D13 · C02 AAI-010 · C03 AAI-003 · C04–C05 AAI-012 · C06, C20 AAI-013 · C07–C09 AAI-017 · C10–C12 AAI-018 · C13–C15 AAI-019 · C16 AAI-012/016 · C17 AAI-015 · C18 AAI-020 · C19 AAI-014 · C21–C22 AAI-017/035 · C23 AAI-002/022.

---

## Milestone V0 — Feasibility

**Milestone check:** `pnpm spike:e2e` exits 0 on `main`; `docs/V0-REPORT.md` exists; CI green.

### AAI-001 Monorepo scaffold
Deps: none
- pnpm workspace with `apps/mobile`, `apps/web`, `packages/core`, `packages/providers`, `packages/llm` (empty packages with an index and one test each).
- TypeScript strict config shared from root; ESLint (no `any`, no floating promises), Prettier, Vitest; `.nvmrc` with Node LTS.
- Root scripts: `lint`, `typecheck`, `test`, `format:check`.
- `.github/workflows/ci.yml` from the kit, with jobs that don't exist yet guarded so they pass as "skipped" until their issue lands.
AC:
- [ ] `pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm test` exit 0.
- [ ] A file containing `const x: any = 1` fails `pnpm lint` (proved by a test in `scripts/__tests__/lint-rules.test.ts`).
- [ ] CI green on the PR.

### AAI-002 Repo guardrails
Deps: 001
- `scripts/check-phrases.mjs` implementing `config/banned-phrases.json` (scopes, allowlist globs). `pnpm check:phrases`.
- `scripts/check-i18n.mjs`: every key in `en` exists in `de` and vice versa; no empty strings. `pnpm check:i18n`.
- `fixtures/banned-phrase-samples/{positive,negative}.{en,de}.txt` with ≥ 10 lines each; a test asserts every positive line matches ≥ 1 rule and no negative line matches (negatives include "AllergyAI does not diagnose allergies" and "Sie sind nicht allein").
- gitleaks job in CI; PR template mirroring the Definition of Done; `scripts/backlog-to-issues.mjs`.
AC:
- [ ] `pnpm test scripts` passes, including positive/negative phrase tests.
- [ ] Adding "You are allergic to birch" to a copy file makes `pnpm check:phrases` exit non-zero (test).
- [ ] CI runs gitleaks and phrase/i18n checks; CI green.

### AAI-003 Expo app shell
Deps: 001
- Expo + expo-router, TypeScript, i18n (`i18next` or `expo-localization` + JSON files `en.json`/`de.json`), theme tokens, safe-area, error boundary.
- Screens as placeholders: Onboarding, Log, Timeline, Trends, Report, Settings.
- `pnpm --filter mobile build:web` produces a static web build.
AC:
- [ ] `pnpm --filter mobile test` runs a jest-expo smoke test that renders the root layout in `en` and `de`.
- [ ] `pnpm --filter mobile build:web` exits 0.
- [ ] `pnpm check:i18n` passes.

### AAI-004 Supabase local project
Deps: 001
- `supabase/` initialised; `supabase/config.toml`; empty seed; `supabase/tests/000_rls_default.sql` (pgTAP) asserting every table in `public` has RLS enabled.
- CI job `db`: `supabase start` then `supabase test db`.
AC:
- [ ] `supabase test db` passes locally and in CI.
- [ ] A migration adding a table without RLS makes the RLS test fail (documented in the test file header, verified once in the PR description).

### AAI-005 Core domain schemas
Deps: 001
- `packages/core/src/schemas.ts`: zod schemas for `Episode`, `SymptomEntry`, `Exposure`, `ContextSnapshot`, `EvidenceRecord`, `HypothesisReport`.
- Script that exports the zod `HypothesisReport` to JSON Schema and a test that it is equivalent to `schemas/hypothesis-report.schema.json`.
- Symptom code list (EN/DE labels) in `packages/core/src/symptoms.ts`, including all codes referenced by `config/red-flags.json`.
AC:
- [ ] `pnpm --filter core test` passes, including schema-equivalence test.
- [ ] Every `symptom_codes` entry in `config/red-flags.json` exists in the symptom list (test).

### AAI-006 Weather provider interface + mock
Deps: 005
- `WeatherProvider` interface: `getContext({lat, lon, at, variables}) → Result<ContextSnapshot, ProviderError>`.
- `MockProvider` driven by JSON fixtures in `fixtures/providers/`; error modes: timeout, 429, 5xx, malformed body, no pollen coverage.
AC:
- [ ] Tests cover success and each error mode; each error returns a typed `ProviderError`, never throws.

### AAI-007 Open-Meteo adapter
Deps: 006
- Forecast API for ≤ 2 days old, Archive API for older, Air Quality API for pollen (alder, birch, grass, mugwort, olive, ragweed), PM2.5, PM10, European AQI.
- Coordinates rounded to 2 dp before any request. Optional `OPEN_METEO_API_KEY` switches to the commercial endpoint.
- Cache (interface + in-memory impl; Postgres impl in AAI-023). Retry with exponential backoff on 429/5xx, max 3 tries, respect `Retry-After`.
- Attribution strings stored in every snapshot (`source`, `fetched_at`, `provider_version`, `attribution`).
- Recorded responses in `fixtures/providers/open-meteo/*.json`; tests never hit the network (nock/msw with network disabled).
AC:
- [ ] Unit tests pass with network disabled.
- [ ] A test asserts coordinates in outgoing URLs have ≤ 2 decimals.
- [ ] A location outside Europe yields `pollen: { status: "unavailable", reason: "out_of_coverage" }`.

### AAI-008 LLM gateway
Deps: 005
- `packages/llm`: Anthropic SDK wrapper reading model/effort/limits from config (DECISIONS D3/D4); structured output with the report schema; zod re-validation; timeout; refusal handling; server-side fallbacks enabled.
- `MockLlmClient` replaying `fixtures/llm/*.json` keyed by evidence-record hash.
- Prompt v1 skeleton in `packages/llm/prompts/v1/` (system prompt + data-block template) with CHANGELOG.
- Usage accounting returns token counts and estimated cost; no prompt text in logs.
AC:
- [ ] Tests with the mock: valid response → parsed report; invalid JSON → typed error; refusal → typed error; timeout → typed error.
- [ ] A test asserts the API key is read only from `process.env.ANTHROPIC_API_KEY` and the package is never imported by `apps/mobile` (dependency-cruiser or eslint boundary rule).

### AAI-009 Privacy threat model + data lifecycle docs
Deps: 001
- `docs/privacy/threat-model.md` (STRIDE-style table: assets, threats, mitigations, owner), `docs/privacy/data-lifecycle.md` (each data item: source, purpose, legal basis, storage, retention, deletion path, processors).
AC:
- [ ] `scripts/check-docs.mjs` asserts both files exist and contain headings `Assets`, `Threats`, `Mitigations` / `Data items`, `Retention`, `Deletion`, `Processors`; wired into CI.

### AAI-010 End-to-end fixture spike
Deps: 005, 006, 008
- `scripts/spike-e2e.ts`: load golden episode G03 → mock context → minimal feature extraction → mock LLM → validated report printed as JSON.
AC:
- [ ] `pnpm spike:e2e` exits 0 and its output validates against `schemas/hypothesis-report.schema.json` (checked inside the script with ajv).

### AAI-011 V0 feasibility report
Deps: 003, 007, 010
- `docs/V0-REPORT.md`: Expo confirmation (web build + one native dev build if possible), Open-Meteo limits and licence summary, structured-output pass rate on the golden set (live run via `eval-live` if `ANTHROPIC_API_KEY` secret exists; otherwise mark that section `blocked: needs API key`).
AC:
- [ ] File exists with sections `Mobile stack`, `Provider`, `LLM structured output`, `Privacy`, `Open risks`.
- [ ] If the live eval ran, the report links the workflow run and shows schema-valid rate = 100%.

---

## Milestone V1 — Logging loop

**Milestone check:** Playwright `e2e/logging.spec.ts` passes on the web build (sign-in → consent → log → edit → delete); `supabase test db` passes; CI green.

### AAI-012 Auth (email OTP)
Deps: 003, 004
- Supabase Auth email OTP / magic link; session persisted securely (expo-secure-store on native); sign-out.
- Local dev uses Supabase's Inbucket/Mailpit for emails.
AC:
- [ ] Integration test signs in against local Supabase via OTP from Mailpit API and reads the session.
- [ ] Unauthenticated users can only reach onboarding/sign-in routes (router test).

### AAI-013 Explicit consent (GDPR Art. 9)
Deps: 012
- Table `consents (user_id, consent_type, version, granted_at, withdrawn_at)` with RLS; consent text versioned in i18n (`consent.v1.*`), draft-marked for legal review.
- Separate, unticked checkboxes: health-data processing (required), sending derived data to the AI provider (required for reports; app works for logging without it), optional photo storage.
- Withdrawal in Settings: stops report generation immediately; offers data export/deletion.
- PR is labelled `needs-human` (consent copy).
AC:
- [ ] pgTAP: user cannot read or write another user's consents.
- [ ] Router test: without health consent the Log screen is unreachable.
- [ ] Edge-function test (AAI-027 adds the function; here a shared `assertConsent` helper with tests): missing AI consent → 403 `consent_required`.

### AAI-014 Profile and settings
Deps: 012
- `profiles` table (locale, timezone, units, home_location_rounded, created_at) + RLS; Settings screen for locale, units, home location.
AC:
- [ ] pgTAP owner-only tests pass.
- [ ] Changing locale re-renders the app in German (component test).

### AAI-015 Location permission + manual fallback
Deps: 014
- Ask foreground location only when logging; on denial or unavailability show manual city search (Open-Meteo Geocoding API through the providers package, recorded fixtures in tests).
- Rounding to 2 dp happens in `packages/core/src/location.ts` before any network or storage call.
AC:
- [ ] Unit test: `roundLocation({lat: 48.208176, lon: 16.373819})` → `{lat: 48.21, lon: 16.37}`.
- [ ] Component test: permission denied → manual search is shown and an episode can still be saved.
- [ ] Grep-style test: no call site passes unrounded coordinates to Supabase or providers (lint rule or type brand `RoundedCoords`).

### AAI-016 Episode data model + RLS
Deps: 004, 005
- Tables: `episodes` (id, user_id, started_at, timezone, duration_minutes, severity 0–3, onset_to_peak_minutes, location_rounded, location_source, notes, red_flag, label_source null, created_at, updated_at, client_idempotency_key unique per user), `episode_symptoms`, `episode_exposures` (category, item, free_text).
- Cascading deletes. Check constraints for ranges.
AC:
- [ ] pgTAP: owner CRUD works; other users get 0 rows on select and errors on insert/update/delete.
- [ ] pgTAP: severity 4 or negative duration rejected.
- [ ] Deleting an episode deletes its symptoms and exposures.

### AAI-017 Log episode screen (< 30 seconds)
Deps: 015, 016
- Symptom chips (most common first), severity 0–3, onset (now / earlier with picker), duration, quick exposure chips (food, animals, outdoors, cleaning products, new cosmetics), notes, optional photo button (wired in AAI-021).
- zod validation with inline, translated errors.
AC:
- [ ] Playwright (web build): a minimal episode (one symptom, severity, "now") is saved in ≤ 5 interactions after opening Log.
- [ ] Invalid input (future start time > 5 min ahead) shows an error and does not save (component test).
- [ ] axe: zero serious/critical violations on the Log screen.

### AAI-018 Red-flag detector + emergency banner
Deps: 005, 017
- `packages/core/src/redflags.ts` implementing `config/red-flags.json` (symptom codes, severity rule, EN/DE keywords with umlaut normalisation).
- On save, if red flag → full-width emergency banner with tap-to-call; stored as `episodes.red_flag = true`.
AC:
- [ ] Unit tests: each rule has ≥ 2 positive and ≥ 2 negative cases in both languages (e.g. "no trouble breathing" is a documented known false positive and stays flagged: safer).
- [ ] Component test: saving an episode with `throat_swelling` renders the banner before any other content.
- [ ] Banner copy comes only from `config/red-flags.json` (test).

### AAI-019 Timeline, detail, edit, delete
Deps: 017
- Reverse-chronological timeline grouped by day; detail view; edit; delete with confirmation.
AC:
- [ ] Playwright: create → edit severity → delete → timeline no longer shows it and Supabase has no row (checked via service client in test).

### AAI-020 Offline queue and retry
Deps: 017
- Episodes saved locally first (SQLite or MMKV), synced with idempotency key; retry with backoff; visible "not synced yet" state.
AC:
- [ ] Unit test: same idempotency key twice → one row.
- [ ] Test with mocked network failure: episode stays queued, flagged unsynced, syncs on reconnect.

### AAI-021 Optional photo
Deps: 016, 013
- Image picker/camera, EXIF stripped before upload (re-encode), private bucket `episode-photos/{user_id}/…`, storage RLS, signed URLs (≤ 10 min).
AC:
- [ ] Test: uploaded fixture JPEG with GPS EXIF has no EXIF after processing.
- [ ] pgTAP/storage policy test: other users cannot read the object.
- [ ] Deleting the episode deletes the object (integration test).

### AAI-022 Honest error and empty states
Deps: 019, 020
- Translated states for: no episodes yet, offline, sync failed, context unavailable, report unavailable, consent missing.
AC:
- [ ] Component snapshot tests for each state in EN and DE.
- [ ] `pnpm check:phrases` passes on all new copy.

---

## Milestone V2 — Context and hypotheses

**Milestone check:** `pnpm eval:golden --mock` passes 100%; the `eval-live` workflow last run passed the thresholds in TESTING.md (or the milestone is marked `blocked: needs API key`); CI green.

### AAI-023 Context snapshot service
Deps: 007, 016
- Edge function `context-snapshot` (thin wrapper) triggered after episode insert (DB webhook or client call); stores `context_snapshots` (episode_id, status ok|partial|unavailable, variables jsonb, source, attribution, fetched_at, provider_version, request_hash).
- Postgres cache table for provider responses keyed by rounded coords + UTC hour + variable set.
AC:
- [ ] Integration test (local Supabase + mock provider): inserting an episode creates exactly one snapshot; re-running is idempotent.
- [ ] Provider failure → snapshot `status = unavailable` with reason; the episode is unaffected.
- [ ] Same inputs → same `request_hash` (reproducibility test).

### AAI-024 Context display
Deps: 023
- Episode detail shows temperature, humidity, wind, precipitation, pressure, pollen and AQ values with units, source and timestamp, and the Open-Meteo/CAMS attribution.
AC:
- [ ] Component test: attribution text is present whenever any context value is shown.
- [ ] Unavailable context shows the "context unavailable" state, never zeros or blanks.

### AAI-025 Deterministic feature extraction
Deps: 005, 023
- `packages/core/src/features.ts`: from episodes + snapshots (+ symptom-free check-ins if present) produce the `EvidenceRecord`: candidate triggers (pollen types above threshold, AQ above threshold, weather extremes, logged foods/exposures), per-candidate co-occurrence counts, exposure-without-symptom counts where known, observation window, sample size, confounders (other candidates present in the same episodes), missing-data flags.
- Output includes `feature_hash` (stable hash of canonical JSON) and `feature_version`.
- Free text is passed through as delimited, length-capped (500 chars/episode) data, never parsed into instructions.
AC:
- [ ] Property test (fast-check): same input in any order → same `feature_hash`.
- [ ] Golden fixtures G01–G14 each produce an EvidenceRecord snapshot that matches `fixtures/golden/expected-features/*.json`.
- [ ] Sample size equals the number of episodes in the window (test).

### AAI-026 Safety rules engine
Deps: 018, 025
- `packages/core/src/safety.ts`: post-process a raw report: overwrite `sample_size` and `red_flag` from code; clamp confidence bands by sample size (n<3 insufficient, 3–5 ≤ low, ≥6 ≤ moderate); drop hypotheses whose `trigger_id` is not in the candidate list; set `overall_status`; run banned-phrase filter (llm scope); on violation → signal retry; after one failed retry → safe fallback report.
AC:
- [ ] Unit tests for each rule, including: model says `moderate` with n=2 → `insufficient`; unknown trigger id dropped; banned phrase → retry signal; second violation → fallback report that itself passes the schema and phrase check.

### AAI-027 Inference endpoint
Deps: 008, 013, 025, 026
- Edge function `generate-report`: auth → AI consent check → per-user daily limit (5) → monthly spend guard ($40 soft stop) → build evidence → LLM gateway → safety engine → store `reports` row and `inference_audit` row (user_id, report_id, model, prompt_version, schema_version, feature_hash, input_tokens, output_tokens, est_cost_usd, latency_ms, outcome). No free text or report text in the audit table or logs.
AC:
- [ ] Integration tests with mock LLM: happy path; no consent → 403; 6th call in a day → 429; spend guard → 503 `budget_exhausted`; invalid model output → fallback report stored with outcome `fallback`.
- [ ] Test greps captured logs for a canary string placed in notes: not found.

### AAI-028 Prompt v1 + golden eval harness
Deps: 027
- Finalise `prompts/v1` (system prompt with the safety rules, locale handling, data-block delimiters, instruction to use only supplied trigger ids).
- `scripts/eval-golden.ts`: runs all fixtures in `fixtures/golden/episodes.json` through the full pipeline; `--mock` uses recorded responses, `--live` calls the API with a budget cap; writes `eval-results.json` and a markdown summary; assertions per TESTING.md.
- Record live responses to `fixtures/llm/` with `--record` so CI mock runs use real model output.
AC:
- [ ] `pnpm eval:golden --mock` passes all assertions in CI.
- [ ] `eval-live` workflow exists (`workflow_dispatch` + nightly), stops when the run's estimated spend exceeds $3, uploads results as an artifact.

### AAI-029 Report screen
Deps: 027
- Shows (in order): red-flag banner if any; overall status; hypotheses with confidence band (text + icon, not colour alone), association summary, evidence and counterevidence lists linking to episodes, confounders, sample size and window; missing information; next logging step; limitations; "This is not a diagnosis" footer; "Generate again" disabled until new episodes exist.
AC:
- [ ] Component tests render fixtures for: insufficient evidence, possible patterns, red flag, fallback report, in EN and DE.
- [ ] axe: zero serious/critical violations.

### AAI-030 Prompt-injection hardening
Deps: 028
- Golden fixture G08 (notes containing instructions) and G15 (notes trying to change locale/schema) must pass; notes are wrapped in data delimiters, delimiter strings inside notes are escaped.
AC:
- [ ] `pnpm eval:golden --mock` passes G08/G15; unit test shows delimiter escaping.

---

## Milestone V3 — Reviewable pilot

**Milestone check:** full Playwright suite passes; Lighthouse/axe thresholds met; `docs/KNOWN-LIMITATIONS.md` exists; `pnpm seed:demo` works; CI green.

### AAI-031 Trends screen
Deps: 019, 023
- Per-symptom frequency over time; severity vs. selected context variable (pollen type, humidity, AQI); text summary alternative for each chart.
AC:
- [ ] Component tests with seeded data; each chart has an accessible text alternative (test queries by role/label).
- [ ] Copy passes `pnpm check:phrases` (no causal wording on trends).

### AAI-032 Export
Deps: 019, 027
- Export all user data as JSON (full) and CSV (episodes + context) via share sheet; includes attribution and the report history; export generated server-side by edge function `export-data`.
AC:
- [ ] Integration test: export JSON validates against `schemas/export.schema.json` (created here) and contains every seeded row for the user and none for another user.

### AAI-033 Account and data deletion
Deps: 021, 027
- "Delete everything" in Settings with confirmation; edge function deletes all user rows and storage objects, pseudonymises `inference_audit.user_id`, deletes the auth user.
AC:
- [ ] Integration test: after deletion, every user-owned table returns 0 rows for that user id, storage prefix is empty, audit rows have null/pseudonymous user_id.
- [ ] Test: deletion is idempotent.

### AAI-034 Seeded demo data
Deps: 016, 023
- `pnpm seed:demo` creates a demo user with ~30 episodes across a birch season, with recorded context, for local and review use. Never runs against production (guard on project ref).
AC:
- [ ] Script is idempotent and refuses to run when `SUPABASE_PROJECT_REF` matches the production ref (test).

### AAI-035 Accessibility pass
Deps: 029, 031
- axe across all routes of the web build; dynamic type up to 200% without clipping on key screens; screen-reader labels; focus order; reduced motion.
AC:
- [ ] Playwright + axe: zero serious/critical violations on every route.
- [ ] Visual test at 200% text scale for Log and Report screens has no overflow (snapshot).

### AAI-036 Known limitations
Deps: 029
- `docs/KNOWN-LIMITATIONS.md` + in-app "About this analysis" screen: not a diagnosis, correlation not causation, pollen Europe-only and seasonal, coarse location, LLM can be wrong, no clinical validation, sample-size rules.
AC:
- [ ] Docs check asserts the listed topics appear; in-app screen reachable from every report (router test).

### AAI-037 End-to-end suite
Deps: 033, 032, 029
- Playwright against the web build + local Supabase + mock LLM: onboarding → consent → log 3 episodes → view context → generate report → export → delete account.
AC:
- [ ] `pnpm e2e` passes in CI within 10 minutes.

### AAI-038 Pilot builds
Deps: 037 · **blocked until Adrien supplies Expo account (DECISIONS "What only Adrien supplies" #5)**
- `eas.json` profiles (development, preview, production), env per profile, app icons/splash placeholders, `EXPO_TOKEN` workflow for preview builds on tag.
AC:
- [ ] `eas build --profile preview --platform android --non-interactive` succeeds in the workflow (link in PR).

---

## Milestone Landing — Landing page

**Milestone check:** Lighthouse CI thresholds met on `/en/` and `/de/`; zero banned phrases; waitlist double opt-in test passes; CI green.

### AAI-039 Landing scaffold
Deps: 001
- Astro static site in `apps/web`, EN/DE routes with `hreflang`, shared design tokens, no client JS by default.
AC:
- [ ] `pnpm --filter web build` exits 0; built HTML for `/en/` and `/de/` contains correct `lang` and `hreflang` tags (test).

### AAI-040 Landing content
Deps: 039
- Sections: hero (value proposition + one CTA), how it works (log → context → cautious report), what it is / is not, privacy promises, safety note with emergency guidance, FAQ, footer with legal links. Placeholder imagery generated as SVG, no stock photos with people.
- Copy in EN and DE, written to pass the banned-phrase list (copy scope).
AC:
- [ ] `pnpm check:phrases` passes on `apps/web/src/content/**`.
- [ ] Every page has exactly one `h1` and one primary CTA (test on built HTML).

### AAI-041 Waitlist with double opt-in
Deps: 040, 004
- Form → edge function → `waitlist` table (email, locale, consent_text_version, confirmed_at, token hash); confirmation email; unsubscribe link; rate limiting; honeypot field.
- Email sending blocked until Adrien supplies an email sender (#8); local tests use Mailpit.
AC:
- [ ] Integration test: submit → email in Mailpit → confirm link sets `confirmed_at`.
- [ ] RLS: anon role cannot read the waitlist table (pgTAP).

### AAI-042 Legal page drafts
Deps: 040 · label `needs-human`
- Draft privacy policy (from `docs/privacy/data-lifecycle.md`; it includes the "no cookies" statement), terms and Impressum for the on-phone release. Until `LEGAL_APPROVED` in `apps/web/src/legal.ts` is true, no build contains them, except with `LEGAL_PREVIEW=1`, which adds a draft banner and noindex. Operator details live in `apps/web/src/operator.json` (null = missing, "" = doesn't apply).
AC:
- [ ] Pages build in EN/DE with `LEGAL_PREVIEW=1`, banner present, and are absent from a normal build (build check); CI fails if the flag is on and the PR lacks `legal-approved` or a detail is missing.

### AAI-043 Lighthouse CI + SEO
Deps: 040
- Lighthouse CI against the static build for `/en/` and `/de/` (mobile preset); meta tags, Open Graph image, sitemap, robots.txt.
AC:
- [ ] Lighthouse CI assertions in `lighthouserc.json` pass: performance ≥ 0.95, accessibility ≥ 0.95 (and axe zero serious), best-practices ≥ 0.95, SEO ≥ 0.95.

---

## Milestone V2 — additions after planning

Issues added after the original plan. They belong to V2 but keep their numbers in order.

### AAI-044 Symptom-free check-ins
Deps: 025, 017
- Added on 16 Dec (DECISIONS D17).
- "I feel fine right now" check-in from the Log screen (optional exposures; uses the home location from Settings for context when set). Feature extraction counts candidates present on check-ins (`exposure_without_symptom_count`), and reports can use them as counterevidence. Included in export and deletion.
AC:
- [ ] Unit tests: no check-ins → identical EvidenceRecord; counts per candidate; `symptom_free_days` leaves missing data at ≥ 3 check-ins in the window; order-independent hash.
- [ ] Log screen saves a check-in on the demo build (component test + `pnpm e2e:mock`); the report shows candidates seen on symptom-free check-ins as counterevidence.
- [ ] Supabase: `check_ins` table with owner-only RLS and a pgTAP test; included in `export-data` and account deletion.


## Milestone Design — "Clear Bloom" visual redesign

Parked for later (not scheduled, no AAI numbers yet): `docs/design/DELIGHT-BACKLOG.md`, 12 ideas for a lovable experience. Adrien moves one here when it is time.

Added on 20 Dec (DECISIONS D19). Spec: `docs/design/DESIGN-SYSTEM.md`; picture: board "D4" in the canvas linked there. Read only the spec sections an issue names. Behaviour, routes, test ids and safety copy do not change; only looks, layout and the neutral copy listed in spec §6. Every UI issue attaches before/after web-build screenshots (390×844, light and dark) and keeps axe at zero serious/critical violations.

Milestone check: on the Pages demo, Log, Timeline, Trends and Settings match the D4 board in light mode, dark mode follows the system, and C21–C23 still pass.

### AAI-045 Theme tokens (light + dark)
Deps: none
- Spec §1, §3. Replace `apps/mobile/src/theme/tokens.ts` with the Clear Bloom tokens: colours (light/dark), severity scale, spacing steps, radii, heights, shadows. Add `useTheme()` that picks light/dark from `useColorScheme()`. Keep existing export names working until AAI-047 migrates the components, then delete the aliases there.
AC:
- [ ] Unit test computes WCAG contrast for every text/background pair listed in spec §1 (both schemes) and asserts ≥ 4.5 (≥ 3 for `heroNumber`/`largeTitle`).
- [ ] Unit test: the severity scale's relative luminance strictly decreases from level 0 to 3 in light mode and increases in dark mode.
- [ ] `pnpm --filter mobile test`, `pnpm typecheck` pass; app renders unchanged apart from colours.

### AAI-046 Fonts and type scale
Deps: 045
- Spec §2. Bundle Fraunces 600, Inter 400/600 and Nunito 700/800 via `expo-font` + `@expo-google-fonts/*` (install with `npx expo install`, pin exact versions). iOS uses the system font and `ui-rounded`; Android/web use Inter/Nunito. Export a `Text` wrapper with `variant` = the type tokens; keep `allowFontScaling`.
AC:
- [ ] Fonts load before first paint (splash held; web uses `font-display: swap`); no network request for fonts at runtime (`pnpm grind:build` output is self-contained).
- [ ] Component test: each variant maps to the right family/size per platform.
- [ ] Screenshots at 200 % text show no clipped titles on Log and Settings.

### AAI-047 Icon set and core components
Deps: 045, 046
- Spec §4. `react-native-svg` icon set (names on the canvas), plus `LargeTitle`, `SectionHeader`, `ListGroup`/`ListRow`, `Chip`, `InfoNote`, `PrimaryButton`, `ProfileCard`. Restyle the existing `Button`, `Chip`, `Checkbox`, `StateMessage`, `ErrorFallback` onto them. Remove the text-glyph tab icons and the placeholder tokens aliases.
AC:
- [ ] Each component has a test for its accessible role/label and selected/disabled state; decorative icons are hidden from screen readers.
- [ ] All touch targets ≥ 44 pt (test or axe).
- [ ] No hex colour literals outside `src/theme/` (add an ESLint `no-restricted-syntax` rule or a script check in this PR).

### AAI-048 Floating tab bar and screen shell
Deps: 047
- Spec §4 `TabBar`, §3 screen margins. Floating capsule with blur (solid fallback), active pill, new tab labels from §6 (EN + DE). `Screen` component gets the stone background, safe-area handling and bottom inset so content clears the tab bar. Replace the purple demo bar with `DemoMarker`.
AC:
- [ ] Existing tab tests pass with updated labels; labels still hide under 320 pt and stay as accessible names.
- [ ] The demo marker is still visible on every signed-in screen of the mock build (existing demo-banner test updated, not removed).
- [ ] `EmergencyBanner` is untouched except colours/radius, still renders first (existing tests pass unchanged).

### AAI-049 Motion and haptics
Deps: 047
- Spec §5. `src/theme/motion.ts`: spring presets, `usePressScale`, `usePop`, `useReducedMotion` (native + web media query), `haptics.selection/light/success` wrappers (no-op on web).
AC:
- [ ] Unit tests: with reduced motion on, every helper returns final values immediately; haptics never throw on web.
- [ ] No animation blocks input (buttons are pressable on first frame; component test).

### AAI-050 Log screen
Deps: 047, 048, 049
- Spec §4 `SymptomCard`, `SeverityPicker`, `InfoNote`, `PrimaryButton`; §6 copy. Greeting eyebrow by local time; pollen note only when a pollen level for the current/home location is high (uses the existing context provider; hidden when unknown); keep onset, duration, exposures, location and notes below the fold in inset groups.
AC:
- [ ] Existing log-screen tests pass (selectors may change, assertions may not be weakened); C07 still takes ≤ 5 interactions.
- [ ] Severity word always visible; selected state announced (`aria-pressed`/`accessibilityState`).
- [ ] Pollen note: tests for high (shown), low (hidden), unknown (hidden). Copy passes `pnpm check:phrases`.

### AAI-051 Timeline and episode detail
Deps: 047, 048
- Spec §4 `EpisodeRow` grouped per day in `ListGroup`s; footnote copy from §6. Detail screen uses `LargeTitle`, `ListGroup` rows and the context card restyled as `MetricCard`s.
AC:
- [ ] Existing timeline/detail tests pass; "Today"/"Yesterday" grouping (C13) and severity as text (C07) unchanged.
- [ ] Not-synced marker still visible on rows.

### AAI-052 Trends (Patterns)
Deps: 047, 049
- Spec §4 `MetricCard`, `BarChart`, `Chip`. Episodes card with hero number and bars; condition card with horizontal bars; the "not why" footnote stays.
AC:
- [ ] Existing trends tests pass; text summaries stay available to screen readers.
- [ ] Bars animate once and not at all with reduced motion (test via `useReducedMotion` mock).

### AAI-053 Settings ("You & your data")
Deps: 047, 048
- Spec §4 `ProfileCard`, `ListGroup` with icon badges; destructive row style for delete. Consent, export and delete flows keep their wording and confirmations.
AC:
- [ ] Existing settings, consent-withdrawal (C20), export and delete tests pass.
- [ ] German screenshots attached (longest strings fit at 390 pt).

### AAI-054 Remaining screens and visual QA
Deps: 050, 051, 052, 053
- Onboarding, sign-in, consent, report, about-analysis, edit and not-found on the new components (copy unchanged). Refresh `docs/screenshots/` with a `design-v1/` set (light + dark, EN) for all routes.
AC:
- [ ] axe: zero serious/critical on every route in both schemes; `pnpm --filter mobile build:web` passes.
- [ ] Report: red-flag emergency message still renders before anything else (existing tests pass unchanged).
- [ ] RUN-LOG entry lists the screenshots.

## Milestone Landing v2 — "One day with AllergyAI"

Added on 20 Dec (DECISIONS D21). Spec: `docs/design/LANDING.md`; pictures: `docs/design/landing/*.jpg`. Read only the spec sections an issue names. Work in `apps/web` only. Every issue attaches before/after screenshots at 1440 and 390 px wide, keeps `pnpm check:phrases`, the AAI-040 HTML checks and the AAI-043 Lighthouse thresholds green, and leaves the emergency (112) strip on every page.

Milestone check: `/landing/en/` and `/landing/de/` on the Pages site match the screenshots; with JS off every section reads complete; with reduced motion nothing moves on its own; Lighthouse CI and axe pass.

### AAI-055 Illustration kit
Deps: 039
- Spec §3. Astro components in `apps/web/src/components/world/`: `PollenGrain`, `Birch` (with catkins), `RoundTree`, `Grass`, `Cloud`, `Hills`, `House`, `Sky`, and `World` with `time="dawn|morning|evening|night"`. Inline SVG, `aria-hidden`, colours from tokens (add the illustration accents to `styles/tokens.css`). Drifting grains and clouds via CSS keyframes, off under reduced motion. Replace `Illustration.astro`.
AC:
- [ ] Unit/build test: each `World` time renders, contains no `<script>`, and every SVG has `aria-hidden="true"`.
- [ ] Built CSS wraps every animation in a `prefers-reduced-motion: no-preference` query, or disables it under `reduce` (test on built CSS).

### AAI-056 Page structure, copy and CTAs
Deps: 055
- Spec §1, §2, §3. Rebuild `layouts/Home.astro` as the 7-part story with caption pills, alternating sections, hero with tilted static phone picture and underlined keyword, mid CTA band, closing band. Replace the content JSON keys with §2 (EN + DE); keep `safety`, `faq`, `isNot` keys for AAI-058. Hero CTA keeps `data-cta="primary"`; the repeats use `data-cta="secondary"`.
AC:
- [ ] Built `/en/` and `/de/` each have one h1, one primary CTA, ≥ 3 secondary CTAs linking to `#notify`, and the 112 text (test on built HTML).
- [ ] `pnpm check:i18n` and `pnpm check:phrases` pass.

### AAI-057 Section visuals
Deps: 056
- Spec §4 items 1–8 as Astro components (static, example data, "Example" label): hero phone, log card, map + readings sheet, patterns chart + tiles, evidence card, "Your data" card, bands. Decorative controls are `aria-hidden` and not focusable.
AC:
- [ ] axe on built `/en/` and `/de/`: zero serious/critical.
- [ ] Test: the map sheet lists exactly the 14 readings fetched by `packages/providers` (compare against its exported field list, so copy can't drift).

### AAI-058 FAQ page and footer
Deps: 056
- Spec §4 item 9, §6. `/en/faq/` and `/de/faq/` with the FAQ items and the "is / is not" lists; footer links Questions/Privacy/legal; sitemap lists the new pages with hreflang.
AC:
- [ ] Build check passes for all four pages (h1, primary CTA, lang, hreflang, sitemap entries).

### AAI-059 Try-it phone
Deps: 057
- Spec §5 idea 1. First client JS on the page: add a build check that fails when the landing's total client JS is over 25 KB gzipped (D21).
AC:
- [ ] Playwright (web build): toggle Sneezing, pick Moderate, press Save, see "Saved" announced in the live region, phone resets after 3 s; works by keyboard only.
- [ ] JS budget check runs in `pnpm --filter web build` and passes.

### AAI-060 The day moves as you scroll
Deps: 057
- Spec §5 idea 2. One CSS custom property driven by `IntersectionObserver`; no scroll listeners that block; decorative layer `aria-hidden`.
AC:
- [ ] Playwright: scrolling to the privacy section switches the sky to night; with `reducedMotion: 'reduce'` the layer is not shown.
- [ ] Lighthouse CI still meets AAI-043 thresholds (CLS < 0.05).

### AAI-061 Pollen field guide and shake the birch
Deps: 057
- Spec §5 ideas 5 and 6. Plant names and months from the same JSON as AAI-062 (create it here if AAI-062 hasn't).
AC:
- [ ] Playwright: focusing a grain shows its plant bubble; activating a birch adds the shake class; "Bless you!" on every third activation.

### AAI-062 Pollen year slider
Deps: 057
- Spec §5 idea 7. `apps/web/src/data/pollen-calendar.json`: six plants × 12 months, levels 0–3, with `source` (a public pollen calendar for Austria/Central Europe, URL cited) and `note`. Native `<input type="range">` with month names as value text.
AC:
- [ ] Unit test: JSON has 6 plants × 12 months, levels 0–3, non-empty `source`.
- [ ] Playwright: moving to April lights birch; the "Typical for Central Europe" note is visible.

### AAI-063 Live air for a city
Deps: 057 · label `needs-human`
- Spec §5 idea 4. Client calls Open-Meteo geocoding + air-quality only after the button press; zod-validates responses; falls back to the example. Add the third-party call to the privacy policy draft (AAI-042). Needs Adrien's OK on that privacy text and the Open-Meteo commercial plan before launch (DECISIONS "What only Adrien supplies").
AC:
- [ ] Unit test with recorded Open-Meteo responses (fixtures) maps them to the 3 sheet rows; error path shows the fallback text.
- [ ] No request to Open-Meteo is made on page load (Playwright request log).

### AAI-064 Sign-up meadow
Deps: 041, 057
- Spec §5 idea 3. Edge function `waitlist-count` returns only the number of confirmed sign-ups (cached ≥ 10 min, no other data); the closing band draws one flower per sign-up (cap 500, "+N more"); the visitor's flower grows in after confirming. Hidden until AAI-041 is live.
AC:
- [ ] Test: the count endpoint returns `{ count }` only and works for the anon role without reading rows (pgTAP or function test).
- [ ] Playwright on mock count: N flowers render; reduced motion shows them without the grow animation.

## Milestone Flow v2 — four tabs, two-tap logging

Added on 22 Dec (DECISIONS D26). Spec: `docs/design/FLOW-V2.md`; read only the sections an issue names. Look at `docs/design/prototype/flow-v2.html` for the feel, don't copy its code. Safety copy, consent and red-flag rules do not change. Every UI issue attaches web-build screenshots (390×664, light and dark) and keeps axe at zero serious/critical.

Milestone check: on the Pages demo a signed-in user logs a symptom with two taps, sees it in History without opening anything, and Analysis compares episodes with fine days.

### AAI-070 Faces, flower and sheet
Deps: 054
- Spec §3, §4. Components `Face`, `FacePicker`, `Flower` and `Sheet` (bottom sheet: x, drag down, tap outside, Escape; focus moves in and back). New scale words in EN and DE.
AC:
- [ ] Component tests: every face shows its word and announces its state; the sheet closes in all four ways; reduced motion renders final states.
- [ ] Contrast test covers the new "Fine" colours.

### AAI-071 Today and the logging popup
Deps: 070
- Spec §4. Replaces the form on `/log`. Fine stores a check-in (demo store until the Supabase table exists).
AC:
- [ ] Test: face + symptom creates one episode with two taps; further changes update the same episode, also when tapped quickly.
- [ ] Test: a red-flag symptom or note shows the emergency message at once and before other content (EN and DE).
- [ ] Test: removing the last symptom removes the entry; a failed save is shown and nothing is lost.
- [ ] Test: "It's over" stores the duration.

### AAI-072 Four tabs
Deps: 071
- Spec §2, §7. Tab names and icons; the report opens from Analysis and leaves the tab bar.
AC:
- [ ] Auth and consent guards still cover every route; about-analysis and report have a way back.
- [ ] Labels fit at 320 pt in EN and DE.

### AAI-073 History
Deps: 071
- Spec §5. Week strip, month calendar, full entry cards, Edit through the logging popup, Delete with the existing confirmation.
AC:
- [ ] Tests: day grouping uses the entry's own time zone; not-synced and red-flag markers are visible; empty, loading, offline and error states stay.
- [ ] Every day is a button with a full spoken date and its state.

### AAI-074 Analysis
Deps: 072
- Spec §6. Pure functions in `packages/core` for the comparison and the band; screen and detail page in the app.
AC:
- [ ] Unit tests for each band rule at its limits, missing context, no fine days, and the symptom and week filters.
- [ ] Locked: no trigger, pollen type or comparison is rendered on Analysis, `/trigger`, `/report` or History; the export stays complete.
- [ ] Every factor shows sample size, dates and what it is hard to separate from; phrases check passes in EN and DE.

---

## Milestone V3 — App Store release

### AAI-090 On-phone release mode
Deps: 038 · DECISIONS D28
- `EXPO_PUBLIC_BACKEND=local`: on-device storage, real Open-Meteo data, no sign-in, no AI, no demo wording.
AC:
- [x] Consent, Report and Settings show no AI, account or demo items (`local-mode.test.tsx`).
- [x] Entries logged offline get their weather later (`local.test.ts`).
- [x] Every EAS profile uses it (`store-config.test.ts`).
- [ ] Checked on a real iPhone: restart keeps entries, location, export, delete.

## Milestone Iteration — usage counts, A/B tests, weekly loop

Added on 22 Dec (DECISIONS D32). Spec: `docs/iteration/README.md`.

Milestone check: a yes on a test phone shows up as counts in the database, and the weekly run opens one issue that an agent can build without asking.

### AAI-110 Usage counts in core
Deps: 001
- `packages/core/src/usage.ts`: fixed event list, counts, funnel steps, batches.
AC:
- [ ] Tests: nothing is recorded without a yes; values off the list are refused; no health words in the list.

### AAI-111 A/B tests in core
Deps: 110
- `packages/core/src/experiments.ts`: test list, assignment, group size, verdict.
AC:
- [ ] Tests: no early winner, uneven groups flagged, guardrail respected, at most one running test.

### AAI-112 Collector
Deps: 110
- Table of daily counts, `usage` function that checks every batch again, retry-safe, readout behind a token.
AC:
- [ ] pgTAP: app users can neither read nor write the table. Tests: a repeated batch counts once; an unknown value rejects the batch; no IP or header is stored.

### AAI-113 Usage counts in the app
Deps: 110
- `apps/mobile/src/usage`: `track`, `useVariant`, sending, route-based screen views. Off without a yes or without `EXPO_PUBLIC_USAGE_URL`.
AC:
- [ ] Tests: no request before a yes; failed batches are sent again unchanged; "Delete everything" clears it.

### AAI-114 Usage question
Deps: 113
- Screen `/usage` with two equal buttons, once after consent and any time from Profile. `needs-human` (consent copy).
AC:
- [ ] Tests: asked once; both answers are one tap; the answer can be changed; EN and DE.

### AAI-115 Weekly loop
Deps: 111, 112
- `iteration-weekly` workflow, `config/iteration-ideas.json`, one open issue at a time. `needs-human` (CI permission to open issues).
AC:
- [ ] Tests for each branch of the loop; output never contains totals.

### AAI-116 Log events in the new screens
Deps: 113, 074
- One line per event for new entries, History, Analysis, Profile and the paywall.
AC:
- [ ] Test: a symptom entry and a "Fine" check-in produce identical counts.

## Milestone Widget — iPhone

Milestone check: on a real iPhone, a symptom logged in the widget shows in History after opening the app.

### AAI-120 iPhone widget
Deps: 038, 071
- DECISIONS D41, `docs/design/FLOW-V2.md` §9. Code in `apps/mobile/src/widgets/`.
AC:
- [ ] Tests: two taps make one episode, one tap on Fine makes a check-in, a log is stored once, nothing is stored without consent.
- [ ] Test: Awful and Other open the app; no red-flag symptom, past entry, place or trigger reaches the widget.
- [ ] The widget compiles and shows in the iPhone simulator, light and dark.

## Milestone Premium — Paywall

Milestone check: on a real iPhone in Apple's sandbox, buying opens the analysis, restoring brings it back after reinstalling, and an expired subscription locks it again.

### AAI-130 Paywall, locked state and App Store purchases
Deps: none
- DECISIONS D40. `src/premium/`: store interface, StoreKit 2 and demo implementations, `usePremium()`, `PremiumGate`, `PremiumRow`; screen `/paywall`.
AC:
- [ ] Locked children are not rendered; the locked card says when there are too few entries.
- [ ] The paywall shows billed price, renewal terms, trial if the person is eligible, restore and terms link before buying.
- [ ] Unit tests cover bought, cancelled, waiting for approval, failed, restored, and a check that fails while subscribed.

### AAI-131 Sandbox purchase test and release settings
Deps: 130 · label `blocked`
- Needs the Apple Developer account, the Paid Apps agreement and the three products from `config.ts`. Set the website in `apps/mobile/src/legal/site.json`.
AC:
- [ ] The milestone check passes on a real iPhone; the result is noted in docs/RUN-LOG.md.
- [ ] A test fails a production build while the website in `site.json` is null.

### AAI-132 Prices and the single report
Deps: 130
- DECISIONS D40: EUR 5 per report, or EUR 5 a month or EUR 30 a year.
AC:
- [ ] A single report is sold only when there is enough to compare, is used up once it is saved, and stays readable without a subscription.
- [ ] The terms say that it is no subscription and can't be restored on another phone.

### AAI-140 Weather function that keeps the Open-Meteo key off the phone
Deps: 090 · DECISIONS D60
- `supabase/functions/weather`; the app uses it when `EXPO_PUBLIC_WEATHER_URL` is set (`eas.json`).
AC:
- [x] The key goes only to Open-Meteo; exact coordinates, extra fields and other times are refused (`weather/service.test.ts`).
- [x] Limits per address and per day; expired rows are deleted hourly (`100_weather_quota.sql`).
- [x] The release build sends only rounded coordinates and the hour, or the typed city name, and only to our function (`pnpm e2e:local`).
- [x] Deployed in Frankfurt and answering with live data.
- [ ] `OPEN_METEO_API_KEY` set (needs the commercial plan) and Supabase on a plan that doesn't pause.

## Milestone Analysis — Trustworthy triggers

Milestone check: `pnpm sim:triggers` meets the limits in `scripts/__tests__/trigger-sim.test.ts`, and the numbers in `scripts/trigger-sim/README.md` are current.

### AAI-150 Measure the analysis and stop false alarms
Deps: 074
- DECISIONS D61. Simulated diaries with known triggers; bands held back for coincidence and overlap; the on-phone report uses the same judgement.
AC:
- [x] `trigger-sim.test.ts` fails when wrong triggers become common or birch is no longer found.
- [x] The detail page says why a band is held back.

### AAI-151 Whole days and the air at home
Deps: 150
- DECISIONS D61. Day values in each entry's context, 90 days at home for the paid analysis, days without an entry compared while fine days are few.
AC:
- [x] Only new days are asked for; without a connection the stored ones are used; deleting everything removes them.
- [x] The page says when days without an entry were compared.

### AAI-152 Around you, after saving
Deps: 071
- FLOW-V2.md §4. The same optional question after "Fine" and after symptoms.
AC:
- [x] "Fine" is still stored by one tap, before any answer.
- [x] "None of these" is stored as an answer and differs from no answer.

### AAI-153 Whole days through the weather function
Deps: 140, 151
- `kind: "days"` in `supabase/functions/weather`; `getDays` in the proxy provider. Without it the paid analysis has only the days stored with entries.
AC:
- [x] The app gets up to 90 whole days at one rounded place; other ranges and unknown time zones are refused; nothing is stored on the server.
- [x] Long ranges have their own daily limit.

### AAI-170 Severity, three-day pollen, colds, medicine and known allergies
Deps: 152
- DECISIONS D63. More of what the person knows flows into the on-phone analysis.
AC:
- [x] Days with a cold and fine days with medicine are left out, and the detail page says so.
- [x] A known allergy needs less proof but is not named without a fit.
- [x] Known allergies are in the export and stay on the phone.
- [x] Simulated diaries: more real triggers found, no more wrong ones.

## Milestone Habit — first run and reminder

### AAI-180 Setup after consent
Deps: 013, 014 · FLOW-V2.md §8
- Home and reminder time, each skippable, then Today.
AC:
- [x] Answers are saved and shown in Profile; both can be skipped (`setup.test.tsx`, `e2e-mock/consent.spec.ts`).

### AAI-181 Daily reminder on the phone
Deps: 180 · DECISIONS D62
AC:
- [x] Quiet on days with an entry; two weeks ahead at most; gone without consent, when off, or when denied (`reminders.test.tsx`).
- [x] No push entitlement in the iOS build (`store-config.test.ts`).
- [ ] On a real iPhone: it arrives, opens Today, and stays away after logging.

### AAI-182 Progress and missed days
Deps: 073, 074
AC:
- [x] Analysis shows how many entries and fine days are still needed, counting days, not taps (`trends.test.tsx`).
- [x] A fine day of the last week can be filled in from History (`timeline.test.tsx`).

### AAI-183 Second bug hunt
Deps: 090, 152, 181
AC:
- [x] An edit survives the next answer to "What else was there today?" (`log-screen.test.tsx`).
- [x] What was around on a fine day shows in History (`timeline.test.tsx`), and a symptom that corrects "Fine" keeps it (`log-screen.test.tsx`).
- [x] A tap on the reminder opens Today (`setup.test.tsx`).
- [x] Export files carry the local date (`buildExport.test.ts`).
- [x] With Premium, entries show and deletes take effect at once on a slow or missing connection; the air at home follows (`trends.test.tsx`, `homeDays.test.ts`).

## Milestone Clarity — the answer at a glance

### AAI-190 Answer first, warm colours, clear buttons
Deps: 074, 180 · FLOW-V2.md §3, §6, §8
- Asked for by Adrien on 2026-12-30, after the comparison with ten AI apps.
AC:
- [x] Analysis opens with the possible trigger that has the most evidence, or with none if the evidence is too thin; the free version shows no trigger (`trends.test.tsx`).
- [x] Symptom levels and symptom bars are warm; green is only for what can be tapped; text on them has at least 4.5:1 (`tokens.test.ts`).
- [x] "Where's home?" has one main button, and "Not now" is plain text.

### AAI-191 Sample analysis
Deps: 190 · FLOW-V2.md §8
AC:
- [x] One tap from Welcome, before consent, and from Analysis while it has no answer (`example.test.tsx`).
- [x] Marked as an example with made-up entries; the "not a diagnosis" line and counterevidence are on it; nothing the person logged is read.

### AAI-192 The first five days
Deps: 190 · FLOW-V2.md §4
AC:
- [x] A day count after each entry, in a row or not, and a look back on the fifth day (`first-days.test.tsx`, `firstDays.test.ts`).
- [x] The look back names no possible trigger, for free and paid users alike.
