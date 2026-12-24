# Privacy threat model

Status: draft by the build agent (AAI-009), not legal advice. Review with a privacy lawyer before public launch (DECISIONS D6). Update this file in the same PR as any change to what data we collect, where it goes, or who can read it.

Scope: the AllergyAI mobile app (Expo, also built for web), the Supabase EU project (Postgres, Auth, Storage, Edge Functions), the LLM call to Google (Gemini API), the weather/pollen calls to Open-Meteo, the public demo preview on GitHub Pages (DECISIONS D14), and the landing page.

Method: STRIDE per asset (Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege). "Owner" is who keeps the mitigation true: **Agent** = whichever coding agent works the backlog (enforced by code, tests and CI), **Adrien** = account, setting or legal step only he can take.

## Assets

| ID | Asset | Sensitivity | Where it lives |
|---|---|---|---|
| A1 | Symptom episodes (symptoms, severity, times, exposures) | GDPR Art. 9 health data | Supabase `episodes`, `episode_symptoms`, `episode_exposures`; device storage before sync |
| A2 | Free-text notes | Art. 9, may contain third-party or identifying details | Supabase `episodes.notes`; sent to Google (Gemini API) inside the evidence record |
| A3 | Photos | Art. 9, may show faces or places | Private Supabase Storage bucket; never sent to the LLM in the MVP |
| A4 | Location (rounded to 2 dp, ~1 km) | Personal data; precise GPS would be high risk | Supabase `episodes.location_rounded`, profile home location; sent to Open-Meteo |
| A5 | Account identity (email, auth tokens) | Personal data | Supabase Auth; session token on device |
| A6 | Consent records | Proof of legal basis | Supabase `consents` |
| A7 | Hypothesis reports | Art. 9 derived data | Supabase `reports` |
| A8 | Audit records (ids, hashes, versions, token counts) | Pseudonymous operational data | Supabase `inference_audit`; logs |
| A9 | Secrets (Gemini API key, Supabase service key, Open-Meteo key) | Critical | Supabase secrets, GitHub Actions secrets; never in the app bundle |
| A10 | Demo-preview data | Visitor's own browser storage only | `localStorage` on the visitor's device (mock backend) |

## Threats

| ID | STRIDE | Threat | Assets |
|---|---|---|---|
| T1 | I | Another user reads my episodes, notes, photos or reports through the API | A1–A3, A7 |
| T2 | E | A client calls tables or functions with the service role, or a policy is missing on a new table | A1–A7 |
| T3 | S | Account takeover via a stolen or guessed sign-in link/code | A1–A7 |
| T4 | I | Precise location leaves the device or is stored | A4 |
| T5 | I | Notes, emails or location end up in logs, analytics or error reports | A2, A4, A5 |
| T6 | I | Health data processed before explicit consent, or after it is withdrawn | A1–A3, A7 |
| T7 | T | Prompt injection in notes makes the LLM produce unsafe, diagnostic or manipulated output | A7 |
| T8 | I | Data sent to Google (Gemini API) beyond what the report needs, or retained there | A1, A2 |
| T9 | I | Photo metadata (EXIF GPS, device) leaks location | A3, A4 |
| T10 | I | Photos reachable through public or long-lived URLs | A3 |
| T11 | R | We cannot show which model, prompt and inputs produced a report | A7, A8 |
| T12 | D | LLM or weather calls run up cost or hit rate limits (abuse or bugs) | A9, service availability |
| T13 | I | API keys leak through the app bundle, the repo or CI logs | A9 |
| T14 | I | Deleted data survives in storage, backups or audit rows | A1–A8 |
| T15 | I | Third-party SDKs (analytics, trackers) collect health or usage data | A1–A5 |
| T16 | S / I | The public demo preview is mistaken for the real product, or someone enters real health data there | A10 |

## Mitigations

| Threat | Mitigation | Verified by | Owner |
|---|---|---|---|
| T1, T2 | Row Level Security on every user table, deny by default, owner-only policies; clients use the anon key only; the service role is used only inside edge functions | `supabase/tests/000_rls_default.sql` (every `public` table has RLS) + one pgTAP test per table (AAI-016 onwards); CI `db` job | Agent |
| T3 | Supabase Auth email OTP with short expiry and rate limits; no social logins in the MVP | AAI-012 tests; Supabase project settings | Agent (code), Adrien (project settings) |
| T4 | Coordinates rounded to 2 dp on the device before any network or storage call; zod `RoundedLocation` rejects more decimals; providers reject unrounded requests | `packages/core` schema tests, `packages/providers` request tests, AAI-015 grep/type-brand test | Agent |
| T5 | Logs and audit rows carry ids, hashes, versions, token counts, durations, error codes only | AGENTS.md rule; review checklist; AAI-027 audit test | Agent |
| T6 | Consent recorded per version before any episode is processed; withdrawal stops processing | AAI-013 tests | Agent (code), Adrien (legal sign-off of consent text) |
| T7 | Notes passed as clearly delimited data; deterministic red flags (not LLM); banned-phrase post-filter with safe fallback; confidence clamped by sample size; golden injection fixture | `pnpm check:phrases`, red-flag contract tests, golden eval (AAI-028/030) | Agent |
| T8 | Only the derived evidence record is sent (no name, email, photo or precise location); Google (Gemini API) listed as processor with SCCs/DPF | AAI-010/027 payload tests; privacy policy | Agent (payload), Adrien (DPA) |
| T9 | All image metadata (EXIF incl. GPS, XMP, IPTC, comments, trailing data) removed on the device before upload; non-JPEG input is rejected. The server does not re-check, so a modified client could upload its own metadata into its own private folder | `packages/core/src/jpeg.test.ts`, `supabase/integration/episode-photos.test.ts` | Agent |
| T10 | Private bucket, owner-only policies, app requests signed URLs of at most 10 minutes (the lifetime is chosen by the client that signs, only for its own objects) | `supabase/tests/080_episode_photos.sql`, AAI-021 tests | Agent |
| T11 | `inference_audit` stores model id, prompt version, schema version, feature hash, token usage | AAI-027 tests | Agent |
| T12 | 5 reports per user per day, $40 monthly soft stop, $50 Console hard cap; provider cache and backoff | AAI-027 tests; Google (Gemini API) Console limit | Agent (code), Adrien (Console limit) |
| T13 | Keys only in Supabase/GitHub secrets; gitleaks in CI; no `EXPO_PUBLIC_` secrets | CI `secrets` job | Agent |
| T14 | Episode delete cascades to symptoms, exposures, photos, context; account delete removes all rows and storage and pseudonymises audit rows | AAI-016 and AAI-033 tests | Agent |
| T15 | No third-party trackers or analytics SDKs in the app | Review checklist; dependency review | Agent |
| T16 | Visible "Demo mode" marker on every screen; data stays in the visitor's browser; no keys, no server; not a store build (DECISIONS D14) | `demo-banner` component test, `e2e-mock` spec | Agent |

## Residual risks

- Free-text notes can contain anything, including other people's data; we send them to Google (Gemini API) because they carry exposure information. The consent screen says so (AAI-013).
- Google (Gemini API) processes data outside the EU (DECISIONS D3/D6); depends on SCCs/DPF being in place.
- Regulatory: the intended-purpose wording may bring the app under EU MDR (DECISIONS D6). Legal review before launch.
