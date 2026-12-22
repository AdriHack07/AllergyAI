# Delight backlog (ship later)

Status: **parked by Adrien, 2026-12-20.** These make AllergyAI lovable and memorable, but none is needed for the MVP. Do not build them until Adrien moves one into `BACKLOG.md` as a numbered AAI issue. They build on the Clear Bloom design system (`docs/design/DESIGN-SYSTEM.md`).

Rules that apply to every item: the safety and science rules in `AGENTS.md` (no causal or diagnostic wording, banned phrases, red flags first), Reduce Motion respected, nothing delays input, and the emergency message is never covered or animated.

1. **Opening moment (Adrien's idea).** Each time the app opens, a short animation makes the user feel welcome: a leaf unfolds into a small bloom, today's pollen specks settle into the sky header, and the greeting fades in. About 1.2 s, once per cold start (or once per day), never blocking: the screen is usable from the first frame and a tap ends it. With Reduce Motion it is a simple fade. With a red flag pending, the emergency message shows first and the animation is skipped.
2. **Living sky.** The top of Log is a soft illustration of today's real air. Pollen drifts as specks whose density follows the level, and the light follows the time of day.
3. **Clear-day garden.** Each "I feel fine" check-in (AAI-044) grows a leaf on a small plant. It celebrates good days and adds counterevidence the report needs.
4. **Clue cards.** The report shows each possible trigger as a card that flips: the hunch on the front, the evidence for and against on the back. "Next logging step" becomes a gentle mission ("Log the next 3 mornings and we'll compare").
5. **Your allergy year.** A tree-ring view that fills with episodes month by month: a shareable portrait of your seasons.
6. **Sunday breather.** A five-card weekly recap ("3 sneezy mornings, 4 clear days, birch was loud on Tuesday"). Describes what happened, never why.
7. **Tomorrow's air.** The evening greeting mentions tomorrow's forecast pollen around you. In-app only (push notifications are out of scope).
8. **One-tap logging.** (The widget moved into the MVP on 2026-12-22: BACKLOG AAI-110.) A home screen quick action ("Sneezing now"), with a keyboard shortcut on web, that log with current context in one tap.
9. **Copy that remembers, without guilt.** Lines like "First sneeze since Tuesday, hope it's a short one." No streaks, no red badges, never shame a missed week.
10. **Appointment one-pager.** A clean summary page to bring to a doctor: what was logged, when, and the air at the time. Framed as notes for a conversation, never a diagnosis.
11. **Signature feel.** A soft "petal" sound and haptic on save, and an app icon leaf that changes colour with the season.
12. **Rich haptics, Duolingo-style (Adrien's idea).** Haptics everywhere they can add joy: a crisp tick on every selection, a rising pattern as severity goes up, a bouncy success pattern on save, a gentle double tap when a new leaf grows in the garden, a celebratory pattern for milestones. Uses iOS Core Haptics patterns where available (custom patterns, not only the three presets), `expo-haptics` presets elsewhere, no-op on web. Respects the system haptics setting, and red-flag and emergency screens stay haptic-free except one firm alert.
