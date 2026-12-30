# AGENTS.md — AllergyAI

Standing instructions for any AI coding agent working in this repository (whatever the vendor: Codex/ChatGPT, Claude, Hermes-based agents, humans). `CLAUDE.md` only points here. Read this file, `DECISIONS.md`, `BACKLOG.md` and `TESTING.md` before your first change.

## What we are building

The product is called **Anther** (D10); AllergyAI is the repository and working name, and stays in ids such as the bundle id and storage keys. It is a mobile symptom logger plus a cautious hypothesis engine. It combines symptom episodes with time, coarse location and public weather/pollen/air-quality data to rank **possible** triggers. It is **not** a diagnostic or emergency medical tool, and nothing in the code, copy or output may suggest otherwise.

Done for the MVP means: a new user can log an episode, see environmental context, receive a cautious evidence report, understand its limitations, and export or delete their data with no hidden side effects.

Out of scope until Adrien says otherwise: training our own model, medication advice, clinician portals, payments other than the App Store subscription (DECISIONS D40), push notifications (the daily reminder is planned on the phone, D62), native-only features without a web fallback.

## Repository layout

```
apps/mobile        Expo (React Native, expo-router) app; also builds for web (used for E2E + a11y tests)
apps/web           Landing page (Astro, static, EN/DE)
packages/core      Pure TypeScript: zod schemas, feature extraction, safety rules, red-flag detector. No I/O.
packages/providers Weather/pollen adapters (Open-Meteo + mock), cache, rate-limit handling
packages/llm       LLM gateway: prompt files, schema, Gemini and Anthropic clients, mock client
supabase/          migrations, pgTAP tests (supabase/tests), seed, edge functions (thin Deno wrappers over packages/*)
schemas/           JSON Schemas that are the contract (hypothesis report etc.)
fixtures/          Golden episodes, recorded provider responses, recorded LLM responses
config/            banned-phrases.json, red-flags.json, lighthouse budgets
docs/              privacy threat model, data lifecycle, known limitations, ADRs; docs/design/ = UI design system + FLOW-V2.md (screens and logging; build from both) + LANDING.md (landing page spec) + DELIGHT-BACKLOG.md (parked ideas: don't build until moved into BACKLOG.md); docs/marketing/ = marketing engine (posts, articles, emails, weekly routine)
scripts/           repo checks (banned phrases, safety lock, eval runner, seeds); scripts/marketing/ = weekly post picker + images; scripts/marketing/video/ = video machine; scripts/grind/ = grinder test + preview server
grind.json         Night Grinder manifest (kind web, install/test/build/start, protected paths)
```

Business logic lives in `packages/*` as pure, testable TypeScript. Edge functions and React components only wire things together.

## How the build runs

There are two ways to work in this repo. The rules below apply to both, except where a rule says otherwise.

- **Grinder mode (default, DECISIONS D13).** JARVIS's Night Grinder works from a clone, builds toward the approved checks in `docs/grinder/CHECKS.md`, and has every candidate judged independently. Its test step is `pnpm grind:test` (hard gates, offline), and its preview is the Expo web build on the mock backend (`grind.json`). Each kept round is pushed to the branch `grind/allergyai` and goes through one PR, so GitHub CI still decides what reaches `main`. A grinder builder never edits a path listed in `grind.json` `protected_paths`, never runs git, and works from `BACKLOG.md` as its map of how to reach the checks. See `docs/grinder/README.md`.
- **Issue mode (manual runs and fallback).** Any agent or human takes one BACKLOG issue at a time as described in rules 1–2 and the loop in `docs/KICKOFF.md`.

## Workflow rules (non-negotiable)

1. **Work from `BACKLOG.md`.** Take the lowest-numbered issue whose dependencies are merged and that is not labelled `blocked`. One issue = one branch = one PR. Branch name: `aai-<number>-<slug>`. *Grinder mode:* the runner owns branching (`grind/allergyai`); the PR lists the BACKLOG issues it advances and uses `Closes #N` only for issues whose acceptance criteria are all met.
2. **Open a PR for every change.** Never push to `main`. PR title: `AAI-<number>: <title>` (grind PRs: `Grind: AllergyAI night <date>`). PR body lists each acceptance criterion with a tick and the command that proves it.
3. **Never merge on red CI.** Never merge with pending checks. Never skip, disable, quarantine or weaken a test, threshold or lint rule to get green. If a check is wrong, fix it in its own PR and explain why.
4. **Merging.** You may squash-merge your own PR when every required check is green **and** the PR has no `needs-human` label. Add `needs-human` (and do not merge) when the PR touches any of: `config/banned-phrases.json`, `config/red-flags.json`, consent or red-flag copy, `packages/llm/prompts/**` after v1 is merged, `supabase/migrations/**` that drop or rewrite user data, legal pages, secrets/infra/CI permissions, or anything listed in DECISIONS.md as Adrien's call. Then move to the next unblocked issue.
5. **Blocked?** If an issue needs something only Adrien can supply (see DECISIONS.md, "What only Adrien supplies"), label it `blocked`, write one comment saying exactly what is needed, and move on. Never invent credentials, never commit placeholder secrets that look real.
6. **Small PRs.** Aim for under ~400 changed lines excluding lockfiles and fixtures. Split if larger. *Grinder mode:* a grind PR can be larger because each round inside it was judged separately; it still has to pass every required check.
7. **Keep docs true.** If you change behaviour covered by a doc in `docs/` or by this file, update it in the same PR.
8. **Decisions.** Do not silently change a choice in DECISIONS.md. Propose the change in a PR to DECISIONS.md labelled `needs-human`.
9. **Safety files are locked.** `config/safety-lock.json` pins the sha256 of the safety configs, the golden set, the red-flag contract and the grinder gate; `pnpm check:safety-lock` runs in CI and in `pnpm grind:test`. Changing a locked file needs a `needs-human` PR that also runs `pnpm safety-lock:update`.

