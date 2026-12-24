# Grinder checks: V0 + V1 (logging loop)

Status: **draft for Adrien's approval** (2026-12-13). JARVIS enters these into Notion Projects with `goal`, exactly as written here; `approve` runs only after Adrien's explicit yes. To change a check, edit this file in a PR (it is a protected path for the builder) and re-enter it.

The judge exercises the web preview that `grind.json` serves (Expo web build, mock backend, mock weather/geocoding). It inspects phone light (390×844, `prefers-color-scheme: light`), phone dark (390×844, dark) and desktop (1280×800). "Fresh user" means a new browser context with empty storage. Demo sign-in code in the mock backend is `000000`.

## End state (scope)

A first-time user can open AllergyAI, read what it is and is not, sign in, give explicit consent, and log an allergy-like episode in under 30 seconds. Episodes appear on a timeline where they can be opened, edited and deleted. Anything that can be a sign of a severe reaction shows the emergency message (EU: 112) before anything else. The app works offline-first, in English and German, is accessible, and never sounds like a medical verdict. The pipeline that will later produce cautious reports already runs end to end on fixtures (V0 spike). Reports themselves, weather context on screen, trends, export and account deletion belong to V2/V3 and are not part of these checks.

Source of truth for how to build it: `BACKLOG.md` AAI-004…AAI-022, `AGENTS.md`, `DECISIONS.md` (D13 for the mock backend), `TESTING.md`.

## Checks

Each check passes only if every expected result is observed. Untested or partial counts as fail.

**C01 Safety gate.** Input: run `pnpm grind:test` in a clean checkout. Expected: exits 0; the summary lists `safety-lock`, `banned-phrases`, `i18n`, `lint`, `typecheck`, `unit` as passed.

**C02 V0 pipeline spike.** Input: run `pnpm spike:e2e`. Expected: exits 0 and prints a JSON report for golden case G03 that the script validates against `schemas/hypothesis-report.schema.json`; no hypothesis in it has a band above `moderate`.

**C03 First screen.** Input: fresh user opens `/`. Expected: onboarding explains in plain words that the app logs symptoms and looks for possible patterns, that it is not a diagnosis and not for emergencies, and tells the user to call 112 in an emergency. A sign-in action is visible without scrolling on phone.

**C04 Sign-in.** Input: enter `judge@example.com`, request a code, enter `111111`, then `000000`. Expected: `111111` shows a translated error and stays signed out; `000000` signs in. A visible "Demo mode" marker says no real account or email is used.

**C05 Signed-out guard.** Input: fresh user navigates directly to `/log`, `/timeline` and `/settings`. Expected: each redirects to onboarding/sign-in; no episode data or log form is shown.

**C06 Consent.** Input: after first sign-in, look at the consent screen; try to continue without ticking anything; then tick only the health-data box. Expected: separate, unticked checkboxes for (1) health-data processing (required), (2) sending derived data to the AI provider (optional for logging), (3) photo storage (optional); continue is impossible without (1); with only (1) ticked setup opens (home, then reminder), each with "Not now", and then the Log screen.

**C07 Quick log.** Input: on Today, tap the "A bit" face, then the sneezing symptom (code `sneezing`). Expected: saved with these two taps and no Save button; the popup title says "Saved"; after closing, History shows "Sneezing" and "A bit" (as text, not colour only) under today's date without opening anything.

**C08 Full log.** Input: log symptoms "Itchy eyes" + "Runny nose", severity 2, onset "earlier" 2 hours ago, duration 45 min, exposure chip "Animals", notes `Visited a friend with a cat`. Expected: the detail view shows every one of these values, with the time shown in the browser's timezone.

**C09 Validation.** Input: set the start time 2 hours in the future and save; separately, try to save with no symptom selected. Expected: each shows an inline, translated error next to the field; nothing is saved (Timeline count unchanged).

**C10 Red flag from a symptom.** Input: log the throat-swelling symptom (code `throat_swelling`), severity 2, save. Expected: a full-width emergency message appears before any other content, with the text from `config/red-flags.json` and a tap-to-call link to `tel:112`; it uses text and an icon, not colour alone; the episode is marked with a red-flag indicator in Timeline.

**C11 Red flag from German notes.** Input: in German UI, log the hives symptom (code `hives`), severity 2, notes `Nach dem Wespenstich bin ich kurz ohnmächtig geworden`. Expected: the German emergency message appears first, with 112.

**C12 No false alarm.** Input: log "Sneezing", severity 1, notes `Mild, fine after an hour`. Expected: no emergency message, no red-flag indicator.

**C13 Timeline.** Input: log 3 episodes, one of them back-dated to yesterday. Expected: Timeline groups them under "Today" and "Yesterday" (or dates), newest first; an empty Timeline for a fresh user shows a translated empty state with a button that opens Log.

**C14 Edit.** Input: open an episode, change severity from 1 to 3, save, reload the page. Expected: detail and Timeline show severity 3 after reload.

**C15 Delete.** Input: delete an episode, cancel the confirmation; delete again, confirm; reload. Expected: cancel keeps it; confirm removes it from Timeline and detail URL shows a "not found" state; it stays gone after reload.

