# KICKOFF.md — Handing AllergyAI to an autonomous agent

## Before the first overnight run (Adrien, ~1 hour)

1. Merge this kit into `main`.
2. In GitHub → Settings → Branches, protect `main`: require PRs and these status checks: `lint-typecheck`, `unit`, `copy-safety`, `db`, `e2e-a11y`, `golden-mock`, `landing`, `secrets`. Allow squash merge. Create labels `needs-human`, `blocked`, `legal-approved`, `milestone:V0`, `milestone:V1`, `milestone:V2`, `milestone:V3`, `milestone:landing`.
3. Add the `ANTHROPIC_API_KEY` repository secret and set a $50/month spend limit in the Anthropic Console (DECISIONS D3/D4). Without it, everything except the live eval still runs.
4. Read DECISIONS.md and override anything you disagree with. Especially D6 (MDR flag) and D9 (merge policy).
5. Everything else in "What only Adrien supplies" can come later; the agent labels dependent issues `blocked` and keeps going.

## Kickoff prompt for the agent

Paste this into a Claude Code session (or a scheduled task) with the repo attached:

> You are building AllergyAI autonomously. Read CLAUDE.md, DECISIONS.md, BACKLOG.md and TESTING.md first and follow them exactly.
> Loop until you run out of unblocked issues or time:
> 1. Pick the lowest-numbered BACKLOG issue whose dependencies are merged and that is not `blocked` or waiting on a `needs-human` PR.
> 2. Create branch `aai-<n>-<slug>`, implement it with tests, run the checks locally, open a PR titled `AAI-<n>: <title>` whose body ticks each acceptance criterion with the command that proves it.
> 3. Wait for CI. If red, fix it. Never weaken a test or threshold. Never merge on red or pending CI.
> 4. If green and no `needs-human` label, squash-merge and continue. Otherwise move on to the next independent issue.
> 5. If you need something only Adrien can supply, label the issue `blocked`, comment exactly what is needed, and continue.
> At the end, write `docs/RUN-LOG.md` (append): issues merged, PRs waiting for Adrien, blocked issues and what unblocks them, and any proposed DECISIONS changes.

## Realistic expectations

- One night will not finish all 43 issues. V0 plus most of V1 in a first run is a good outcome; V2 depends on the API key and the golden eval; V3 and the landing page take further runs.
- Things that will always wait for you: legal sign-off, store accounts and submission, Open-Meteo commercial plan, domain/DNS, and every `needs-human` PR (safety copy, consent text, prompt changes after v1).
- Check each morning: `docs/RUN-LOG.md`, open PRs labelled `needs-human`, and issues labelled `blocked`.