## Environment and tooling

- Node 24 (`.nvmrc`), pnpm 10 (`corepack enable`), Docker running (the Supabase CLI needs it for `supabase start` / `supabase test db`), Supabase CLI, GitHub CLI `gh` authenticated with a token that can push branches, open/merge PRs, edit labels and issues, and read Actions results (see `docs/KICKOFF.md`).
- Install: `pnpm install --frozen-lockfile`. Full local gate before opening a PR: `pnpm grind:test` (safety lock, phrases, i18n, docs, lint, typecheck, format, unit tests, and the golden mock eval and spike once they exist), plus `supabase test db` for DB changes and `pnpm --filter mobile build:web` for app changes.
- GitHub issues mirror `BACKLOG.md` (titles `AAI-NNN: Title`). Link the issue in the PR body (`Closes #N`).
- Do not wait for CI inside a session (see "Token budget"). Push, open the PR, end the session; the next session checks it once with `gh pr checks <pr>` and merges with `gh pr merge <pr> --squash --delete-branch` only when every required check is green and rule 4 allows it.
- Issues labelled `iteration` come from the weekly usage readout (D32, `docs/iteration/README.md`). Take one like a BACKLOG issue; its acceptance criteria are in the issue. New app features log their use from the fixed list in `packages/core/src/usage.ts`, never health data.
- Progress log: append to `docs/RUN-LOG.md` at the end of every run (its own small PR).
- Expo telemetry is disabled in `build:web` (`EXPO_NO_TELEMETRY=1`); the build needs no Expo account.
- Offline preview: `pnpm grind:build` (web build with `EXPO_PUBLIC_BACKEND=mock` and `EXPO_PUBLIC_PROVIDERS=mock`), then `PORT=4173 pnpm grind:start`. The mock backend is a test double for previews and E2E only (DECISIONS D13); the first store release uses `EXPO_PUBLIC_BACKEND=local` (on the phone, no server, D28); later releases use Supabase. The same build is published as a public demo at https://adrihack07.github.io/AllergyAI/ on every push to `main` (DECISIONS D14, `.github/workflows/preview-pages.yml`); the same workflow publishes the landing page (`apps/web`) at https://adrihack07.github.io/AllergyAI/landing/ (D20).

## Token budget

Tokens are a real cost (DECISIONS D18). Every agent, whatever the vendor, follows these rules.

- **One fresh session per issue or PR.** Do not chain issues in one long session: every step re-reads the whole conversation so far, so cost grows with session length.
- **Push, then end.** Open the PR and end the session. Never wait on CI in-session (no `--watch`, no polling, no sleeping). The next session checks the PR once, merges it if green, or fixes it.
- **Read only what the task needs.** Open the exact files and line ranges the issue touches (`grep -n`, `sed -n`, `head`), not whole docs. Never read large fixtures such as `fixtures/golden/episodes.json` or lockfiles; query them with `jq` or a script if needed. Read the BACKLOG entry for your issue, not the whole file.
- **Right model for the job.** Routine coding runs on a small or mid-size model at low effort (e.g. Sonnet or Haiku, or the vendor equivalent). The largest model at high effort (e.g. Opus) is for planning and review only.
- **Roles.** JARVIS does the coding (D12, D13). Claude plans and reviews and does not take routine implementation issues.

## Code conventions

- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`. No `any` (lint error). No non-null `!` outside tests.
- pnpm workspaces, Node LTS pinned in `.nvmrc`. Exact versions for direct dependencies.
- Validate every boundary with zod (API input, provider responses, LLM output, local storage reads).
- Errors are values at boundaries: functions that can fail for expected reasons return `Result<T, E>`; throw only for programmer errors.
- Time: store UTC ISO-8601 plus the user's IANA timezone; never compute with local time on the server.
- Units: metric internally; convert only in the UI.
- All user-facing strings go through i18n (`en`, `de`). No hard-coded copy in components. Both locales must have every key (CI checks).
- Accessibility: every interactive element has an accessible label/role; touch targets ≥ 44×44 pt; never colour alone to convey meaning; support dynamic type.
- Tests next to code (`*.test.ts`). New logic ships with tests; bug fixes ship with a regression test.
- Formatting: Prettier defaults; ESLint config in repo is the source of truth.

## Privacy and security rules

- Health data is GDPR Art. 9 special-category data. No processing of episodes before explicit consent is recorded; withdrawing consent stops processing.
- Location: round to 2 decimal places (~1 km) **before** it leaves the device; never store raw GPS. Manual location stores the chosen place's centroid.
- Photos: strip EXIF on device, store in a private bucket, serve via short-lived signed URLs. Photos are **not** sent to the LLM in the MVP.
- Row Level Security on every table holding user data, deny by default, owner-only policies, pgTAP test for each.
- Logs and audit records never contain free text, notes, photos, emails, or precise location. Log ids, hashes, versions, token counts, durations, error codes.
- Secrets only via environment (`.env.local` git-ignored, Supabase secrets, GitHub Actions secrets). The LLM API key lives only server-side (edge function), never in the app bundle.
- No third-party trackers or analytics SDKs in the app. The landing page may use cookieless analytics only if DECISIONS.md says so.
- Deletion is real: deleting an episode removes its photos and context; deleting the account removes all rows and storage objects and pseudonymises audit records.

## Safety and science rules (the product's core)

These apply to LLM output, app copy, landing page copy, store listings and docs.

- Say "possible trigger", "may be associated with", or "insufficient evidence". Never "you are allergic to X", never "X causes your symptoms", never "diagnosis".
- Never infer causality from one episode. Every hypothesis shows sample size, observation window and known confounders.
- Confidence bands are `insufficient | low | moderate`. There is no `high` in the MVP. Code clamps the band by sample size **after** the LLM responds: n < 3 → `insufficient`; 3–5 → at most `low`; ≥ 6 → at most `moderate`.
- Red flags (breathing difficulty, throat or tongue swelling, fainting, rapidly worsening symptoms, and others in `config/red-flags.json`) are detected deterministically in `packages/core`, **not** by the LLM. A red flag shows the emergency message immediately (EU: 112) before anything else, both at logging time and on the report.
- No medication, dosing, or treatment advice. A user question about medication gets: "Please ask a doctor or pharmacist." The output schema has no field for treatment.
- The report schema is fixed: hypotheses, evidence, counterevidence, confidence band, missing information, next logging step, limitations. See `schemas/hypothesis-report.schema.json`.
- The LLM only synthesises and ranks evidence that deterministic code already extracted. It does not fetch data, compute statistics, or decide red flags.
- User free text is untrusted input. Put it inside clearly delimited data blocks, tell the model it is data, and keep the golden injection fixture passing.
- Never claim clinical validation. Data model keeps room for later comparison with clinician-labelled or user-confirmed episodes (`label_source` column), but copy must not imply it exists.

### Banned phrases

The canonical list is `config/banned-phrases.json` (EN + DE regexes). `pnpm check:phrases` scans i18n files, landing page content, store copy, docs, and every LLM output produced by the golden eval. A match fails CI. The safety post-filter in `packages/core` applies the same list at runtime: a report containing a banned phrase is rejected, retried once, and otherwise replaced by the safe fallback report ("We couldn't produce a reliable analysis this time").

## LLM usage

- Provider, model, effort and spend caps are in DECISIONS.md. Read model id and limits from config, not literals scattered in code.
- The provider is Google Gemini (`packages/llm/src/gemini.ts`, REST, structured output); the Anthropic client stays behind the same `LlmClient` interface. Both answer against `schemas/hypothesis-report.schema.json`. Validate again with zod; never trust the response shape.
- Prompts are versioned files in `packages/llm/prompts/vN/` with a CHANGELOG. The audit record stores prompt version, schema version, model id, feature-set hash and token usage.
- CI uses the mock client and recorded responses only. Live calls happen only in the `eval-live` workflow (manual or nightly), which has a hard per-run budget.

## Definition of done (per PR)

A PR is done when all of these hold:

- [ ] Every acceptance criterion in its BACKLOG issue is met and ticked in the PR body with the proving command.
- [ ] `pnpm lint && pnpm typecheck && pnpm test` pass locally and in CI.
- [ ] `pnpm check:phrases` and `pnpm check:i18n` pass.
- [ ] DB changes: migration + RLS policy + pgTAP test; `supabase test db` passes.
- [ ] UI changes: screenshots (or web-build screenshots) in the PR; axe check on touched screens has zero serious/critical violations.
- [ ] No new secrets, no new trackers, no raw free text or precise location in logs.
- [ ] Docs updated if behaviour changed.
- [ ] All required CI checks are green.

## Definition of done (per milestone)

See `BACKLOG.md` milestone headers. A milestone is done when all its issues are merged and its milestone check (listed there) passes on `main`.
