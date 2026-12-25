# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Hosted project and deploying (AAI-140, DECISIONS D60)

Project ref `ijpbphtgjmeofvrmhhww` (Frankfurt). Needs `supabase login` or `SUPABASE_ACCESS_TOKEN`.

1. Merge first, and test: `supabase start && supabase test db && pnpm test:integration`.
2. Tables: `supabase link --project-ref ijpbphtgjmeofvrmhhww`, then `supabase db push --dry-run`, read it, `supabase db push`. Until PR 177 (usage counts) is merged it stops, because its table is already online and its files aren't on `main`.
3. Functions: `pnpm functions:build`, then `supabase functions deploy weather --project-ref ijpbphtgjmeofvrmhhww --use-api`.
4. Check: this must answer 200 with `x-sb-edge-region: eu-central-1`.

   ```
   curl -i -d '{"kind":"places","query":"Wien","language":"de"}' \
     'https://ijpbphtgjmeofvrmhhww.supabase.co/functions/v1/weather?forceFunctionRegion=eu-central-1'
   ```

Never run `supabase config push`: `config.toml` holds local settings such as the local site address.

To add a function: plain TypeScript in `service.ts`, a short `main.ts` like the one in `functions/weather`, an entry in `config.toml`.

Secrets (Dashboard → Edge Functions → Secrets): `OPEN_METEO_API_KEY`. The sign-up list (`waitlist`) needs `RESEND_API_KEY`, `WAITLIST_FROM`, `WAITLIST_NAME`, `WAITLIST_SITE_URL`, `WAITLIST_LEGAL_NOTICE` and `WAITLIST_SECRET` (a long random value), and answers 503 until all six are set. A new value works at once, without deploying.

To undo a function: deploy the previous commit. To switch it off: `supabase functions delete weather`; the app then saves entries without weather and fills it in later.

## Demo data (AAI-034)

`pnpm seed:demo` adds the local demo user `demo@allergyai.test` with 30 sample episodes and their context (a spring birch-season shape). Run it again and nothing is added. It refuses any non-local URL and any `SUPABASE_PROJECT_REF` equal to `PRODUCTION_PROJECT_REF`. Sign in as the demo user with a code from Mailpit (http://127.0.0.1:54324). The demo web build has the same entries behind Settings → "Add sample entries".
