# KICKOFF.md — Running the AllergyAI build with an autonomous coding agent

The coding agent is JARVIS (DECISIONS D12), but nothing here is vendor-specific: any agent that can run a shell, use `git` and `gh`, and follow `AGENTS.md` can run this loop.

## State on 2026-12-13

- On `main`: build kit, AAI-001 (monorepo scaffold), AAI-002 (repo guardrails), AAI-003 (Expo app shell). See `docs/RUN-LOG.md`.
- Labels exist: `needs-human`, `blocked`, `legal-approved`, `milestone:V0..V3`, `milestone:landing`.
- GitHub issues exist for every BACKLOG item (`AAI-NNN: Title`); AAI-001/002 were done before issues were created.
- Next issue: **AAI-004 Supabase local project**.

## One-time setup (Adrien)

1. **Branch protection on `main`** (Settings → Branches → Add rule): require a pull request (0 approvals, so the agent can merge its own green PRs), require status checks `lint-typecheck`, `unit`, `copy-safety`, `db`, `e2e-a11y`, `golden-mock`, `landing`, `secrets`; block force pushes. Branch protection needs the repo to stay public on a free GitHub plan.
2. **GitHub token for JARVIS**: a fine-grained personal access token scoped to `AdriHack07/AllergyAI` with *Contents: read/write*, *Pull requests: read/write*, *Issues: read/write*, *Actions: read*, *Commit statuses: read*, *Workflows: read/write* (needed only when a PR edits `.github/workflows/`). Give it to JARVIS as `GH_TOKEN` so `gh` and `git push` work.
3. **JARVIS machine**: Node 24, `corepack enable` (pnpm 10), Docker running, Supabase CLI, `gh`. Network access to npm, GitHub and Docker Hub/GHCR (Supabase images).
4. Optional now, needed by AAI-011/028: `ANTHROPIC_API_KEY` repository secret and a $50/month limit in the Anthropic Console (DECISIONS D3/D4). The product itself uses Claude for reports; that is separate from which agent writes the code.

## Nightly prompt for the agent

Use this as JARVIS's scheduled nightly task, with the repo checked out fresh (or `git fetch` + `git checkout main && git pull`) at the start:

> You are building AllergyAI autonomously in github.com/AdriHack07/AllergyAI. Read AGENTS.md, DECISIONS.md, BACKLOG.md, TESTING.md and docs/RUN-LOG.md first and follow them exactly. Adrien only decides taste (name, branding, visual design, copy tone), money, legal sign-off, and accounts/secrets only he can create. Decide implementation details yourself; record new ones in DECISIONS.md as `Proposed`.
>
> First, handle open PRs from earlier runs: merge any that are green and not `needs-human`; fix any that are red. Never start an issue that already has an open PR.
>
> Then loop until you run out of unblocked issues or time:
> 1. Pick the lowest-numbered BACKLOG issue whose dependencies are merged into `main`, that is not labelled `blocked`, and that does not depend on an unmerged `needs-human` PR.
> 2. Branch `aai-<n>-<slug>` from the latest `main`. Implement it with tests. Run the full local gate from AGENTS.md "Environment and tooling". Open a PR titled `AAI-<n>: <title>`, using the PR template, ticking every acceptance criterion with the command that proves it, and `Closes #<issue>`.
> 3. Wait for CI (`gh pr checks <pr> --watch`). If red, fix it on the branch. Never weaken a test, threshold, lint rule or CI gate. Never merge on red or pending CI.
> 4. If all required checks are green and the PR has no `needs-human` label, `gh pr merge <pr> --squash --delete-branch` and continue. Otherwise leave it open and move to the next independent issue.
> 5. If an issue needs something only Adrien can supply (DECISIONS.md "What only Adrien supplies"), label the issue `blocked`, comment exactly what is needed, and continue.
>
> At the end, append a dated entry to docs/RUN-LOG.md in its own PR (merge it on green): issues merged, PRs waiting for Adrien (`needs-human`), blocked issues and what unblocks each, proposed DECISIONS changes, and one batched "Needs Adrien" list. Don't repeat questions already answered in RUN-LOG or DECISIONS.

## Review loop

- Each morning Adrien reads the latest `docs/RUN-LOG.md` entry, open `needs-human` PRs and `blocked` issues.
- For safety copy, consent text, prompt changes, red-flag/banned-phrase changes or design questions, Adrien can hand the PR to Claude (the planner/reviewer) for a review before approving.
- Backlog or decision changes go through Claude and land as PRs to BACKLOG.md / DECISIONS.md.

## Realistic expectations

- V0 plus most of V1 is a good first week. V2 depends on the API key and the golden eval; V3 and the landing page take further runs.
- Things that always wait for Adrien: legal sign-off, store accounts and submission, the Open-Meteo commercial plan, domain/DNS, and every `needs-human` PR.
