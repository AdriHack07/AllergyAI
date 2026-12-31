# DECISIONS.md — AllergyAI

Every entry below is a **proposal** from the planning pass on 2026-12-12. Adrien can override any of them. To override, edit the entry, set its status to `Decided (Adrien)`, and note the date. The agent must not change an entry on its own; it proposes changes in a PR labelled `needs-human`.

Status legend: `Proposed` = default the agent builds against until Adrien says otherwise. `Decided (Adrien)` = confirmed. `Needs Adrien` = cannot proceed without his input.

---

## D1. Mobile stack — Expo (React Native) + TypeScript — Proposed

- Expo (current stable SDK), expo-router, TypeScript strict, pnpm monorepo.
- The same app builds for web (`expo export --platform web`). The web build is used for Playwright E2E and axe accessibility checks in CI, so we don't need emulators in CI. Native store builds go through EAS.
- Why not a PWA: iOS background location/permissions, camera and offline storage are more predictable in Expo, and we keep a web build anyway.
- V0 issue AAI-011 still records a short feasibility note confirming this.

## D2. Backend — Supabase (EU region) — Proposed

- Supabase project in an EU region (Frankfurt, `eu-central-1`).
- Postgres + Row Level Security, Supabase Auth (email OTP / magic link first; Sign in with Apple is required by App Store rules once any other social login is added, so we start without social logins), Storage (private bucket for photos), Edge Functions for the weather adapter and the inference endpoint.
- Local dev and CI use the Supabase CLI (`supabase start`), so no cloud project is needed until deployment.

## D3. LLM provider and model — Replaced by D25

- Provider: Anthropic API via the official `@anthropic-ai/sdk`.
- Model: `claude-opus-5-5` (Claude Opus 5.5; $4 / $20 per million input/output tokens as of Dec 2026), effort `low` to start, adaptive thinking (the default), structured outputs against `schemas/hypothesis-report.schema.json`, server-side refusal fallbacks enabled.
- Cheaper alternatives to evaluate on the golden set before launch, only if Adrien wants to: `claude-sonnet-5-5` ($2 / $10) and `claude-haiku-5-5` ($0.10 / $0.50). Switch only if the golden eval still passes 100% of safety assertions.
- Data residency: Anthropic processes data outside the EU; this must appear in the privacy policy and DPA list (see D6). Only the derived evidence record is sent: no name, email, photo, or precise location. Free-text notes are sent because they carry the exposure information; the consent screen says so.
- Expected cost: one report ≈ 6–10k input + 1.5–2.5k output tokens ≈ **$0.05–0.09 per report** on Opus 5.5 at low effort.

## D4. LLM spend caps — Proposed

- Anthropic Console: workspace spend limit **$50/month** for the pilot (Adrien sets this in the Console).
- App level: max **5 reports per user per day**, reports only regenerate when new episodes exist, and the edge function refuses calls once the month's tracked spend reaches **$40** (soft stop below the hard cap).
- `eval-live` CI workflow: hard cap **$3 per run**, manual or nightly only.

## D5. Weather, pollen and air quality — Open-Meteo — Proposed

- Forecast API for current conditions; Historical/Archive API for back-dated episodes; Air Quality API for pollen (alder, birch, grass, mugwort, olive, ragweed) and AQI/PM.
- Pollen comes from the CAMS European forecast: **Europe only, only in season, 4-day forecast**. Outside Europe the report lists pollen as missing information; it never guesses.
- Attribution is required: show "Weather data by Open-Meteo.com" and the CAMS ENSEMBLE attribution on the context view and in exports.
- **Licence:** the free tier is non-commercial only (600/min, 5,000/hour, 10,000/day, 300,000/month). Free is fine for development and a non-commercial pilot. **Before any paid or commercial launch, Adrien must buy an Open-Meteo commercial plan** (API Standard, 1M calls/month) and set `OPEN_METEO_API_KEY`.
- Cache key: rounded lat/lon (2 dp) + UTC hour + variable set. Cache in Postgres; TTL 1 h for forecast, permanent for archive. The first release asks through our own server (D60).
- A mock provider and recorded responses are used in all CI tests.

## D6. Jurisdiction, privacy, consent — EU/GDPR — Proposed

- Launch market: EU, starting with Austria and Germany.
- Legal basis for health data: GDPR **Art. 9(2)(a) explicit consent**, recorded per consent version with timestamp, withdrawable in-app. Plus Art. 6(1)(b) for the account itself.
- Processors to list in the privacy policy: Supabase (EU region), Google (Gemini API, the LLM; outside EU, so SCCs/DPF), Open-Meteo (receives rounded coordinates only), Expo/EAS (builds and update delivery), hosting provider for the landing page.
- Retention: episodes kept until the user deletes them or the account; account deleted after 24 months of inactivity with 30 days' email notice; audit records pseudonymised on deletion and kept 12 months.
- **Regulatory flag for Adrien:** software that ranks possible causes of symptoms could fall under the EU Medical Device Regulation (MDR, rule 11) depending on its stated intended purpose. Our copy frames it as a personal logging and pattern-awareness tool, not diagnosis, but **a lawyer or regulatory advisor must confirm the intended-purpose wording before public launch.** This is the single biggest non-technical risk.

