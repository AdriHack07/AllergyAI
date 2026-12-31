# Data lifecycle

Status: draft by the build agent (AAI-009), not legal advice. It is the source for the privacy policy and the Art. 30 record of processing; a lawyer reviews both before public launch (DECISIONS D6). Update it in the same PR as any change to collected data, storage, retention or processors.

Legal bases (DECISIONS D6): **Art. 6(1)(b)** (contract) for the account; **Art. 9(2)(a)** explicit consent for all health data, recorded per consent version and withdrawable in the app.

## First release (on the phone, DECISIONS D28)

This is what the privacy policy (`apps/web/src/content/legal/`) describes. The tables below describe the later version with accounts and AI, except where they name the sign-up list.

| Data | Where | Leaves the phone? | Kept |
|---|---|---|---|
| Entries, check-ins, notes, home location, known allergies, reminder time, latest report, settings, consents | SQLite file on the phone, and the storage shared with the widget (AAI-120); can be in the iPhone's own backup | No | Until deleted in the app or the app is removed |
| Rounded coordinates, date and full hour, or the typed place name | Our weather function (Supabase, Frankfurt), then OpenMeteo GmbH (Switzerland), which doesn't see the phone's IP address | Yes, only with a location | Fetched values by rounded place and hour, and an hourly-changing keyed hash of the network address: about 2 hours at most (D60). Supabase's request logs with the address, without the request body: 1 day on the free plan, 7 on Pro. Open-Meteo's logs 90 days |
| Paid analysis: rounded home location, a period within the last 90 days, time zone (AAI-153) | Passed on by the same function to OpenMeteo GmbH; daily values are kept on the phone only | Yes, only with a home location, when the analysis opens or a report is made and days are missing | Request and answer aren't stored by us; request logs as above. On the phone 90 days |
| Usage counts (D32) | Supabase, Frankfurt | Only after a yes | Counts 24 months, batch ids 7 days |
| Purchases | Apple; the app reads Apple's signed record on the phone | Not to us | Tax records 7 years |
| Sign-up list (website) | Supabase, Frankfurt; Resend (USA) sends | Not part of the app | Until unsubscribed, at most launch + 12 months; unconfirmed 7 days; Resend 30 days |

## Data items

