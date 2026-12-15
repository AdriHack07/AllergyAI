# Prompt changelog

Prompt versions are immutable once merged. A change creates a new `vN/` folder, and after v1 is merged every prompt PR is labelled `needs-human` (AGENTS.md rule 4).

## v1 (AAI-008)

- `system.md`: role, data-not-instructions rule, cautious wording, no treatment advice, red flags left to code, locale handling, JSON only.
- `data-block.md`: delimits the evidence record in an `<evidence_record>` block with `{{EVIDENCE_JSON}}` and `{{LOCALE}}` placeholders.
