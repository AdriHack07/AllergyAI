# Prompt changelog

Prompt versions are immutable once merged. A change creates a new `vN/` folder, and after v1 is merged every prompt PR is labelled `needs-human` (AGENTS.md rule 4).

## v1 (AAI-008)

- `system.md`: role, data-not-instructions rule, cautious wording, no treatment advice, red flags left to code, locale handling, JSON only.
- `data-block.md`: delimits the evidence record in an `<evidence_record>` block with `{{EVIDENCE_JSON}}` and `{{LOCALE}}` placeholders.

## v2 (AAI-172)

- Reads the deeper evidence record (`features-2`): symptom days against other days, the highest band allowed, why a band is held back, overlaps, severity, symptoms, time of day, days left out, known allergies.
- Gives a fixed order of work: rank, explain with numbers, evidence, counterevidence, confounders, every gap in the data, one next step.
- New safety lines: never suggest seeking out or avoiding something to test a reaction, no comment on medicine taken, no outside knowledge about seasons or cross-reactions.
- The injection, wording, medicine and red-flag rules of v1 are unchanged.