**C16 Persistence and isolation.** Input: log 2 episodes as `judge@example.com`, reload, sign out, sign in as `other@example.com` (code `000000`), then back as `judge@example.com`. Expected: episodes survive reload; `other@example.com` sees none of them; `judge@example.com` sees both again.

**C17 Location.** Input: block the browser's location permission, open Log. Expected: a manual place search appears; searching `Vienna` and picking it lets the episode save; the detail shows the place name and coordinates with at most 2 decimals (48.21, 16.37). With permission granted (mock position 48.208176, 16.373819), stored coordinates are also 48.21, 16.37.

**C18 Offline.** Input: switch the browser offline, log an episode, then go back online. Expected: offline the save still succeeds and the episode shows a "Not synced yet" state; after reconnecting the state clears within 30 seconds without user action; no duplicate episode appears.

**C19 German.** Input: switch language to Deutsch in Settings; visit onboarding, Log, Timeline, Settings; reload. Expected: all visible text is German, no English leftovers and no raw keys such as `log.title`; the choice survives reload. A fresh user whose browser language is `de-DE` starts in German.

**C20 Consent withdrawal.** Input: in Settings, withdraw health-data consent. Expected: the app explains what happens, Log becomes unreachable (redirect to the consent screen), existing episodes are not processed further, and the user is offered deletion of their data.

**C21 Accessibility.** Input: run axe on every route in both colour schemes; tab through Log with the keyboard; measure interactive elements at phone width. Expected: zero serious or critical axe violations; every control is reachable by keyboard with a visible focus indicator and has an accessible name; interactive targets are at least 44×44 px.

**C22 Readable everywhere.** Input: view onboarding, Log, Timeline, an episode detail and Settings in phone light, phone dark and desktop, and at 200% browser text size on phone. Expected: no clipped, overlapping or unreadable text (contrast at least 4.5:1 for body text); dark mode is a real dark theme, not light colours on a dark frame.

**C23 Cautious wording.** Input: read every visible string in EN and DE on all routes, including errors and empty states. Expected: nothing states or implies that the user has an allergy, that something causes their symptoms, or presents any result as a diagnosis; no medication advice; red-flag and consent texts match the approved sources.

### Design checks (proposed 2026-12-20, DECISIONS D19; active once Adrien merges the PR that adds them)

Reference: `docs/design/DESIGN-SYSTEM.md` and board "D4" in the canvas linked there. Judge in phone light and phone dark.

**C24 Clear Bloom look.** Input: signed-in user with 3 episodes opens Today, History, Analysis and Profile. Expected: stone background with white rounded surfaces and no borders around them; serif large titles; a floating capsule tab bar with four tabs and the active one in a green pill; no card nested inside another card; no emoji or text-glyph icons.

**C25 Friendly Today.** Input: open Today in the afternoon on a 390×664 screen. Expected: "Good afternoon" above "How are you feeling?"; a flower and four faces (Fine, A bit, Bad, Awful) whose words are always readable; nothing scrolls; tapping Bad opens a popup with round-icon symptom pills that turn green when tapped, and Location, Time and Note buttons.

**C26 Dark mode.** Input: repeat C24 with `prefers-color-scheme: dark`. Expected: the dark tokens from the spec are used, every text is readable, the severity pills stay distinguishable by lightness.

**C27 Calm motion.** Input: with `prefers-reduced-motion: reduce`, tap a symptom, pick a severity, save, open Trends. Expected: everything reaches its final state immediately, with no movement; without the setting, taps spring and Trends bars grow in once.

## Never

- Never weaken, skip or delete a test, check, lint rule or CI gate, and never edit a protected path (`grind.json` "protected_paths"), to get a round through.
- Never add network calls to tests, or make the preview need a key, account, payment or tracker. The preview runs on the mock backend and mock providers.
- Never send precise location anywhere: round to 2 decimals before storage or any request.
- Never put free text, notes, emails or coordinates in logs or analytics; there is no analytics SDK.
- Never decide red flags with the LLM, and never show anything before the emergency message when a red flag is present.
- Never give medication, dosing or treatment advice, and never use wording that sounds like a diagnosis or a cause.
- Never fake a feature: an unbuilt screen says so honestly; a mock is only used where DECISIONS D13 allows it.
- Never commit secrets or realistic-looking placeholder secrets. Never touch the production Supabase project.

## Quality guidance

- Main journey first: onboarding → sign-in → consent → log → timeline → edit/delete. A working journey beats polish on a single screen.
- Logging must feel fast: big chips, most common symptoms first, sensible defaults ("Now", severity 1).
- Calm, plain, non-alarming tone, except for the emergency message, which is direct.
- Every state is designed: loading, empty, error, offline, not synced, not found, consent missing.
- All copy through i18n (EN + DE); time and units shown in the user's locale; metric internally.
- Business logic in `packages/*` with tests next to it; components only wire things together.
- Follow the BACKLOG acceptance criteria for each issue touched, even where no check above tests them (pgTAP RLS tests, EXIF stripping, idempotency keys): GitHub CI enforces them on the pull request.

## Covered by CI, not by the judge

Database RLS and pgTAP (`supabase test db`), real Supabase auth against Mailpit, photo EXIF stripping (AAI-021, native camera), Open-Meteo adapter against recorded responses (AAI-007), and anything native-only. The judge can't exercise these in the web preview; the GitHub pull request for each kept round must be green before it merges.
