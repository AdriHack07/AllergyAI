# Flow v2: four tabs and two-tap logging

Status: **Decided (Adrien), 2026-12-22** (DECISIONS D26). Tappable reference: [prototype/flow-v2.html](prototype/flow-v2.html) (open it in a phone-sized browser; sample data only). This file is the source of truth; the prototype shows the feel. Implementation: BACKLOG "Milestone Flow v2" (AAI-070 to AAI-074). Colours, type, spacing and motion come from [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).

**Why:** the first build worked but felt like a web form. Logging took a long scroll and a Save button, five tabs overlapped, and texts explained what the screen should have shown.

## 1. Rules

- A screen fits a phone without scrolling where it can (reference 390 × 664, Safari on a small iPhone). Long lists, large text sizes and very small phones may scroll; content is never cut off.
- Tap instead of type, defaults instead of questions. Everything beyond "how bad" and "what" is optional and comes after saving.
- Popups are for logging and editing only. Looking at data happens on the page.
- No explaining sentences where a label or the layout can say it. Safety, consent and legal texts are the exception and keep their approved wording.

## 2. Tabs

Each tab answers one question.

| Tab (EN / DE) | Route | Question | Replaces |
|---|---|---|---|
| Today / Heute | `/log` | How am I now? | Log |
| History / Verlauf | `/timeline` | What happened? | Days |
| Analysis / Analyse | `/trends` | What might be behind it? | Patterns; the report opens from here (`/report`) |
| Profile / Profil | `/settings` | My settings and data | You |

Routes keep their names, so links and guards keep working.

## 3. The four faces

One scale everywhere, stored as severity 0 to 3. The word is always shown with the face.

| Level | EN | DE | Face |
|---|---|---|---|
| 0     | Fine  | Gut       | closed happy eyes, smile (fill `#FBE7A6`, dark `#4A4326`) |
| 1 | A bit | Leicht | dots, straight mouth |
| 2 | Bad | Schlimm | worried brows, wavy mouth |
| 3 | Awful | Furchtbar | closed eyes, frown, two tears |

Levels 1 to 3 use the severity scale colours, from apricot to terracotta. Green means something to tap, so it never stands for symptoms. An episode always has level 1 to 3; "Fine" stores a symptom-free check-in, not an episode. Older episodes stored with level 0 stay readable.

## 4. Today and logging

**Today** holds the greeting, "How are you feeling?", a flower that mirrors the state (happy, straight, worried, crying) and the four faces. Nothing else, except one card while symptoms last: face, symptoms, "since 08:42" and the button **It's over**, which stores the duration.

- **Fine:** one tap saves a check-in. The title says so. Tapping Fine again takes it back.
- **After saving,** good day or bad: "What else was there today?" with the five "Around you" chips, "A cold", "Allergy medicine" (AAI-170) and "None of these". Optional, each tap saves at once, gone on the next visit (AAI-152). While it stands beside the "It's over" card, the flower steps aside so the page fits.
- **The first goal** (AAI-192): until the fifth day with an entry, saving also shows a face for each day so far and "Day 2 of 5". The days need not be in a row, and a gap costs nothing. On the fifth day a button opens the look back (`/first-days`): the five faces, how many days were fine, the most frequent symptom, and what is still needed to compare. It uses only what the person entered and names nothing that could be a trigger. Free for everyone; gone from the sixth day.
- **A bit, Bad, Awful:** opens the logging popup with that face chosen.

**The logging popup** is a bottom sheet with an x (also: drag down, tap outside, Escape).

1. Title: "What's bugging you?", then "Saved" with a check once stored.
2. Faces for level 1 to 3, so the strength can be corrected.
3. The person's five most-used symptoms (fixed common order until there is history) and **Other**, which lists the rest.
4. Buttons **Location**, **Time**, **Note**. Each opens its own small sheet; once set, the button shows the value. The exact start uses the system's date and time picker, never typed text; how long it lasted is one tap (15 min to 24 h). "Around you" (outdoors, animals, food, cleaning products, new cosmetics) sits in Location.
5. At Awful: the button "Trouble breathing or swelling?", which opens the emergency message.

Behaviour:

- The first symptom tap saves. There is no Save, Undo or Done button. Later taps update the same episode. Closing keeps what was saved.
- Removing the last symptom of a new entry removes the entry. When editing an older one, at least one symptom stays.
- Popups slide in and out. What was entered is kept the moment a popup starts to close, and an emergency message never waits for an animation.
- Times and dates follow the phone: its region's date order and its 24-hour switch. Durations of an hour or more are shown in hours.
- Editing from History uses the same popup, titled "Edit".
- **Safety:** red flags are checked in code on every change (symptoms and notes). A new red flag shows the emergency message at once, above everything, without animation, with the approved text. This includes the first tap on a red-flag symptom.
- A failed save says so in the popup and keeps the choices. Offline saves use the existing outbox.

## 5. History