## D7. Languages — English and German — Proposed

- `en` and `de` from day one in app, report output and landing page. The LLM answers in the user's locale. Banned phrases cover both.
- Default locale follows the device; user can change it in settings.

## D8. Landing page — Astro static site — Proposed

- Astro, static output, EN/DE with `hreflang`, no client JS except the waitlist form.
- Hosting: Cloudflare Pages or Vercel (Adrien picks; both have free tiers). Default: Cloudflare Pages.
- Waitlist stored in Supabase with double opt-in email. Email sending through Supabase Auth's SMTP or Resend (needs Adrien's account and domain DNS).
- Analytics: none by default. Optional cookieless analytics (Plausible, EU-hosted) only if Adrien enables it.
- Goal: clear value proposition, honest limits, one CTA (join the waitlist / pilot). "High-converting" is measured later; the MVP target is Lighthouse ≥ 95 in all four categories and zero banned phrases.

## D9. Merge policy for the autonomous agent — Proposed

- The agent may squash-merge its own PR when all required checks are green and the PR has no `needs-human` label.
- `needs-human` PRs (safety copy, red-flag list, banned phrases, prompts after v1, destructive migrations, legal pages, CI permissions) wait for Adrien.
- Branch protection on `main`: PRs required, required checks = the jobs in `.github/workflows/ci.yml`, no force pushes.
- If Adrien prefers to review everything, change this to "agent never merges" and expect PRs to queue up.

## D10. App name and icon — Decided (Adrien), 2026-12-24

- The app is called **Anther**: the part of a flower that releases pollen. App Store name "Anther: Allergy diary" / "Anther: Allergietagebuch".
- Icon: three stamens with amber anthers over white petals on leaf green. Sources: `apps/mobile/assets/icon.svg` and `splash-icon.svg`; render the PNGs again after any change.
- "AllergyAI" stays as the repository name and in ids users never see (bundle id, URL scheme, storage keys, product ids). Prompt v1 still says AllergyAI; change it with the next prompt version.
- Not checked yet: the EU, German and Austrian trademark registers. Known near names: "Anthos: Allergy Intelligence" (App Store) and ANTHERA (US trademark record, a drug company). Check before the first public release.

## D11. Toolchain versions — Proposed (agent, 2026-12-13)

- Node 24 (Active LTS) in `.nvmrc`; pnpm 10 pinned via `packageManager`.
- TypeScript **6.0.x**, not 7.x: typescript-eslint (needed for the no-`any` and no-floating-promises rules) supports TypeScript < 6.1 only. Revisit when typescript-eslint supports 7.
- Workspace package names are unscoped (`core`, `providers`, `llm`, `mobile`, `web`) so the `pnpm --filter <name>` commands in CI, BACKLOG and TESTING work as written.
- Root `pnpm test` always collects v8 coverage (the CI form `pnpm test -- --coverage` does not pass the flag through to Vitest).
- The `landing` CI job gates on `apps/web/astro.config.mjs` rather than `apps/web/package.json`, because AAI-001 creates an empty `apps/web` package before the Astro site exists (AAI-039).

## D12. Who builds and who reviews — Decided (Adrien), 2026-12-13

