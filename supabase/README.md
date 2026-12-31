# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Hosted project and deploying (AAI-140, DECISIONS D60)

Project ref `ijpbphtgjmeofvrmhhww` (Frankfurt). Needs `supabase login` or `SUPABASE_ACCESS_TOKEN`.

1. Merge first, and test: `supabase start && supabase test db && pnpm test:integration`.
2. Tables: `supabase link --project-ref ijpbphtgjmeofvrmhhww`, then `supabase db push --dry-run`, read it, `supabase db push`. Until PR 145 (sign-up list) is merged it stops, because its tables are already online and their files aren't on `main`.
3. Functions: `pnpm functions:build`, then `supabase functions deploy weather usage --project-ref ijpbphtgjmeofvrmhhww --use-api`.
4. Check: this must answer 200 with `x-sb-edge-region: eu-central-1`.

   ```
   curl -i -d '{"kind":"places","query":"Wien","language":"de"}' \
     'https://ijpbphtgjmeofvrmhhww.supabase.co/functions/v1/weather?forceFunctionRegion=eu-central-1'
   ```

Never run `supabase config push`: `config.toml` holds local settings such as the local site address.

To add a function: plain TypeScript in `service.ts`, a short `main.ts` like the one in `functions/weather`, an entry in `config.toml`.

Secrets (Dashboard → Edge Functions → Secrets): `OPEN_METEO_API_KEY`, and `USAGE_READOUT_TOKEN` for reading the usage counts. A new value works at once, without deploying.

To undo a function: deploy the previous commit. To switch it off: `supabase functions delete weather`; the app then saves entries without weather and fills it in later.

## Context snapshots (AAI-023)

`context-snapshot` is for signed-in users. The app calls it after saving or editing an entry and again at its next start for entries still without weather. It checks the token itself (`verify_jwt = false` lets the browser's preflight through), health-data consent and that the entry is the caller's, and allows 120 calls per user and hour. Calls to Open-Meteo share the weather function's daily limit. Logs hold error codes only.

It is not deployed yet: no released build has accounts. When one does: `pnpm functions:build`, then `supabase functions deploy context-snapshot --project-ref ijpbphtgjmeofvrmhhww --use-api`.

Locally, `supabase start` leaves functions off. Serve them with fixture weather:

```
pnpm functions:build && supabase functions serve --env-file e2e/functions.env
```

`CONTEXT_PROVIDER=mock` works only when the function's `SUPABASE_URL` is a local address, so setting it on the hosted project does nothing.

## Reports (AAI-029)

`generate-report` is for signed-in users with both health-data and AI consent; `reserve_inference` enforces the daily limit and the monthly spend guard. The app's report screen calls it and then reads `reports`. It checks the token itself, like `context-snapshot`, and logs ids and codes only. Without the model key it answers "unavailable" and books nothing. The bundle carries the prompt files (`scripts/build-functions.mjs`).

It is not deployed yet. When a build with accounts ships: set the `GEMINI_API_KEY` secret, `pnpm functions:build`, then `supabase functions deploy generate-report --project-ref ijpbphtgjmeofvrmhhww --use-api`. The function does not check that the caller has paid; only the app does (DECISIONS D40), so decide on that first.

Locally, `LLM_PROVIDER=mock` in the env file answers with a stand-in that only says there is not enough evidence. Like `CONTEXT_PROVIDER`, it does nothing on the hosted project.

Shared by functions that act for a user, in `functions/_shared`: `authenticate()` (`runtime.ts`) and `hasHealthConsent` (`auth.ts`), `withCors` (`http.ts`), and the Open-Meteo call limits (`quota.ts`).

## Check-ins (AAI-044)

"I felt fine" days are rows in `check_ins`, written by the app itself under Row Level Security; writing needs health-data consent, reading and deleting don't. No function is involved, but `supabase db push` must have run before a build with accounts ships. The app sends the id, so sending again changes nothing. The server answers at most 1000 rows per request, so lists are read page by page (`apps/mobile/src/backend/pages.ts`).

## Export and account deletion (AAI-032, AAI-033)

`export-data` and `delete-account` are for signed-in users and need no consent: both are legal rights that stay after it is withdrawn. They check the token themselves and take the user id from it only. `export-data` reads as that user, so Row Level Security decides what is in the file. `delete-account` takes `POST {"confirm":"delete"}`, removes the photos, then the auth user (which removes every row and clears the user id on audit rows); if it fails part-way, the same request finishes it. Logs hold codes only.

Neither is deployed yet. They must be before a build with accounts ships: `pnpm functions:build`, then `supabase functions deploy export-data delete-account --project-ref ijpbphtgjmeofvrmhhww --use-api`.

## Demo data (AAI-034)

`pnpm seed:demo` adds the local demo user `demo@allergyai.test` with 30 sample episodes and their context (a spring birch-season shape). Run it again and nothing is added. It refuses any non-local URL and any `SUPABASE_PROJECT_REF` equal to `PRODUCTION_PROJECT_REF`. Sign in as the demo user with a code from Mailpit (http://127.0.0.1:54324). The demo web build has the same entries behind Settings → "Add sample entries".
