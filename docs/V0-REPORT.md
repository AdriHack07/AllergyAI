# V0 feasibility report

Status as of 15 December 2026 (AAI-011). This report answers one question: can the MVP be built on the chosen stack, offline-testable, without surprises in cost, licence or privacy? Short answer: yes for the app, the data providers and the privacy design; the live LLM pass rate is not measured yet.

## Mobile stack

- **Expo SDK 58 + expo-router, TypeScript strict, pnpm monorepo** (DECISIONS D1). The app builds for the web with `pnpm --filter mobile build:web` and runs offline against the mock backend with `pnpm grind:build && pnpm grind:start`. CI builds it on every PR.
- Screens working on the mock backend: Log (symptoms, severity, exposures, notes, location), Timeline, Episode detail with weather/pollen/air context, Edit and Delete. Playwright tests in `e2e-mock/` cover these on a phone viewport, including an axe accessibility check and a German locale run.
- Shared logic lives in `packages/core` (zod schemas, red-flag detector, location rounding) and is consumed by the app through a small Metro resolver for `.js` → `.ts` imports.
- **Not yet confirmed: a native dev build** (iOS/Android). It needs an Expo account and `EXPO_TOKEN` (DECISIONS "What only Adrien supplies" #5), which are scheduled for V3. Nothing in the code uses native-only APIs without a web fallback, so the risk is low.

## Provider

- **Open-Meteo** for weather (forecast + archive), pollen (CAMS Europe) and air quality (DECISIONS D5). Adapter in `packages/providers` (AAI-007), tested only against recorded fixtures; CI never calls the network.
- Coverage: pollen is **Europe only, in season, 4-day forecast**. Outside Europe or out of season the snapshot reports pollen as unavailable and the report lists it as missing information.
- Limits on the free tier: 600 calls/minute, 5,000/hour, 10,000/day, 300,000/month. The cache key is rounded location (2 dp) + UTC hour, so a pilot of a few hundred users stays far below these limits.
- **Licence:** the free tier is non-commercial only. A commercial plan (API Standard) and `OPEN_METEO_API_KEY` are required before any paid or commercial launch (Adrien item #9). Attribution ("Weather data by Open-Meteo.com", CAMS ENSEMBLE) is shown on the context card.
- A mock provider with fixed cities (`fixtures/providers/mock/cities.json`) powers previews and E2E tests.

## LLM structured output

- Gateway built (AAI-008): `claude-opus-5-5` at effort `low`, structured output against the report schema, zod re-validation, server-side refusal fallbacks, typed errors for refusal, timeout, invalid JSON and schema mismatch, usage accounting without prompt text. A recorded-response mock runs the same parser in CI.
- End-to-end spike (AAI-010): `pnpm spike:e2e` takes golden case G03 through context, features, the mock LLM and an ajv check against `schemas/hypothesis-report.schema.json`; it exits 0.
- **Live pass rate: blocked: needs API key.** The live run needs the `ANTHROPIC_API_KEY` repository secret (Adrien item #3) and the golden eval harness (AAI-028). The `eval-live` workflow skips until both exist. When it runs, this section will link the workflow run and record the schema-valid rate, which must be 100%.
- Expected cost per report from DECISIONS D3: about $0.05–0.09 at low effort, with the D4 caps (5 reports per user per day, $40 monthly soft stop, $50 Console limit).

## Privacy

- Health data is GDPR Art. 9 special-category data; processing starts only after explicit consent (DECISIONS D6). Threat model and data lifecycle: `docs/privacy/threat-model.md`, `docs/privacy/data-lifecycle.md`.
- Location is rounded to 2 decimals (~1 km) on the device before it is stored or sent (`packages/core/src/location.ts`); manual places store a city centroid.
- The LLM receives only the derived evidence record: no name, email, photo or precise location. The API key exists only server-side; a lint rule and a test stop the app from importing the gateway or the SDK.
- Red flags are detected deterministically in `packages/core` and show the emergency message (EU 112) before anything else; all 23 locked contract cases pass.
- The demo preview stores entries only in the browser (localStorage) and says so on every screen.

## Open risks

| Risk | Impact | Mitigation / owner |
|------|--------|--------------------|
| Live structured-output pass rate unknown | Reports could fail validation and fall back too often | Run `eval-live` once the API key exists (Adrien #3) and AAI-028 lands |
| EU MDR intended-purpose wording | Wording that sounds diagnostic could make the app a medical device | Legal review before launch (Adrien #10); banned-phrase CI already blocks diagnostic language |
| Open-Meteo licence | Free tier is non-commercial | Buy the commercial plan before launch (Adrien #9) |
| Pollen only in Europe and in season | Fewer pollen hypotheses elsewhere | Report shows pollen as missing information instead of guessing |
| Anthropic processes data outside the EU | Must be disclosed | Privacy policy and DPA list (DECISIONS D3/D6), consent screen says so |
| No native build confirmed | Store builds could surface platform issues late | Dev build when the Expo account exists (Adrien #5, V3) |
| Few logged episodes per user | Most reports will say "insufficient evidence" | Confidence clamped by sample size; next-logging-step guidance in every report |