- The nightly coding agent is **JARVIS** (Adrien's Hermes agent, running on ChatGPT OAuth). It follows `AGENTS.md` and the loop in `docs/KICKOFF.md`.
- Claude is the planner and reviewer: it maintains BACKLOG/DECISIONS, reviews `needs-human` PRs and design questions when Adrien asks, and does not write the bulk of the code.
- Repo docs stay vendor-neutral: rules live in `AGENTS.md`; `CLAUDE.md` only points to it.

## D13. Build loop — JARVIS's Night Grinder on a clone — Decided (Adrien), 2026-12-13

Adrien agreed to these points on 2026-12-13; the details are the planner's engineering choices (Proposed).

- **Loop.** The default build loop is JARVIS's Night Grinder (`docs/grinder/README.md`), not the one-issue-per-PR nightly prompt. The grinder works from a clone of this repo and pushes kept rounds to `grind/allergyai` with one PR to `main`; GitHub CI stays the gate for `main`, and D9's merge policy applies to that PR. The runner changes this needs are in `docs/grinder/GRINDER-SPEC.md`.
- **Checks.** The judge grades the approved checks in `docs/grinder/CHECKS.md` (V0 + V1, 23 checks). BACKLOG.md stays the map of how to get there and the source of acceptance criteria that CI enforces.
- **Manifest.** `grind.json`: `kind: web` via the Expo web export, `install`/`test`/`build`/`start`, `static: apps/mobile/dist`, served by a zero-dependency server on `127.0.0.1:$PORT`.
- **Mock backend (Proposed).** The app talks to data through a `Backend` interface in `apps/mobile/src/backend/` with two implementations chosen at build time by `EXPO_PUBLIC_BACKEND`: `supabase` (default, real) and `mock` (in-browser storage per user, demo sign-in code `000000`, a visible "Demo mode" marker, simulated sync that respects `navigator.onLine`). `EXPO_PUBLIC_PROVIDERS=mock` makes weather and place search use recorded fixtures (at least Vienna, Graz, Munich, Berlin, London, New York). The mock is a test double for the grinder preview and offline E2E; it is never shipped: once `eas.json` exists, a test asserts no build profile sets `EXPO_PUBLIC_BACKEND=mock`.
- **Hard safety gates (Proposed).** `pnpm grind:test` runs the safety lock, banned phrases, i18n, docs, lint, typecheck, format and all unit tests, then the golden mock eval, the V0 spike and mock E2E once they exist; any failure blocks the round whatever the judge says. `config/safety-lock.json` pins sha256 hashes of the safety files; the runner separately rejects candidates that touch `grind.json` `protected_paths`.
- **Red-flag contract (Proposed).** AAI-018 must export `detectRedFlags({ symptoms, severity, onset_to_peak_minutes, notes }) → { red_flag, rule_ids }` from `packages/core/src/redflags.ts`, matching keywords in both languages whatever the UI locale and normalising umlauts to `ae/oe/ue/ss`. `fixtures/redflags/contract-cases.json` (23 cases, locked) is run by `scripts/__tests__/redflag-contract.test.ts` from the moment the module exists.
- **Regression guard.** A candidate never replaces the incumbent if it loses any check the incumbent passes in the same judgement (GRINDER-SPEC §3).

## D14. Public demo preview on GitHub Pages — Proposed (agent, 2026-12-15)

- `.github/workflows/preview-pages.yml` builds `pnpm grind:build` (mock backend + mock providers, offline, no secrets) on every push to `main` and on manual dispatch, and deploys `apps/mobile/dist` to https://adrihack07.github.io/AllergyAI/ so Adrien can try each night's features on his phone.
- The base path comes from `PREVIEW_BASE_URL` (read by `apps/mobile/app.config.js` into `experiments.baseUrl`), set only in that workflow; local, E2E and store builds are unchanged.
- The preview is a demo: it shows the visible "Demo mode" marker, holds no real user data (everything stays in the visitor's browser storage), needs no keys, is not a shipped product build and never goes to app stores. This refines D13's "the mock is never shipped": the mock may be published as this public demo preview, nothing else.
- Only this workflow gets `pages: write` and `id-token: write`, on its deploy job. One-time setup by Adrien: repo Settings → Pages → Source "GitHub Actions".

---

## D15. Evidence features — thresholds and trigger ids — Proposed (agent, 2026-12-15)

AAI-025 (`packages/core/src/features.ts`, `FEATURE_VERSION = "features-1"`). Changing any value bumps the feature version.

- **Window**: 90 days before the report date by default.
- **Pollen** candidate when grains/m³ reach: alder 100, birch 100, grass 50, mugwort 50, olive 100, ragweed 20 (rough "high" levels used by European pollen services; only when pollen data is in coverage).
- **Air quality**: European AQI ≥ 60 ("poor" or worse) → `air_quality.aqi_poor`.
- **Weather**: humidity ≥ 80 % (`humidity_high`), ≤ 5 °C (`cold`), ≥ 30 °C (`hot`), wind ≥ 30 km/h (`wind_strong`), precipitation ≥ 1 mm (`rain`).
- **Exposures** become `<category>.<slug(item)>`; `outdoors` maps to `activity`, `cosmetics` to `household`.
- **Confounders** of a candidate = every other candidate present in the same episodes. **Missing data** is listed (never filled in): symptom-free days always until check-ins exist; weather/pollen/air-quality context and location when any episode lacks them; more episodes when n < 3.
- **Notes** pass through as `episode_notes` (≤ 500 chars per episode), as data only.
- **feature_hash** = SHA-256 of canonical JSON (sorted keys, episodes sorted), implemented in pure TypeScript in `packages/core/src/hash.ts`.

---

## D16. Reports on the demo build — rule-based stand-in, real safety engine — Proposed (agent, 2026-12-16)

The demo build (mock backend, D13/D14) has no LLM and no API key, so its Report tab drafts reports on the device with simple counting rules (`apps/mobile/src/features/report/demoReport.ts`): top 3 candidates from the real feature extraction (D15), band from the share of episodes (≥ 60 % moderate, ≥ 40 % low), all text from i18n. The draft then goes through the same `applySafetyRules` as real reports (band clamp by sample size, unknown ids dropped, banned phrases, fallback), and red flags come from the episodes' detector results. Every demo report's first limitation says it was drafted by counting rules, not by the AI model. The Supabase build keeps the "reports aren't available yet" state until AAI-027. Not used for any real user data.

## D17. Symptom-free check-ins — Proposed (agent, 2026-12-16)

AAI-044. A check-in is "I feel fine right now": time, timezone, optional exposures, rounded location and its context, no symptoms. It fills what D15 left open ("symptom-free days always until check-ins exist").

- Check-ins in the observation window set each candidate's `exposure_without_symptom_count` (how many check-ins had that trigger). They never create candidates and never change `sample_size` (which stays the number of episodes).
- `symptom_free_days` stays in `missing_data` until there are at least **3** check-ins in the window (`MIN_CHECK_INS`).
- `FEATURE_VERSION` stays `features-1`: with no check-ins the output is byte-identical (tests assert it), so recorded LLM fixtures keyed by `feature_hash` stay valid. With check-ins, the filled counts and missing data are part of the hashed body.
- The demo build stores check-ins in the browser like episodes; the Supabase table (owner-only RLS, pgTAP) follows in its own PR.

## D18. Token budget — Decided (Adrien), 2026-12-17

Adrien wants the build to be careful with tokens. The rules live in `AGENTS.md` ("Token budget") so every agent reads them.

- One fresh session per issue or PR; no long multi-issue sessions.
- Push the PR and end the session; never wait on CI in-session. The next session merges or fixes.
- Read only the exact files and line ranges needed; never whole docs or large fixtures such as `fixtures/golden/episodes.json`.
- Routine coding on a small or mid-size model at low effort (Sonnet/Haiku or equivalent); the largest model (Opus) only for planning and review.
- JARVIS codes, Claude plans and reviews (restates D12).

## D19. Visual design — "Clear Bloom" — Decided (Adrien), 2026-12-20

Adrien found the placeholder UI poor and wants it to feel like a polished iOS app, but friendlier. After four rounds on a directions canvas he chose "D4 · Clear Bloom, iOS and warm": A's palette (warm stone, white, leaf green `#1E7A52`) with B's friendliness (Fraunces soft serif titles, colourful severity scale, round symptom cards, warm copy), on native iOS structure (large titles, inset grouped lists, floating glass tab bar, SF Pro text).

- The spec is `docs/design/DESIGN-SYSTEM.md` (tokens, components, motion, copy). It replaces the neutral placeholder tokens ("What only Adrien supplies" #11: colours and tone are now supplied; a logo is still open).
- Engineering choices (agent): fonts bundled with `expo-font` (Fraunces, Inter and Nunito for Android/web; system SF Pro and `ui-rounded` on iOS); icons with `react-native-svg`; motion with React Native `Animated` (no animation library); haptics with `expo-haptics`. Light and dark themes from the same token file.
- Safety copy (emergency message, red flags, consent, report limitations) keeps its wording; only neutral copy gets the warmer tone.
- Built by JARVIS (or any agent) from BACKLOG "Milestone Design" (AAI-045 to AAI-054).

## D20. Landing page on the GitHub Pages site — Proposed (agent, 2026-12-20)

- `preview-pages.yml` also builds `apps/web` (Astro, static) with `LANDING_BASE=/AllergyAI/landing` and copies it into the Pages artifact, so the landing page is live at https://adrihack07.github.io/AllergyAI/landing/ (`/landing/en/`, `/landing/de/`). The demo stays at the site root (D14).
- `LANDING_BASE` sets Astro's `base`; internal links use `import.meta.env.BASE_URL`. Every other build keeps base `/`. Canonical, hreflang, sitemap and OG URLs keep pointing at the production `site` until the real domain is chosen (Adrien's call), so the Pages copy is never declared canonical.
- This is a preview host, not the launch host. Moving to a real domain later only changes `site` and drops `LANDING_BASE`.

## D21. Landing page v2 — "One day with AllergyAI" — Decided (Adrien), 2026-12-20

After several rounds on the directions canvas, Adrien chose the board "Landing page · final v2": the Clear Bloom look (D19) told as one day in birch season (07:30 hero to night), with a tilted hero phone, an illustrated little world that changes with the time of day, real-looking pollen grains, a clean map for the environment data, its own statistics section, more CTAs, and seven interactive touches (try-it phone, scrolling day, sign-up meadow, live air for a city, pollen field guide, shake the birch, pollen year slider).

- The spec is `docs/design/LANDING.md` (story, copy EN/DE, visuals, interaction rules), with screenshots in `docs/design/landing/`. Built from BACKLOG "Milestone Landing v2" (AAI-055 to AAI-064).
- Engineering choices (agent): illustrations and app pictures as inline SVG/HTML Astro components (no images except the OG image); interactions as plain Astro `<script>` modules, no framework or animation library, ≤ 25 KB gzipped client JS checked in CI; progressive enhancement (complete with JS off) and `prefers-reduced-motion` respected; no cookies or storage. Lighthouse thresholds (AAI-043) unchanged.
- FAQ and "is / is not" move from the home page to `/faq/` (EN/DE). The emergency (112) strip stays on every page.
- The one-primary-CTA rule (AAI-040) stays: the hero CTA is primary; the repeats are `data-cta="secondary"`.
- Live air for a city (AAI-063) makes the visitor's browser call Open-Meteo after a button press. It is `needs-human` because the privacy policy must name that call before it ships, and it falls under the Open-Meteo commercial-plan item before launch.

## D22. Report endpoint — Decided (agent), 2026-12-21

- `supabase/functions/generate-report/` holds the endpoint as plain TypeScript (`service.ts`, `handler.ts`, `repo.ts`), like `context-snapshot`. The Deno entry file is added when the EU Supabase project exists, because it can't be run or checked before that.
- LLM call, safety engine, banned-phrase retry and fallback are one function, `runReport` in `packages/llm`, shared with the golden eval.
- Caps (D4) are enforced by one locked database function (`reserve_inference`) that books $0.10 per call before it is made. Real cost replaces the booking when usage is known. Calls with no answer (timeout, API error) don't count against the 5 per day.
- Report consent means both `health_data` and `ai_processing` are active.

## D23. Dark theme reaches screens as they are migrated — Proposed (agent, 2026-12-21)

- AAI-045 adds light and dark tokens and `useTheme()`. The old export names (`colors`, `spacing`, `typography`) stay as **light-only** aliases, so the app still looks light in system dark mode.
- Why: the existing components read `colors` once, at stylesheet creation, and several texts and the navigator set no colour of their own. Switching the aliases by system scheme would give half-dark screens with unreadable text.
- Screens follow the system scheme once they use `useTheme()` (AAI-047 onward); AAI-054 checks every route in both schemes.
- AAI-047 (2026-12-21) removed the aliases: every component and screen now reads the theme, so the whole app follows the system scheme.

## D24. Golden eval without an API key — Decided (agent), 2026-12-21

- `pnpm eval:golden --mock` replays a recording from `fixtures/llm/` when one matches the case, and otherwise uses a stub that only restates the evidence record (`scripts/eval/stub-model.ts`). So the CI gate proves the pipeline (features, red flags, safety engine, schema), **not** how well the real model reasons.
- The same cases also run against misbehaving stubs (over-confident, invented trigger, banned phrase); safety assertions must hold.
- Real recordings come from `pnpm eval:golden --live --record` once `GEMINI_API_KEY` exists. Prompt v1 is unchanged.

## D25. LLM provider: Google Gemini — Decided (Adrien), 2026-12-21

Adrien has no budget for an Anthropic key and asked for one of Google's free ones.

- Model `gemini-3.5-flash-lite` (the free tier allows about 500 requests a day; `gemini-3.8-flash` allows only 20 and was slow in the first live test), thinking level low, structured output (JSON Schema), re-validated with zod. Key: `GEMINI_API_KEY`. One function, `createLiveClient`, picks the provider from config, so Anthropic (D3) can be switched back by changing `LLM_CONFIG`.
- **The free tier is for development with made-up data only.** Google's Gemini API terms (read 2026-12-21): free-tier content is used to improve Google's products and may be read by human reviewers, and apps offered to users in the EEA, Switzerland or the UK may only use paid services. So **billing must be switched on before any real user's data is sent** (launch blocker).
- The same terms require users to be 18 or older and forbid use for medical advice or in clinical practice. Both go to the legal review before launch.
- D4 keeps the 5 reports per user per day and the $40 soft stop; costs are estimated at paid list price.
- Consent copy says "an AI provider" and names none (Adrien, 2026-12-22: Google is only for testing). **Before real users, the consent and privacy texts must name the provider actually used** (launch item). No real user has given consent yet, so the consent version stays `v1`.

## D26. Flow v2: four tabs, two-tap logging — Decided (Adrien), 2026-12-22

- After tapping through four prototype rounds, Adrien replaced the five tabs and the logging form. Spec: `docs/design/FLOW-V2.md`. It supersedes the screen and copy parts of D19; colours, type and spacing stay.
- Tabs: Today, History, Analysis, Profile. Logging: pick a face, tap a symptom, saved. No Save button; details are optional and come afterwards. "Fine" stores a symptom-free check-in.
- The scale words change from None/Mild/Moderate/Severe to Fine/A bit/Bad/Awful. The stored values (0 to 3) don't change, and exports keep the number.
- Analysis compares episodes with fine days using counts from code. The confidence rules are in the spec, section 6, and never exceed `moderate`.
- The analysis is paid: the free version doesn't show which trigger goes with the episodes. The split is in the spec, section 6. The emergency message, deletion and the full export are always free.
- Grinder checks C07, C24 and C25 still describe the old Log screen. Changing them needs Adrien's approval, so they get their own `needs-human` PR.

## D27. Marketing engine — Proposed (Claude), 2026-12-22

- Adrien asked for the marketing engine on 2026-12-22, so it is no longer out of scope.
- Channels: sign-up list, search articles, short videos (Instagram, TikTok, YouTube), picture posts, and local press plus printed cards once a year. No paid ads, no cold email (Austrian law requires prior consent).
- `marketing-weekly` opens one ready-to-paste post per week as a GitHub issue, timed by the pollen forecast. A person publishes it.
- Off until the repo variable `MARKETING_LINK` is set, which should wait for the trademark check of the name, the sign-up list (AAI-041) and the legal notice.
- Sign-up list (AAI-041): links in the emails carry the entry id signed with a server secret, so no token is stored. Confirming and unsubscribing need a button press, because mail scanners open links. Unconfirmed addresses are deleted after 7 days, unsubscribed ones at once.
- The forecast is one Open-Meteo request a week on the free tier. It moves to the commercial plan together with the app (D5).
- Videos (2026-12-30, Adrien asked for a fully automated engine: research, content, filming, editing, posting): `marketing-video` makes two a week on a GitHub runner and posts them through Buffer, off until `MARKETING_VIDEO` is set. "Filming" means recording the real app, not a person. Voice, tune and editing run without paid services. Gemini writes scripts only after the hand-written ones, and only facts listed with a source get through. See `docs/marketing/VIDEO.md`.
- Give, give, give, ask (Adrien, 2026-12-31): three videos with a sourced allergy tip, then one about the app. App videos have to say who it is for, what it is and what it shows, and end with a call to action. `MARKETING_STAGE` keeps that call true: follow us, sign up, or App Store.

## D28. First App Store release runs on the phone — Decided (Adrien), 2026-12-22

Adrien chose the on-phone version for the first App Store release. The AI version (accounts, Supabase, report endpoint) follows as an update.

- `EXPO_PUBLIC_BACKEND=local` selects it: entries, check-ins, settings, consent and reports stay on the phone. No sign-in, no server, no AI provider, no photos. `eas.json` sets it for every build profile, and a test forbids the demo backend there.
- It shares the on-device store with the demo (`createMockBackend`), but has no demo label and no sample data, and gets weather, pollen, air quality and city names from Open-Meteo. The phone sends rounded coordinates and the time, or the typed city name.
- Entries logged without a connection get their weather at a later app start.
- Reports use the counting rules of D16 and the same safety engine, and say that no AI was used. Only the `health_data` consent is asked for.
- Later the same day Adrien decided that the trigger analysis is sold behind a paywall, and asked for iOS widgets and usage data with A/B testing in the first release. Those are specified in their own entries. Selling anything ends the use of Open-Meteo's free tier (D5): the commercial plan and a way to keep its key out of the app are needed before launch.

## D32. Iteration machine: usage counts and A/B tests — Proposed (Claude), 2026-12-22

Adrien asked for as much usage data as privacy allows, A/B tests of flows, layout and graphics, and continuous iteration. Rules, sources and the loop: `docs/iteration/README.md`.

- **Opt-in, separate from health consent.** Needed under Austrian law and Apple's rules even for anonymous data.
- **Counts, not people.** The phone sends daily counts from a fixed list. No user, device or install id, no time of day, no health data. Funnels and test results are worked out on the phone.
- **Our own small collector** in the EU Supabase project (D2) instead of an analytics service: no third-party SDK (AGENTS.md rule stays), no new contract, free tier. Reconsider PostHog EU only if counts turn out to be too coarse.
- **The first App Store release** stays on-phone for entries. With a yes, these counts are the only thing sent to us. Without `EXPO_PUBLIC_USAGE_URL` the feature is off and the question isn't shown.
- **Tests are judged once**, at a planned size, with a guardrail. Under 200 new users in 8 weeks there are no A/B tests, only the weakest funnel step.
- **The loop ends in one GitHub issue a week.** The repository is public, so issues show percentages, never totals.

## D40. Paywall — Decided (Adrien), 2026-12-22; prices decided 2026-12-23

- **Adrien:** the analysis is paid, the free app must not give the answer away, and the paywall is built now.
- **Paid ("Premium"):** Possible triggers and their detail page, pollen against episodes, the pollen type on entries, the full report. **Always free:** logging, history, weekly episode counts, the emergency message, consent, export (complete, pollen types included) and deletion.
- **Wording:** Premium sells "possible triggers", never the answer to what someone is allergic to. The paywall says that the result can be "not enough evidence", and the locked card says when there are too few entries to compare.
- **How (agent):** App Store subscription through StoreKit 2 with `expo-iap`, no server and no purchase service. Apple's signed record on the phone is the only source for subscriptions and unused reports; the app stores neither. Code: `apps/mobile/src/premium/`. Product ids and the preselected plan are in `config.ts`; prices and the trial are set in App Store Connect and read from there.
- **Prices (Adrien, 2026-12-23):** EUR 5 for one report, or a subscription with unlimited reports and all of Premium at EUR 5 a month or EUR 30 a year. No free trial. The demo shows the same prices.
- **Single report (agent):** covers all entries so far, is saved on the phone and stays readable without a subscription; a report with newer entries is a new purchase and replaces it. It is a consumable, so Apple can't restore it on another phone, and the paywall says so. It is sold only from 3 entries with symptoms and 3 fine days, because before that it could only say "not enough evidence". The purchase is finished in StoreKit only after the report is saved, so a crash or "Delete everything" in between doesn't lose it.
- **Apple's rules built in:** the billed amount is the most prominent price and is in the button, no trial switch, renewal terms, restore and terms link on the same screen (guidelines 3.1.1, 3.1.2).
- **Before release:** set the website in `apps/mobile/src/legal/site.json` (privacy policy link); a commercial Open-Meteo plan, because its free tier excludes apps with subscriptions; test a purchase on a real iPhone in Apple's sandbox.
- Android has no purchases yet: it shows the locked state without a way to buy.

## D41. iPhone widget — Decided (Adrien: widgets in the MVP; agent: the details), 2026-12-22

- One widget in three sizes. Medium logs without opening the app: face, then symptom, saved. Small and the round Lock Screen one open Today.
- "Awful" and "Other" open the logging popup in the app, because red flags are checked only there. The widget never offers a red-flag symptom.
- The widget shows no past entries, no places and no possible triggers, so it gives away nothing the paywall sells, and nothing about health on the Lock Screen.
- Built with `expo-widgets`. The app stores what was tapped when it is next opened or brought to the front, with the time of the tap. Before consent the widget only opens the app; what waits there is dropped when consent is withdrawn.
- Logging inside the widget needs iOS 17. On iOS 16 a tap opens the app.
- Android and the web have no widget.

## D60. Hosted backend and weather function (AAI-140) — Decided (Adrien: restore and deploy; the rest agent), 2026-12-24

- **Project:** Supabase "AllergyAI (new)", ref `ijpbphtgjmeofvrmhhww`, Frankfurt, free plan. It held one empty table from an earlier attempt (`symptom_logs`), which stays untouched. All migrations up to `20261224115000`, plus the sign-up and usage tables of PRs 145 and 177, are applied.
- **Why a function:** the paywall ends the use of Open-Meteo's free tier (D5) and the key must not be in the app. `supabase/functions/weather` adds `OPEN_METEO_API_KEY`. Until that secret is set it uses the free endpoints, which is for development only.
- **Open but limited:** there is no sign-in, so it takes only rounded coordinates with a time in the last 90 days, or a city name. 300 requests an hour per network address, 14,000 calls to Open-Meteo a day, plus 1,000 requests for more than two weeks of whole days, which Open-Meteo counts as several calls each. Together that stays under 1,000,000 a month. The app's burst after being offline is 20.
- **Privacy:** requests are POSTs, because Supabase logs addresses of requests but not their bodies. Coordinates are kept only as a place-and-hour cache for 1 hour. The network address is kept only as a keyed hash that changes every hour. An hourly job deletes both, so nothing is older than 2 hours. The app sends the hour, not the minute.
- **Region:** Supabase runs functions near the caller unless told otherwise, so the address carries `forceFunctionRegion=eu-central-1`.
- **Plan:** the Forecast API covers 90 days, so Open-Meteo's Archive API, which its pricing page ties to a dearer plan, isn't needed. Older entries get no weather.
- **Before launch:** the free Supabase plan pauses a project after a week with little use. A paused project means no weather in the app, so the paid plan is needed when the app is released.

## D52. 200% text: the emergency message scrolls with the popup on short screens (AAI-035) — Proposed (agent, 2026-12-24)

- A pinned emergency message filled the whole logging popup at 200% text: the 112 button and the close button could not be reached. When the window height divided by the text size is under 600, the message, the title and the content now scroll as one, message first and on screen. Otherwise it stays pinned as before.
- On web, 200% browser zoom stands in for 200% text size. Dynamic Type on a real iPhone is still untested.

## D50. Episode photos: storage and metadata — Proposed (agent, 2026-12-24)

AAI-021 without a screen: the first release has no photos (D28) and FLOW-V2 has no place for one; where the button goes is Adrien's design call.

- Metadata is removed by an allow-list of JPEG segments in `packages/core`, not by re-encoding, so no native module is needed. ICC colour profiles go too.
- Rotation lives in EXIF, so the orientation is kept in the object name and the screen that shows a photo rotates it.
- Uploading needs the `health_data` and `photo_storage` consents. Reading and deleting don't.

## D51. The web export holds no screen content — Proposed (agent, 2026-12-24)

The pre-rendered pages are English and know nothing about what is stored, so German readers saw English first and React threw hydration error #418. The export and the browser's first render are now empty, and the app renders right after, which it needs JavaScript for anyway. Profile pages get their own exported files. iOS and Android are unaffected.

## D61. How the on-phone analysis judges a possible trigger (AAI-150 to AAI-152) — Proposed (agent, 2026-12-24)

Measured with simulated diaries (`pnpm sim:triggers`, `scripts/trigger-sim/README.md`), the counting rules of FLOW-V2.md §6 named at least one wrong trigger in about three of four diaries after twelve weeks, and in about nine of ten when nothing the app can see was behind the symptoms.

- **The counting rules stay as an upper limit.** A second step can only lower a band: `low` needs a chance of coincidence of at most 10 %, `moderate` at most 1 %, both corrected for the number of factors looked at. These limits are engineering choices, not clinical ones.
- **Overlap:** a factor that adds nothing once another one is held fixed is not named. Two that can't be told apart stay at `low`.
- **Pollen counts as a level,** not only above or below "high". Neighbouring days count for less, because a season and a bad week both last.
- **Days, not hours.** Entries are judged by the average or the highest value of their day. By the hour, cold and damp mornings looked like triggers.
- **Air at home for 90 days** is fetched when the paid analysis opens (rounded home location, same source) and kept on the phone. With fewer than 8 fine days, days without an entry are compared with too, and the screen says so.
- **"Around you"** is asked after saving, on good and bad days alike, with "None of these". An empty list alone means unknown, for episodes too.
- **A single report is sold from 8 episodes and 5 fine days** (was 3 and 3), because below that it almost never has anything to say.
- The on-phone report uses the same judgement as the Analysis screen. The evidence for the AI model (`extractFeatures`) is unchanged.

## D62. First run and daily reminder — Decided (Adrien approved the screens, 2026-12-25; the rest agent)

- Only 16.4 % of people in one allergy-diary study were still recording after 14 days ([PMC7105930](https://pmc.ncbi.nlm.nih.gov/articles/PMC7105930/)), and the analysis needs both bad and fine days. Hence a reminder, visible progress, and filling in a missed fine day.
- **Local notifications only** (`expo-notifications` with `enableRemoteNotifications: false`, so the app has no push entitlement). Push notifications stay out of scope.
- Each of the next 14 days is planned as its own notification instead of one that repeats: a repeating one could not skip a day that already has an entry, and would nag for ever. The plan is renewed whenever the app opens, comes to the front or leaves it, so logging code knows nothing about it.
- The setting belongs to the phone (`allergyai.reminder.v1`), not to the profile. It is in the export and goes with "Delete everything". Withdrawing health consent removes all planned reminders.
- Known gap: a widget entry reaches the app only when it is next opened (D41), so on a day logged only in the widget the reminder still comes.
- No streaks: a day without an entry must not feel like a failure, and pressure would invite made-up entries.
- Home is asked in the first run, after consent, because without it fine days have no weather and pollen can't be compared.

## D63. What the person adds to the analysis (AAI-170) — Medicine: decided (Adrien, 2026-12-25); the rest proposed (agent)

Adrien asked for a more accurate analysis with more flowing into it. Tested on simulated diaries first (`scripts/trigger-sim/README.md`).

- **How bad it was counts** for pollen: a mild day weighs 0.7, an awful one 1.3.
- **Pollen of three days:** each pollen type is read both ways, that day alone or averaged with the two days before, and the better fit is used.
- **"A cold"** leaves the day out, good or bad.
- **"Allergy medicine"** is yes or no: no names, no doses, no advice. A fine day with it is left out, because medicine hides symptoms; a bad day still counts.
- **Known allergies** (Profile, optional) get four times the chance budget. They still have to fit the entries. The list stays on the phone, is part of the export and is deleted with everything else.
- The detail page says when days were left out and when less proof was needed.

## What only Adrien supplies

The agent can build everything up to these items and will label dependent issues `blocked` until they exist.

| # | Item | Needed for | When |
|---|------|-----------|------|
| 1 | **GitHub repository** (private), with a GitHub token for the coding agent (see docs/KICKOFF.md) and branch protection on `main` | Everything | Before the first run |
| 2 | **This kit committed** to the repo root (AGENTS.md, DECISIONS.md, BACKLOG.md, TESTING.md, config/, schemas/, fixtures/, .github/) | Everything | Before the first run |
| 3 | **Google AI Studio API key** (free; D25), stored as GitHub secret `GEMINI_API_KEY` (for `eval-live`) and later as a Supabase secret. Billing must be on before real users | AAI-011, AAI-028 live eval, deployed inference | V0 |
| 4 | **Supabase cloud project** in EU (Frankfurt): project ref, anon key, service-role key as GitHub secrets `SUPABASE_PROJECT_REF`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` | Deploying migrations/functions (local dev works without it) | V1 |
| 5 | **Expo account** + `EXPO_TOKEN` secret; Apple Developer ($99/yr) and Google Play ($25 once) accounts for store builds | AAI-038 pilot builds | V3 |
| 6 | **Domain** + DNS access | Landing page, email sending | Landing |
| 7 | **Hosting account** (Cloudflare Pages or Vercel) + deploy token secret | Landing deploy | Landing |
| 8 | **Email sender** (Resend account or SMTP) + verified domain | Magic links in production, waitlist double opt-in | V1 / Landing |
| 9 | **Open-Meteo commercial plan** + `OPEN_METEO_API_KEY` | Any commercial launch | Before launch |
| 10 | **Legal sign-off**: privacy policy, terms, Impressum (Austrian/German law requires one), consent text, MDR intended-purpose wording | Public launch, store submission | Before launch |
| 11 | **Brand inputs** (optional): logo. Colours and tone were supplied on 2026-12-20 (D19, `docs/design/DESIGN-SYSTEM.md`) | Landing polish, app icon | Any time |
| 12 | Answers to any `needs-human` PRs | Merging safety-critical changes | Ongoing |
