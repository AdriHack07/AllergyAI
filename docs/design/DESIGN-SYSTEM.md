# Design system v1: "Clear Bloom"

Status: **Decided (Adrien), 2026-12-20** (DECISIONS D19). Visual reference: board "D4 · Clear Bloom, iOS and warm" in the directions canvas (https://claude.ai/artifact/SBWLoQXx4BWKb8vTX54aVt). This file is the source of truth; the canvas is a picture of it. Implementation: BACKLOG "Milestone Design" (AAI-045 to AAI-054).

**Flow v2 (DECISIONS D26):** what the screens are and how logging works changed on 2026-12-22. That is in [FLOW-V2.md](FLOW-V2.md). Colours, type, spacing and motion below stay valid; where the two files disagree on screens, components or copy, FLOW-V2.md wins.

**In one line:** an iOS-native app (large titles, inset grouped lists, segmented controls, floating glass tab bar) in a calm palette (warm stone, white, leaf green), made friendly by soft serif titles, a colourful severity scale, round symptom cards and warm words.

**What Adrien rejected on the way, so don't drift back:** outlines and borders on everything, boxes inside boxes, uneven spacing (read as "AI-generated"); bare hairline lists with no warmth (read as "blunt" and "Android"). The target is how a good iOS app feels: native structure, generous but consistent spacing, one layer of white surfaces on a tinted ground, warmth in type, colour accents and copy.

All values live in `apps/mobile/src/theme/`. Components never hard-code a colour, size, radius or duration.

## 1. Colour

Every text/background pair meets WCAG AA (4.5:1 body, 3:1 for 24 pt+). Add a colour only by adding it here.

| Token           | Light                      | Dark                  | Use                                                                               |
| --------------- | -------------------------- | --------------------- | --------------------------------------------------------------------------------- |
| `bg`            | `#F3F2EE` stone            | `#121412`             | Screen background (grouped background)                                            |
| `surface`       | `#FFFFFF`                  | `#1E211F`             | Cards, list groups, symptom cards                                                 |
| `text`          | `#1C1C1E`                  | `#F2F2EE`             | Primary text                                                                      |
| `textSecondary` | `#6C6C70`                  | `#A8ADA8`             | Subtitles, values, section headers, footnotes                                     |
| `primary`       | `#1E7A52` leaf             | `#5CC08F`             | Buttons, selection, active tab, charts, links                                     |
| `onPrimary`     | `#FFFFFF`                  | `#08261A`             | Content on `primary`                                                              |
| `primarySoft`   | `#E2F0E8` leaf mist        | `#1F3B2E`             | Selected symptom card, icon badges, pollen note, active tab pill (12 % `primary`) |
| `onPrimarySoft` | `#145238`                  | `#CDEBDC`             | Text on `primarySoft`                                                             |
| `fill`          | `#E5E4E0`                  | `#2A2D2B`             | Unselected filter chips, chart tracks, zero bars                                  |
| `separator`     | `#E6E4DF`                  | `#2E322F`             | 0.5 pt hairlines inside list groups only                                          |
| `neutralBadge`  | `#ECEBE7` / icon `#55555A` | `#2A2D2B` / `#C9CCC9` | Icon badges for neutral rows                                                      |
| `danger`        | `#C42B1C`                  | `#FF8A7A`             | Destructive text and icons                                                        |
| `dangerSoft`    | `#FDE7E4`                  | `#3A1F1B`             | Destructive icon badge                                                            |
| `dangerFill`    | `#B42318`                  | `#B42318`             | Emergency banner, destructive button fill (white text)                            |
| `chevron`       | `#BDBDC2`                  | `#5A5E5B`             | Disclosure chevrons (decorative)                                                  |
| `focus`         | `#E8A400`                  | `#F5C451`             | Keyboard focus ring (web)                                                         |
| `scrim`         | black 40 %                 | black 60 %            | Behind a sheet                                                                    |
| `backdrop`      | `#D8E8DF`                  | `#0A1510`             | Behind the logging popup, with the flower on it                                   |

**Severity scale** (lightness rises with severity, so it never depends on hue alone; the word is always shown):

| Level   | Light fill / text     | Dark fill / text      |
| ------- | --------------------- | --------------------- |
| 0 Fine  | `#FBE7A6` / `#4A3A05` | `#4A4326` / `#FBE7A6` |
| 1 A bit | `#BFE0CD` / `#1C1C1E` | `#2F5A44` / `#F2F2EE` |
| 2 Bad   | `#5FAE86` / `#1C1C1E` | `#4FA37A` / `#08261A` |
| 3 Awful | `#1E5C40` / `#FFFFFF` | `#A6E3C2` / `#08261A` |

Dark mode follows the system (`useColorScheme`).

## 2. Type

| Role                                     | Font                                                                         |
| ---------------------------------------- | ---------------------------------------------------------------------------- |
| Display (screen titles, hero numbers)    | **Fraunces 600** (soft serif, SIL OFL), bundled                              |
| Text                                     | System font: SF Pro on iOS/macOS; **Inter** bundled for Android and web      |
| Rounded (buttons, badges, small numbers) | `ui-rounded` (SF Pro Rounded) on iOS; **Nunito** bundled for Android and web |

Load bundled fonts with `expo-font` and the `@expo-google-fonts/*` packages (no runtime network).

| Token           | Font            | Size / line | Weight           | Tracking |
| --------------- | --------------- | ----------- | ---------------- | -------- |
| `largeTitle`    | Display         | 34 / 41     | 600              | -0.3     |
| `heroNumber`    | Display         | 44 / 46     | 600              | -0.5     |
| `headline`      | Text            | 17 / 22     | 600              | -0.4     |
| `body`          | Text            | 17 / 22     | 400              | -0.4     |
| `callout`       | Text            | 16 / 21     | 400              | -0.3     |
| `subhead`       | Text            | 15 / 20     | 400              | -0.2     |
| `footnote`      | Text            | 13 / 18     | 400              | 0        |
| `sectionHeader` | Text, uppercase | 13 / 18     | 400              | 0        |
| `button`        | Rounded         | 17 / 22     | 700              | 0        |
| `tabLabel`      | Text            | 10 / 12     | 500 (700 active) | 0        |

On Android and web only Inter 400 and 600 are bundled, so `tabLabel` renders 500 as 400 and 700 as 600.

Text scales with the system size (Dynamic Type); layouts must hold at 200 %.

## 3. Spacing and shape

4 pt grid. Use only these steps: 2, 4, 8, 10, 12, 14, 16, 20, 24, 26.

- **Screen:** side margin 16 for surfaces, 20 for titles and section headers (iOS inset). Content starts below the safe area; the large title sits 8 below it.
- **Inside a group:** 8–10 between items. **Between groups:** 26 above a section header, 7 between header and its group. **Before the floating button:** 12.
- **Corner radii (continuous corners on iOS):** list groups and cards 22; symptom cards 24; icon badges 8 (square) or full (circle); buttons, chips, severity pills and the tab bar fully round.
- **Heights:** list rows ≥ 48; symptom cards 88; severity pills 44; primary button 52; filter chips 34 (with a 44 hit area); tab bar 62.
- **Layers:** `bg` → one level of `surface`. Never a card inside a card, never a border around a surface. The only shadows: the floating tab bar, the primary button (soft `primary` glow) and the selected segment in system segmented controls.

## 4. Components

| Component               | Spec                                                                                                                                                                                                                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LargeTitle`            | Optional eyebrow (`subhead`, secondary: time-of-day greeting on Log), `largeTitle`, optional subtitle (`callout`, secondary).                                                                                                                                                          |
| `ListGroup` / `ListRow` | Inset grouped list: `surface`, radius 22. Row: optional 30 pt icon badge, label (`body`), value (`body`, secondary), chevron. Hairline `separator` inset to the label. Destructive row: `danger` text with `dangerSoft` badge.                                                         |
| `SectionHeader`         | `sectionHeader` style, 20 from the screen edge.                                                                                                                                                                                                                                        |
| `SymptomCard`           | 2-column grid, gap 10. `surface`, radius 24, 88 tall, 32 pt circular icon badge top left, label (`headline`) bottom left. Selected: `primarySoft` background, badge filled `primary` with white icon, 22 pt `primary` check circle top right.                                          |
| `SeverityPicker`        | Four full pills in a row, gap 8, filled with the severity scale, word always visible. Selected: check icon before the word, weight 700, and a 2 pt `text` ring outside a 2 pt `bg` gap.                                                                                                |
| `Chip` (filters)        | Full pill, 34 tall; selected `primary` / `onPrimary`, otherwise `fill` / `text`.                                                                                                                                                                                                       |
| `InfoNote`              | `primarySoft` rounded rect (radius 18), 20 pt icon, `subhead` in `onPrimarySoft`. Used for the daily pollen note on Log.                                                                                                                                                               |
| `EpisodeRow`            | In a `ListGroup` per day. 36 pt severity circle (scale colour, level number in Rounded 800), symptoms (`headline`), "`Severity word` · top context" (`subhead`, secondary), time right, chevron.                                                                                       |
| `MetricCard`            | Health-style card: `surface`, radius 22, header row (17 pt `primary` icon + category in `primary` 600, "Last 8 weeks" secondary, chevron), `heroNumber` + unit, then the chart.                                                                                                        |
| `BarChart`              | Vertical bars, gap 7, radius 5, `primary`; zero weeks a 4 pt `fill` stub; first and last week labels only (`caption`). The text summary stays for screen readers.                                                                                                                      |
| `BackButton`            | Chevron and the name of the screen it leads to, `primary`, above the large title on screens opened from a tab (report).                                                                                                                                                                |
| `PrimaryButton`         | Full pill, 52 tall, `primary`, `button` type, check icon before "Save it"; floats 12 above the tab bar on Log.                                                                                                                                                                         |
| `TabBar`                | Floating capsule, 16 from the sides, 24 from the bottom, 62 tall: `surface` at 78 % with background blur (solid `surface` where blur is unsupported), soft shadow. Active tab sits in a 12 % `primary` pill with a filled-weight icon. Labels hide under 320 pt width (existing rule). |
| `Icon`                  | One `react-native-svg` set, 24 grid, 1.8–2.2 stroke, round caps (see the canvas for the shapes). No emoji, no text glyphs. Decorative icons are hidden from screen readers.                                                                                                            |
| `DemoMarker`            | A small `primarySoft` capsule at the top of every tab reading the existing demo copy. Replaces the purple bar.                                                                                                                                                                         |
| `EmergencyBanner`       | Unchanged copy and position. `dangerFill`, white Text 600, full width, radius 18, appears instantly with no animation, always first on screen.                                                                                                                                         |

## 5. Motion

iOS springs: quick, a little bouncy, never slow. Use React Native `Animated` with the native driver (no extra library) and `expo-haptics` (no-op on web).

| Moment                       | Motion                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------- |
| Press on a card, chip or row | Scale 0.97, spring back (`tension 300, friction 20`)                                |
| Select a symptom             | Card springs 0.96 → 1.02 → 1 (220 ms); check circle pops from 0.6; selection haptic |
| Pick a severity              | Ring springs to the new pill (180 ms); light haptic                                 |
| Save                         | Label morphs into the check for 900 ms, then the success state; success haptic      |
| Patterns bars                | Grow from 0 with a 40 ms stagger, 320 ms each, first view only                      |
| Screen content               | Fade and 8 pt rise, 220 ms, first mount only                                        |

With Reduce Motion on (`AccessibilityInfo.isReduceMotionEnabled()`, `prefers-reduced-motion` on web) render final states only. Nothing waits for an animation to become usable.

## 6. Copy

Warm and a little playful in neutral moments. Plain and serious for the emergency message, red flags, consent, deletion, data errors and the report's limits (those keep today's wording). The banned-phrase list applies everywhere.

| Key                                            | EN                                                        | DE                                                                 |
| ---------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------ |
| Greeting (eyebrow)                             | Good morning / Good afternoon / Good evening              | Guten Morgen / Guten Tag / Guten Abend                             |
| Log title                                      | How are you feeling?                                      | Wie geht's dir gerade?                                             |
| Log subtitle                                   | Tap everything that's bothering you.                      | Tipp an, was dich gerade plagt.                                    |
| Pollen note (only when a pollen level is high) | {{pollen}} is high around {{place}} today. Tissues handy? | {{pollen}} ist heute rund um {{place}} stark. Taschentücher dabei? |
| Severity question                              | How strong?                                               | Wie stark?                                                         |
| Save                                           | Save it                                                   | Speichern                                                          |
| Tabs                                           | Log · Days · Patterns · Report · You                      | Eintragen · Tage · Muster · Bericht · Du                           |
| Timeline title                                 | Your days                                                 | Deine Tage                                                         |
| Timeline footnote                              | Tap an episode to see the weather and pollen around it.   | Tipp auf einen Eintrag, um Wetter und Pollen dazu zu sehen.        |
| Trends title                                   | Patterns                                                  | Muster                                                             |
| Settings title                                 | You & your data                                           | Du & deine Daten                                                   |
| Profile card                                   | Your profile                                              | Dein Profil                                                        |
