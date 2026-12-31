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

## 2026-12-17 — token budget rules (Claude, planner)

- Added the "Token budget" section to `AGENTS.md` and recorded it as DECISIONS D18 (Adrien's call): one session per issue/PR, push then end without waiting on CI, read only the files needed, small models for routine coding, Opus only for planning and review.
- The scheduled nightly task stays paused (Adrien's choice); nothing was rescheduled.

## 2026-12-20 — unblock the waiting PRs (Claude)

Adrien saw only "Close pull request" on #50: main had moved on and branch protection requires branches to be up to date (strict) with the 8 checks green. All three waiting PRs were brought up to date with main; none merged, because all three carry `needs-human`.

- #61 (CI pins Supabase CLI): was behind main only, no conflicts. Updated.
- #50 (GitHub Pages demo, D14): DECISIONS.md conflicted with D15 from main; kept both entries. Updated.
- #70 (AAI-013 consent): conflicted in the tab layout, Report, Settings and Button after AAI-029/030/031 landed. Kept main's new features and the consent gate (tab bar icons inside `ConsentGate`, Report asks for AI consent first, Settings shows consent then export/wipe). Report tests now sign in and grant consent. Mobile tests 135/135, typecheck, lint, format and phrases pass locally.

**Needs Adrien:** once checks are green, press Merge on #61, #50 (then Settings → Pages → Source "GitHub Actions") and #70 (after reading the consent wording). If main moves again before that, use "Update branch" on the PR first.

## 2026-12-20 — visual redesign spec (Claude, planner)

- Adrien reviewed directions on a design canvas and chose "D4 · Clear Bloom, iOS and warm". Recorded as DECISIONS D19; spec in `docs/design/DESIGN-SYSTEM.md`.
- Added BACKLOG "Milestone Design" (AAI-045 to AAI-054) for JARVIS or any agent, and proposed grinder checks C24–C27 in `docs/grinder/CHECKS.md`.

**Needs Adrien:** merge the PR (it is labelled `needs-human` because it adds grinder checks); merging approves C24–C27.

## 2026-12-20 — landing page v2 spec (Claude, planner)

- Adrien reviewed eight landing mockups on the design canvas and chose "Landing page · final v2" with seven interactive ideas. Recorded as DECISIONS D21; spec in `docs/design/LANDING.md`, screenshots in `docs/design/landing/`.
- Added BACKLOG "Milestone Landing v2" (AAI-055 to AAI-064) for JARVIS or any agent. AAI-063 (live air for a city) is `needs-human` (privacy policy line, Open-Meteo plan); AAI-064 (sign-up meadow) waits on AAI-041.

**Needs Adrien:** merge the PR after a look.

## 2026-12-21 — AI report (Claude)

- Merged: AAI-027 report endpoint (#124), AAI-028 golden eval (#126), AAI-032 server export (#127). AAI-029 already works on the demo build.
- Waiting on Adrien: #129 switches the report to Google Gemini (D25). Needs a free AI Studio key as GitHub secret `GEMINI_API_KEY`, then a merge; steps are in the PR.
- **Money/legal, before launch:** the Gemini free tier may use inputs for training and is not allowed for apps offered to EEA users. Turn billing on before any real health data is sent. The consent text names no AI provider while Google is only for testing; name the real one in the consent and privacy texts before launch. Google's terms also require users to be 18+ and forbid medical-advice use; include both in the legal review.
- Not done yet: AAI-033 server account deletion (written, goes in after #129); the demo "Delete everything" lands on the consent screen without its confirmation (`e2e-mock/delete.spec.ts` fails on main); the app still calls no server endpoint for reports (needs the hosted Supabase project and the Deno entry files).
## 2026-12-21 — Milestone Design, AAI-045 to AAI-054 (Claude)

- Delivered in PRs #125, #128, #130-#136 and the AAI-054 PR. Audit overrides added for plist and parse5.
- Screenshots, `docs/screenshots/design-v1/<name>-{light,dark}.png`: about-analysis, consent, edit, episode, log, not-found, onboarding, report, report-intro, settings, sign-in, timeline, trends. Regenerate with `node scripts/screenshot-design.mjs` (also runs axe on each).
- Fixed (AAI-033): after "Delete everything" the confirmation now shows on the consent screen; `delete.spec.ts` gives consent again before reopening health screens.
- Open: the pollen note is only in the mock build; no save-label morph or severity ring spring; the 200% tab label fix is not checked on a device; Dynamic Type and the native splash are untested.

## 2026-12-22 — marketing engine (Claude)

- Added `docs/marketing/` (12 posts with images, 4 sign-up emails, DE and EN), the weekly post picker and the `marketing-weekly` workflow. Proposed as DECISIONS D27.
- Added the sign-up list (AAI-041: table, service, emails, confirm and unsubscribe pages; not deployed) and two articles as website pages. The posts and emails match the first release: iPhone, entries on the phone, no AI report, paid analysis, two-tap logging.
- Not checked: the live pollen request from the workflow (Open-Meteo is unreachable from Claude's container; tests use a stand-in response).

**Needs Adrien:** review the copy and merge the PR. The engine stays off until `MARKETING_LINK` is set, after the trademark check, the sign-up list and legal notice are live.

## 2026-12-22 — App Store groundwork (Claude)

- AAI-038 part 1 (#146): phone storage, location, city search, export, delete, iOS configuration, EAS profiles, `docs/APP-STORE.md`.
- AAI-090: on-phone release mode (DECISIONS D28, Adrien's choice).
- Open: the app has not been compiled for iOS yet. GitHub's Mac runners had no capacity on the first try.

**Needs Adrien:** the steps in "App Store: what only Adrien can do" (project thread), starting with the medical-device question.

## 2026-12-22 — AI report, continued (Claude)

- Merged: #129 (report on Google Gemini for testing; live eval passed: safety 100%, reasoning 88.9%). AAI-033 server account deletion follows this entry.
- Follow-ups: the live model leaves out some missing-information items (G06, G09) and counterevidence (G16). Photo storage cleanup on account deletion waits for AAI-021.
- Not built: the Deno entry files and the app calling the report, export and delete endpoints. Both need the hosted Supabase project.

## 2026-12-22 — iPhone widget, AAI-120 (Claude)

- Compiled on a GitHub Mac on 22 Dec: the extension is in the app, and the app hands it its content and faces. Nobody has seen or tapped it on a Home Screen yet; that needs a real iPhone.
- Known: the widget gallery shows its name and description in English only.

## 2026-12-22 — landing page v2, AAI-055 to AAI-062 (Claude)

- Merged: PR 148 (the page, questions page, English and German) and PR 153 (try-it phone, moving sky, pollen guide, birch, pollen year). Live at https://adrihack07.github.io/AllergyAI/landing/.
- The app name and domain are one edit each in `apps/web/src/site.json`.
- Sign-up form (part of AAI-041): built, off. It appears once `PUBLIC_WAITLIST_URL` and `PUBLIC_PRIVACY_PATH` are set in the build.
- Not built: AAI-063 (live air for a city) needs the privacy policy and the Open-Meteo plan; AAI-064 (sign-up meadow) needs the live sign-up list.
- Local only: `pnpm --filter web e2e`. Running it in CI needs a change to `.github/**`.

**Needs Adrien:** the consent sentence next to the sign-up form; v2 or v3 for the hero.

## 2026-12-22 — Flow v2, AAI-070 to AAI-074 (Claude)

- Merged: spec with the free/paid split (#144), logging popup and Today (#150), four tabs (#155), History (#156), Analysis behind the paywall (#157), Profile as a short list (this PR).
- Screenshots: `docs/screenshots/flow-v2/`, regenerate with `node scripts/screenshot-flow.mjs` (also runs axe on each state).
- Fine days say nothing about exposures yet, so logged exposures (outdoors, pets) stay at "Not enough evidence". Asking for them after "Fine" would fix that, at the cost of a slower tap.
- Open, needs Adrien: grinder checks C07, C24 and C25 still describe the old screens; the "Trouble breathing or swelling?" button in the popup is red-flag copy. Both come in one `needs-human` PR.

## 2026-12-24 — weekly run, 00:23 Vienna (Claude)

**Merged**
- #163 AAI-024: Analysis, the trigger page and the report credit the weather and pollen source (it was only in History).
- #164 AAI-015: unrounded coordinates are now a type error for providers and storage. A saved home at some rounded values (such as 0.07) was refused; fixed.
- #168 AAI-073: an entry logged in a zone ahead of the phone's can be opened in History again.
- #166 AAI-037 (part): `pnpm e2e` walks the account version against a real local Supabase in CI.
- #170 AAI-018 (also completes AAI-017 and AAI-019): the emergency banner shows only the locked text; edit and delete proven down to the database rows.
- #171 AAI-090: `pnpm e2e` also walks the on-phone release build, with Open-Meteo answered from fixtures. Alone: `pnpm e2e:local`.
- #167 AAI-021 (part): photo metadata removal, private bucket, deletion with the entry and the account. No screen.
- #165 AAI-044: check-ins proven in the export and in account deletion. #162: History tests no longer fail around midnight.
- #173 AAI-090: the web app no longer throws a page error when it opens in German or on a Profile page.
- Audited as complete, closed with this entry: AAI-020, AAI-030.

**Waiting for Adrien**
- #169 AAI-035: at double text size the emergency message covered the 112 and close buttons in the logging popup. Fixed there; `needs-human` because it changes how that message scrolls.
- Older `needs-human` PRs: #91, #97, #145, #151, #154, #159, #160. #149 is unlabelled, but its thread asked Adrien first, so this run left it alone.

**Blocked**
- AAI-023, AAI-029, AAI-033 and AAI-037 (rest): the endpoints' Deno entry files and the app calling them need the hosted Supabase project in Frankfurt.
- AAI-021 (rest): Flow v2 has no place for a photo, and the first release has none (D28). Add photos to the export before any screen offers them.
- AAI-041, AAI-064: sign-up form (#154), domain and email sender.

**Open**
- Dynamic Type, purchases and native storage are still untested on a real iPhone.

**Needs Adrien** (new): a look at #169.

## 2026-12-24 (daytime) — App Store material

- #151 AAI-038: GitHub compiles the iOS app and opens it in a simulator when the native setup changes (merged after Adrien's yes).
- AAI-038: store texts, product names and review notes in `store/`, uploaded with `eas metadata:push` from `apps/mobile/store.config.js`; screenshots with `pnpm store:screenshots`.

**Needs Adrien**: approve the store texts and screenshots; the steps in `docs/APP-STORE.md`.

## 2026-12-25 — Iteration machine

- #149, #177 (AAI-110 to AAI-112): plan, counting and test logic, and the collector, which runs on the hosted project in Frankfurt. The app doesn't send to it yet.
- AAI-113, AAI-114, AAI-116: counting in the app and the usage question. Off in store builds until `EXPO_PUBLIC_USAGE_URL` is set in `eas.json`.
- AAI-115: the weekly readout opens at most one `iteration` issue. Off until the repository variable `USAGE_URL` is set. CI now keeps Supabase's ports free (the `db` job had failed twice on a taken port).

**Needs Adrien**: the wording of the usage question; then the readout token and the go-ahead to switch counting on, once the privacy policy covers it.

## 2026-12-24 (day): bug hunt on the on-phone version

**PR 178 (AAI-090)**
- Entries are stored first and the weather is looked up after, so a slow or missing connection loses nothing.
- "Fine" on a new day no longer replaces yesterday's check-in; edits keep the exact time and the weather; export and delete stay reachable after consent is withdrawn.
- Apple's date picker, durations in hours, dates and clock as the phone is set, popups that slide out, a city search that says when it is offline, room for very large text.
- Compiled and opened in the iPhone simulator (`ios-simulator` workflow). Not yet tried on a real iPhone: keyboard in popups, haptics, real text sizes.

## 2026-12-25 — First run and reminder

- #174 AAI-090: every start opens Today; it used to open Welcome.
- #183 AAI-180 to AAI-182: home and reminder time after consent, a daily reminder planned on the phone (D62), progress to the first comparison, and "I felt fine" for missed days. Adrien approved the screens.

**Open**: the reminder on a real iPhone.

## 2026-12-30 — Second bug hunt

**AAI-183**
- An edit made from the card on Today was undone by the next tap on "What else was there today?". Fixed, with a test.
- What was around on a fine day now shows in History, and moves over when a symptom corrects "Fine".
- With Premium, History and Analysis waited for the weather service before showing an entry or a delete. They now show at once.
- Tapping the daily reminder opens Today. Export files carry the person's own date.
- German wording: "Eintrag" instead of "Episode" in logging and History, and smoother sentences. Consent, emergency and legal texts are untouched.

## 2026-12-30 (night): design changes from the app comparison

- AAI-190: Analysis opens with the answer, warm colours for symptoms, one clear button on "Where's home?", a new welcome title.
- AAI-191: a sample analysis with made-up entries, one tap from Welcome.
- AAI-192: the first five days, with a look back that names no trigger.

## 2026-12-30 — Video machine (Claude)

- Adrien asked for a fully automated marketing engine: research, content, filming, editing, posting. Built in PR 145: `scripts/marketing/video/`, workflow `marketing-video`, eight German scripts, `docs/marketing/VIDEO.md`. Off until the repo variable `MARKETING_VIDEO` is set.
- Not yet tried for real: posting through Buffer and writing with Gemini. Both need a key.

**Needs Adrien:** Buffer, Instagram, TikTok and YouTube accounts, and the tone of the videos.

## 2026-12-31: Videos that help first (Claude)

- Adrien's feedback on the first videos: unclear what the app does and who it is for, no call to action, and more free helpful content. Three tip videos now come before each app video, the checks enforce the rest, and 12 new scripts replace the first eight (PR 145).

## 2026-12-31: store screenshots for the new design

- All 12 App Store screenshots redrawn after #193 (warm faces, answer-first Analysis). The script now skips the setup questions that came with #183; without that it stopped.
- The listing texts still match the app. The privacy label says what the paid analysis sends since #184.

## 2026-12-31 — weekly run, 00:23 Vienna (Claude)

**Merged by this run**: nothing but this entry. #192 and #193 were merged by their own threads.

**Waiting for Adrien** (one stack for the account version, all checks run in CI; merge in this order)
- #194 AAI-023: an entry gets its weather from the server (`context-snapshot`).
- #198 AAI-029: the AI report is made and shown in the account version (`generate-report`).
- #199 AAI-032, AAI-033, AAI-037: export and account deletion (`export-data`, `delete-account`); `pnpm e2e` now walks the whole journey, from sign-in to deletion.
- #200 AAI-044: "I felt fine" days are stored in the account. Not `needs-human` itself, but it builds on #199. Exports read all rows, not only the first 1000.
- `needs-human` because the four functions check the sign-in token themselves (`verify_jwt = false`), like `weather`.
- Older: #91, #145, #175, #189.

Nothing was deployed. The first App Store release (on the phone, D28) and the demo behave as before.

**Before the account version ships**
- `supabase db push`, deploy the four functions, set `GEMINI_API_KEY` on a paid Google plan (D25).
- The server doesn't check that a report was paid for; only the app does (D40). Build that check first.
- The Privacy page still says that export and deletion "will be added here" (consent-related copy, so left alone).
- A new check-in alone doesn't turn "Generate again" back on. Photos are not in the export.

**Blocked**
- AAI-021 (rest): where a photo goes in the logging popup is a design choice.
- AAI-041, AAI-063, AAI-064: legal texts, domain, email sender, Open-Meteo plan.
- AAI-131: App Store Connect account.

**Open**: the nightly live AI check failed on 26, 29 and 30 December (on the 30th: missing information in G06 and G09, counterevidence in G16, three calls unanswered; the other two weren't read). #189 rewrites the prompt.

**Needs Adrien** (new): a yes to the stack above.
