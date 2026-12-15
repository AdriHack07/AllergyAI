# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Demo data (AAI-034)

`pnpm seed:demo` adds the local demo user `demo@allergyai.test` with 30 sample episodes and their context (a spring birch-season shape). Run it again and nothing is added. It refuses any non-local URL and any `SUPABASE_PROJECT_REF` equal to `PRODUCTION_PROJECT_REF`. Sign in as the demo user with a code from Mailpit (http://127.0.0.1:54324). The demo web build has the same entries behind Settings → "Add sample entries".
