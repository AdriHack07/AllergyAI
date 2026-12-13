# KICKOFF.md — Running the AllergyAI build with an autonomous coding agent

The coding agent is JARVIS (DECISIONS D12), but nothing here is vendor-specific: any agent that can run a shell, use `git` and `gh`, and follow `AGENTS.md` can run this loop.

## State on 2026-12-13

- On `main`: build kit, AAI-001 (monorepo scaffold), AAI-002 (repo guardrails), AAI-003 (Expo app shell), the vendor-neutral handoff, and the grinder handoff (`grind.json`, `docs/grinder/`). See `docs/RUN-LOG.md`.
- Labels exist: `needs-human`, `blocked`, `legal-approved`, `milestone:V0..V3`, `milestone:landing`. The runner adds `grind`.
- GitHub issues exist for every BACKLOG item (`AAI-NNN: Title`); AAI-001/002 were done before issues were created.
- Next work: the grinder's scope-led first build toward `docs/grinder/CHECKS.md` (BACKLOG AAI-004 onward).

## One-time setup (Adrien)

1. **Branch protection on `main`** (Settings → Branches → Add rule): require a pull request (0 approvals, so the agent can merge its own green PRs), require status checks `lint-typecheck`, `unit`, `copy-safety`, `db`, `e2e-a11y`, `golden-mock`, `landing`, `secrets`; block force pushes. Branch protection needs the repo to stay public on a free GitHub plan.
2. **GitHub token for JARVIS**: a fine-grained personal access token scoped to `AdriHack07/AllergyAI` with *Contents: read/write*, *Pull requests: read/write*, *Issues: read/write*, *Actions: read*, *Checks: read*, *Commit statuses: read*, *Workflows: read/write* (needed only when a PR edits `.github/workflows/`). Give it to JARVIS as `GH_TOKEN` so `gh` and `git push` work.
3. **JARVIS machine**: Node 24, `corepack enable` (pnpm 10), Docker running, Supabase CLI, `gh`. Network access to npm, GitHub and Docker Hub/GHCR (Supabase images).
4. **Night Grinder** (DECISIONS D13, `docs/grinder/README.md`):
   - Have JARVIS implement `docs/grinder/GRINDER-SPEC.md` in the runner and pass its acceptance cases.
   - Add the `allergyai` project entry from GRINDER-SPEC §1.1 to `~/.hermes/grinder/config.json`, with the token above as `GH_TOKEN` for the runner only (never for the builder).
   - In Notion Projects, let JARVIS enter the scope and checks from `docs/grinder/CHECKS.md` with `goal`; read them, say yes, then JARVIS runs `approve`; tick **TARS grind?**.
5. Optional now, needed by AAI-011/028: `ANTHROPIC_API_KEY` repository secret and a $50/month limit in the Anthropic Console (DECISIONS D3/D4). The product itself uses Claude for reports; that is separate from which agent writes the code.

## Nightly loop

**Default: the Night Grinder.** The LaunchAgent runs it at 01:00; nothing else to schedule. How a night goes: `docs/grinder/README.md`.

**Fallback: issue mode.** If the grinder is paused, or for a single manual run, any agent can use this prompt with a fresh checkout of `main`:

> You are building AllergyAI in github.com/AdriHack07/AllergyAI. Read AGENTS.md, DECISIONS.md, BACKLOG.md, TESTING.md and docs/RUN-LOG.md first and follow them exactly. Adrien only decides taste (name, branding, visual design, copy tone), money, legal sign-off, and accounts/secrets only he can create. Decide implementation details yourself; record new ones in DECISIONS.md as `Proposed`.
>
> If a `grind/allergyai` PR is open, do not start issues it already covers; leave that PR to the grinder. Handle your own open PRs from earlier runs: merge any that are green and not `needs-human`; fix any that are red. Never start an issue that already has an open PR.
>
> Then loop until you run out of unblocked issues or time:
> 1. Pick the lowest-numbered BACKLOG issue whose dependencies are merged into `main`, that is not labelled `blocked`, and that does not depend on an unmerged `needs-human` PR.
> 2. Branch `aai-<n>-<slug>` from the latest `main`. Implement it with tests. Run `pnpm grind:test` plus the extra commands in AGENTS.md "Environment and tooling". Open a PR titled `AAI-<n>: <title>`, using the PR template, ticking every acceptance criterion with the command that proves it, and `Closes #<issue>`.
> 3. Wait for CI (`gh pr checks <pr> --watch`). If red, fix it on the branch. Never weaken a test, threshold, lint rule or CI gate. Never merge on red or pending CI.
> 4. If all required checks are green and the PR has no `needs-human` label, `gh pr merge <pr> --squash --delete-branch` and continue. Otherwise leave it open and move to the next independent issue.
> 5. If an issue needs something only Adrien can supply (DECISIONS.md "What only Adrien supplies"), label the issue `blocked`, comment exactly what is needed, and continue.
>
> At the end, append a dated entry to docs/RUN-LOG.md in its own PR (merge it on green): issues merged, PRs waiting for Adrien (`needs-human`), blocked issues and what unblocks each, proposed DECISIONS changes, and one batched "Needs Adrien" list. Don't repeat questions already answered in RUN-LOG or DECISIONS.

## Review loop

- Each morning Adrien reads the grinder's Discord report, the open `grind/allergyai` PR, open `needs-human` PRs and `blocked` issues. Product feedback goes to JARVIS with `feedback`; when the grinder marks the build ready, Adrien tries it and `accept`s or gives feedback.
- For safety copy, consent text, prompt changes, red-flag/banned-phrase changes or design questions, Adrien can hand the PR to Claude (the planner/reviewer) for a review before approving.
- Backlog or decision changes go through Claude and land as PRs to BACKLOG.md / DECISIONS.md.

## Realistic expectations

- V0 plus most of V1 is a good first week. V2 depends on the API key and the golden eval; V3 and the landing page take further runs.
- Things that always wait for Adrien: legal sign-off, store accounts and submission, the Open-Meteo commercial plan, domain/DNS, and every `needs-human` PR.
