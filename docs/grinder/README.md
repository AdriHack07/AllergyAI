# Building AllergyAI with the Night Grinder

AllergyAI is built nightly by JARVIS's Night Grinder (DECISIONS D13). This page is the map; the details live in:

| File | What it is |
|---|---|
| `grind.json` | Manifest the runner reads: `kind: web`, install/test/build/start commands, static output, env, protected paths |
| `docs/grinder/CHECKS.md` | End state, 23 yes/no checks (V0 + V1), never-constraints and quality guidance, ready for Adrien's approval and entry into Notion |
| `docs/grinder/GRINDER-SPEC.md` | Changes to the runner itself: repo bridge, scope-led first build, per-check regression guard, acceptance cases |
| `scripts/grind/test.mjs` | `pnpm grind:test`: the hard gates, offline |
| `scripts/grind/serve-static.mjs` | `pnpm grind:start`: serves the web build on `127.0.0.1:$PORT` |
| `config/safety-lock.json` | Hashes of the safety files; `pnpm check:safety-lock` |

## How a night goes

1. **01:00** the LaunchAgent starts the runner. For AllergyAI it fetches GitHub, merges any new `main` commits into the kept version, and reads CI results for the open grind PR (GRINDER-SPEC §1.2, §1.6).
2. **Build.** No kept version yet: one broad, scope-led pass toward all checks (§2). Afterwards: one targeted improvement per round, led by the judge's gaps, CI failures and Adrien's feedback.
3. **Technical gate.** `pnpm install --frozen-lockfile`, then `pnpm grind:test`, then `pnpm grind:build` and `pnpm grind:start` must serve. Touching a protected path fails the gate.
4. **Judge.** An independent judge uses the preview (phone light, phone dark, desktop) and grades every check with evidence. With an incumbent, A/B blinded; a candidate that loses any passing check is rejected (§3).
5. **Keep or revert.** A kept round is pushed to `grind/allergyai`; the runner opens or updates one PR to `main`. GitHub CI runs the full suite, including the database, E2E and landing jobs the grinder can't run offline.
6. **Merge.** When every required check is green and the PR has no `needs-human` label, the runner squash-merges it. Safety-sensitive changes (consent copy, red-flag copy, prompts, destructive migrations, legal, CI) wait for Adrien.
7. **06:10 London** the report goes to Discord: rounds kept, per-check table, PR and CI state, questions for Adrien.

## Run it locally

```sh
corepack enable && pnpm install --frozen-lockfile
pnpm grind:test                  # hard gates; exits non-zero on the first failure
pnpm grind:build                 # Expo web build with mock backend + mock providers
PORT=4173 pnpm grind:start       # http://127.0.0.1:4173
```

`pnpm grind:test` also runs `pnpm e2e:mock`: Playwright (`e2e-mock/`, phone viewport, Chromium) builds the mock web preview, serves it on port 4175 and checks C07 and C09–C15 plus axe. One-time setup on a new machine: `pnpm exec playwright install chromium`. This suite is separate from CI's `e2e/` job, which needs local Supabase (AAI-004).

`GRIND_DB=1 pnpm grind:test` also runs `supabase test db` when Docker and the Supabase CLI are available; GitHub CI always runs it.

## Changing the checks

Edit `docs/grinder/CHECKS.md` in a PR (Claude or Adrien), then JARVIS re-enters them in Notion with `goal`, and Adrien approves again. The builder can't edit this file (protected path). Check IDs are stable: never renumber, retire an ID instead.

## Later milestones

V2 (context and cautious reports), V3 (pilot) and the landing page get their own check sets once V0 + V1 is accepted. Until then the grinder may only work on V2+ issues where a V0/V1 check needs them.
