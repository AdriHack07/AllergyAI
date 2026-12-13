## AAI-NNN: Title

Closes #

### Acceptance criteria

<!-- Copy every AC from BACKLOG.md and tick it with the command that proves it. -->

- [ ] AC … — `command`

### Definition of done (AGENTS.md)

- [ ] Every acceptance criterion above is met and ticked with its proving command.
- [ ] `pnpm lint && pnpm typecheck && pnpm test` pass locally and in CI.
- [ ] `pnpm check:phrases` and `pnpm check:i18n` pass.
- [ ] DB changes: migration + RLS policy + pgTAP test; `supabase test db` passes. (or n/a)
- [ ] UI changes: screenshots attached; axe check on touched screens has zero serious/critical violations. (or n/a)
- [ ] No new secrets, no new trackers, no raw free text or precise location in logs.
- [ ] Docs updated if behaviour changed.
- [ ] All required CI checks are green.

### needs-human?

<!-- Label needs-human and do not merge if this touches: config/banned-phrases.json, config/red-flags.json,
consent or red-flag copy, packages/llm/prompts/** after v1, destructive migrations, legal pages,
secrets/infra/CI permissions, or anything DECISIONS.md lists as Adrien's call. -->

- [ ] Not needed / [ ] Labelled `needs-human` because …