| Data item | Source | Purpose | Legal basis | Storage | Retention | Deletion path | Processors |
|---|---|---|---|---|---|---|---|
| Email address | User at sign-in | Account, sign-in codes, deletion notice | Art. 6(1)(b) | Supabase Auth (EU, Frankfurt) | Until account deletion | Account deletion (AAI-033) | Supabase, email sender |
| Profile (locale, timezone, units, home location rounded to 2 dp; on the phone only: known allergies, optional) | User in Settings | Show the app in the right language/units; context for episodes without a location; known allergies need less proof in the analysis (AAI-170) | Art. 6(1)(b); location under Art. 9(2)(a) when tied to health data | Supabase `profiles` | Until account deletion | Edit in Settings; account deletion | Supabase |
| Daily reminder time | User after consent or in Profile | Plan the reminder on the phone (D62); its text names no symptom | Art. 6(1)(b) | This device only (`allergyai.reminder.v1`) and the phone's own notification list | Until switched off or deleted | Profile > Reminder; "Delete everything"; removed when health consent is withdrawn. In the export | None |
| Consent records (type, version, granted/withdrawn time) | User on the consent screen | Prove the legal basis | Art. 6(1)(c) / 7(1) accountability | Supabase `consents` | Account lifetime; pseudonymised with audit rows on deletion | Account deletion | Supabase |
| Symptom episodes (symptoms, severity, start time + IANA timezone, duration, onset-to-peak, exposures including a cold or allergy medicine taken, yes or no, red-flag flag) | User on the Log screen | Logging and pattern reports | Art. 9(2)(a) | Device first (offline queue), then Supabase `episodes`, `episode_symptoms`, `episode_exposures` | Until the user deletes it or the account | Delete in the app (AAI-019); account deletion | Supabase |
| Free-text notes | User on the Log screen | Exposure details for reports | Art. 9(2)(a) | Supabase `episodes.notes` | As episodes | As episodes | Supabase; Google (Gemini API) (inside the evidence record, per report) |
| Episode location (rounded to 2 dp, ~1 km, or chosen place centroid) | Device location or manual city search | Weather, pollen and air-quality context | Art. 9(2)(a) | Supabase `episodes.location_lat`, `location_lon`, `location_source` (a check constraint rejects values with more than 2 decimals); never raw GPS | As episodes | As episodes | Supabase; Open-Meteo (rounded coordinates only) |
| Photos (all image metadata removed on the device, incl. EXIF GPS; no screen adds them yet, AAI-021) | User, optional, with the photo consent | Personal record only; not analysed in the MVP | Art. 9(2)(a) | Private Supabase Storage bucket `episode-photos`, path `{user}/{episode}/`, owner-only, signed URLs of at most 10 minutes | As the episode | Removed through the Storage API when the episode or the account is deleted; not yet part of the export | Supabase |
| Symptom-free check-ins (time + IANA timezone, optional exposures including a cold or allergy medicine, home location rounded to 2 dp, its context) | User on the Log screen ("I feel fine", then optionally what was around) | Counterevidence in reports: what was present when the user felt fine (AAI-044, D17) | Art. 9(2)(a) | Demo and on-phone release: the device only. With an account: device first (`allergyai.checkins.outbox.v1` until sent), then Supabase `check_ins` (owner-only RLS; no write without health-data consent). The app asks our weather function for the context. Check-ins an earlier on-phone version left on the device are sent once, after consent | As episodes | Tap "Fine" again or delete it in History; account deletion; included in export | Supabase; Open-Meteo (rounded coordinates only) |
| Air at home, one record a day for 90 days (pollen, weather, AQI) and the rounded home location it belongs to | Open-Meteo, when the paid analysis opens | Comparing days with and without symptoms (AAI-151) | Art. 9(2)(a) | On the phone only (`allergyai.homeDays.v1`) | 90 days, or until home changes | "Delete everything" | Supabase: our weather function passes the request on and stores nothing of it (D60, AAI-153); Open-Meteo (rounded coordinates, dates and time zone, but not the phone's network address) |
| Context snapshots (weather, pollen, AQI, attribution) | Open-Meteo via edge function `context-snapshot`, called by the app after a save (AAI-023) | Report evidence | Art. 9(2)(a) (linked to an episode) | Supabase snapshot + provider cache keyed by rounded coords + UTC hour | Snapshot: as the episode. Cache: 1 h forecast, permanent archive (holds no user id). Call counter per user id and hour: removed by the hourly job | Snapshot deleted with the episode | Supabase, Open-Meteo |
| Weather request in the first release (rounded coordinates and the hour, or the typed city name) | The app, when an entry has a place or a city is searched | Weather, pollen and air quality for the entry | Art. 9(2)(a) | Frankfurt: a cache of the answer by place and hour, no link to a person; a keyed hash of the network address that changes every hour, to limit abuse. City names aren't stored (DECISIONS D60) | Both expire after 1 hour and are deleted by an hourly job. Supabase's own request logs hold the network address, without coordinates or city names | Automatic | Supabase; Open-Meteo (coordinates or city name, but not the phone's network address) |
| Evidence record + hypothesis reports | Generated by code and the LLM (with accounts: edge function `generate-report`, only with health-data and AI consent) | Show possible patterns | Art. 9(2)(a) | Supabase `reports` | Until the user deletes reports or the account | Account deletion; report deletion (AAI-033) | Supabase; Google (Gemini API) (processing only) |
| Inference audit (user id, report id, model, prompt/schema version, feature hash, tokens, cost, latency, outcome) | Edge function | Accountability, spend caps, debugging | Art. 6(1)(f) legitimate interest; no health content | Supabase `inference_audit` | 12 months; user id pseudonymised on account deletion | Pseudonymised on deletion, purged after 12 months | Supabase |
| Usage counts (screens, features, funnel steps, test group, app version, language, platform; per day, no id, no health data; list in `packages/core/src/usage.ts`) | App, only after a separate yes (D32) | Improve the app | Art. 6(1)(a) consent and § 165(3) TKG 2021 | Phone until sent, then Supabase `usage_counts` | 24 months; random batch ids 7 days | No, or "Delete everything", removes unsent counts; sent counts hold nothing that identifies a phone | Supabase (sees the IP address during the request) |
| Demo-preview entries | Visitor on the public demo (DECISIONS D14) | Trying the app | None needed: never leaves the visitor's browser | Browser `localStorage` only | Until the visitor clears site data | Clear site data in the browser | None (GitHub Pages serves static files only) |
| iPhone widget (labels, up to 4 usual symptoms, and logs tapped in the widget: strength, symptom, time + IANA timezone) | The app; the user in the widget | Logging from the Home Screen (AAI-120, D41) | Art. 9(2)(a) | Only on the phone, in the storage the app shares with its widget | Logs until the app is next opened, then moved to the entries; labels and symptoms until replaced | Withdrawing consent, signing out or "Delete everything" clears it | None |
| Waitlist email (landing page) | Visitor, double opt-in | Launch updates | Art. 6(1)(a) consent | Supabase `waitlist` | Until unsubscribe or launch + 12 months | Unsubscribe link | Supabase, email sender, landing host |

## Retention

- Episodes, notes, photos, locations, snapshots and reports: kept until the user deletes them or the account.
- Inactive accounts: deleted after **24 months** of inactivity, after a **30-day** email notice.
- Audit records: pseudonymised on account deletion and kept **12 months**, then purged.
- Provider cache: holds no user id; forecast entries expire after 1 hour, archive entries are kept.
- Backups: Supabase point-in-time backups roll off on Supabase's schedule; deleted data disappears from backups when they expire (state this in the privacy policy).

## Deletion

- **One episode** (AAI-019, AAI-016, AAI-021): deletes its photos in Storage first, then the episode row, symptoms, exposures and context snapshot. If a photo can't be removed, the entry stays and the app reports the failure. A row deleted outside the app leaves its photos until account deletion.
- **Account** (AAI-033): deletes every user-owned row and the user's Storage prefix, pseudonymises audit rows; an integration test asserts every user-owned table returns 0 rows afterwards. "Delete everything" calls the edge function `delete-account` first and only then removes the app's data from the device (including unsent entries) and signs out; if the call fails, nothing on the device is removed. It works after consent was withdrawn.
- **Consent withdrawn** (AAI-013): processing of health data stops at once; the user is offered export and deletion.
- **Demo preview**: nothing on a server. Settings → "Delete everything" (AAI-033, demo half) removes every `allergyai.*` key from this browser's storage and reloads the page; clearing site data does the same.

## Export

- **Settings → Your data** (AAI-032): "all my data" as JSON (`schemas/export.schema.json`: profile, episodes with context, reports, data-source attribution) and "my entries" as CSV (one row per episode, metric units, UTC times; cells that a spreadsheet would run as a formula are prefixed with `'`). The file is made on the device and saved through the browser download or the share sheet; nothing is uploaded. The demo build exports what this browser holds (`source: "demo"`) and the on-phone release what the phone holds (`source: "device"`). With an account the server builds it (edge function `export-data`, `source: "server"`, with the consent history), and the app adds what only this device holds: entries and check-ins still waiting to be sent, and the reminder time. The server reads every row, page by page. It works after consent was withdrawn.

## Processors

| Processor | Role | Data | Region / transfer basis |
|---|---|---|---|
| Supabase | Database, auth, storage, edge functions | All account and health data | EU (Frankfurt, `eu-central-1`) |
| Google (Gemini API) | LLM that writes the report from the evidence record | Evidence record incl. notes; no name, email, photo or precise location | Outside the EU: SCCs or EU-US Data Privacy Framework (confirm in the DPA) |
| Open-Meteo | Weather, pollen, air-quality data | Rounded coordinates and a time; no user id | To confirm from the commercial plan terms before launch |
| Expo / EAS | App builds and update delivery | No health data; build metadata | Per Expo DPA |
| Email sender (TBD by Adrien) | Sign-in codes, deletion notices, waitlist | Email address | To be chosen (EU preferred) |
| Landing-page host (TBD) | Static site | Server logs only | To be chosen |
| GitHub Pages | Static demo preview (DECISIONS D14) | No user data (static files) | n/a |