- Header: month name and arrows. Below it one week as faces with weekday and date; swipe or use the arrows. Tapping the month name opens the month calendar in place of the week; picking a day closes it.
- The chosen day's entries sit below in full: face, symptoms, strength, time, duration, the overall pollen level (none, low or high), air quality, temperature and humidity, "At home" (other places are stored without a name), exposures, note, sync and red-flag markers. No detail popup. The pollen type is left out on purpose (§6).
- "…" on an entry opens Edit and Delete inside the entry (Delete asks first, existing wording).
- An entry stays on the day it was where it was logged. After travelling west that day can be after today here; the calendar then reaches it, and only later days are off.
- A day without entries says "You felt fine" (check-in) or "Nothing logged". For today and the six days before, "Nothing logged" comes with the button **I felt fine**, which stores a check-in for noon of that day. Older days are not offered: that would be guessing.

## 6. Analysis

Descriptive numbers from code, no AI. Filters: symptom, and the last 4, 8 or 12 weeks.

- **The answer first** (AAI-190): the possible trigger with the most evidence opens the page, with both counts, the dates covered and the confidence. Under it, always in view, the "not a diagnosis" line; then period, chart and the other possible triggers. Without enough evidence nothing is put forward: the page opens with what is still needed, or with the chart. The free version opens with its locked card instead.
- **Weekly chart:** episodes a week, and under it the average of the main pollen type, meaning the one that stands out most in the period, on its own scale, sharing the time axis. Tapping a week shows its numbers.
- **Possible triggers:** for each factor, two bars: how many episodes it was there for, and on how many fine days ("14 of 23", "2 of 11"). Always counts, never bare percentages, and only entries that recorded the factor count: an entry that never answered "Around you" says nothing about exposures. With fewer than 8 fine days, pollen, weather and air quality are also compared with days without an entry, shown as "2 of 31 other days". Next to the name, the confidence band in words.
- **Detail page** (pushed, swipe back): both counts, how strong it felt at low, medium and high levels, what speaks against it, what it is hard to separate from, the dates covered, limits.
- The row "Full report" opens the AI report.
- The line "This is not a diagnosis. These patterns can be wrong. If you are worried, talk to a doctor." is always on the page.

**Free and paid** (Adrien, 2026-12-22): the analysis is what people pay for, so the free version must not show which trigger goes with the episodes.

- Paid: the possible triggers, their detail pages, the pollen part of the weekly chart, the full report, and the pollen type on History entries. Locked parts are not rendered at all, so nothing leaks to screen readers.
- Free: logging, History, the weekly episode count, both filters, the "not a diagnosis" line.
- Never behind the paywall: the emergency message, deleting data, and the export, which stays complete because people have a right to their own data.
- The locked state never hints at a result or promises to find an allergy.

**Before there is enough to compare** (`MIN_EPISODES` and `MIN_FINE_DAYS` in `src/premium/config.ts`), a card shows both counts as faces filling up, for free and paid users alike. While home is not set, a row leads to it, because fine days get their weather from there.

**Band, set in code** (`packages/core`): `insufficient` with fewer than 3 matching episodes, fewer than 3 fine days with data, or when the factor is not more common in episodes than on fine days. `moderate` only from 6 matching episodes, present in at least 60 % of episodes and less than half as common on fine days. Everything else is `low`. There is no `high`. These counts, by day, are an upper limit: a band drops when the difference could be coincidence or another factor explains it, and the detail page says so (DECISIONS D61, D63).

## 7. Profile

A short list without the profile card: language, units, home, reminder and known allergies with their values, Premium, privacy, your data, sign out. Each row opens its own page (`/profile/<page>`) by push. Export and delete are under "Your data".

## 8. First run and reminder

Welcome, consent, the usage question where counting is built in (AAI-114), then two optional questions, each on its own screen with **Not now**, then Today. Every later start opens Today directly.

Welcome also leads to a **sample analysis** (AAI-191), as does the Analysis tab until it has an answer of its own. Its entries are made up and it says so twice, in a tag and in the line under the title. They run through the same code as real ones, so the sample can't promise more than the app does. It never reads the person's entries, so it needs no consent.

1. **Where's home?** "Use my location" is the one green button; or search for a city. Choosing saves and goes on. It is asked because "Fine" is one tap and has no place of its own.
2. **When should we ask?** Four times to pick from, 6 PM chosen. Only the button "Remind me at 6 PM" opens the system's permission question. A "no" there goes on to Today without a reminder.

The reminder is one notification a day, planned on the phone (no server, no push). A day with an entry stays quiet; an entry made in the widget (§9) counts once the app has been opened. The text names no symptom, because it can show on the lock screen. After 14 days without opening the app it stops. Profile > Reminder changes the time or switches it off. Tapping it opens Today, wherever the app was left. Where nothing can be planned (web), the question and the row are left out; the demo shows them and says that nothing will ring.

## 9. The iPhone widget

DECISIONS D41, BACKLOG AAI-120.

- **Medium:** "How are you feeling?" and the four faces. Fine saves at once. A bit and Bad ask "What's bugging you?" with the person's four most-used symptoms and **Other**; a tap saves. Then it shows the face, "Saved, 08:42", the symptom and **Log again**. After at most an hour it asks again by itself.
- **Awful** and **Other** open the logging popup in the app with that face chosen.
- **Small** and the round **Lock Screen** widget open Today.
- Before consent it says "Open the app to start". It never shows past entries, places or possible triggers.
- The faces are PNG copies: run `node scripts/render-widget-faces.mjs` after changing `Face.tsx` or its colours.

Usage data and A/B tests get their own spec.
