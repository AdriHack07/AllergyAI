# Landing page v2: "One day with AllergyAI"

Status: **Decided (Adrien), 2026-12-20** (DECISIONS D21). Visual reference: board "Landing page · final v2" in the directions canvas (https://claude.ai/artifact/SBWLoQXx4BWKb8vTX54aVt), with screenshots committed next to this file: [`landing/landing-desktop-1440.jpg`](landing/landing-desktop-1440.jpg) and [`landing/landing-mobile-390.jpg`](landing/landing-mobile-390.jpg). This file is the source of truth, and the pictures show what it looks like. Implementation: BACKLOG "Milestone Landing v2" (AAI-055 to AAI-064).

Colours, type and shapes come from `DESIGN-SYSTEM.md` (Clear Bloom, D19). This file only adds what the landing page needs.

## 0. What every visitor must get

Adrien's four messages, one per section, in this order:

1. **What's your allergy?** The page is about making sense of _your_ allergies.
2. **Takes 5 seconds.** Logging is quick.
3. **We capture the environment.** Every entry gets pollen, weather and air data.
4. **We're honest.** Possible triggers with the evidence, never a verdict.

Two more support them: **see your patterns** (statistics) and **your data stays yours** (privacy). Everything else (FAQ, the "is / is not" list) moves off the home page to `/faq/`.

**What Adrien rejected on the way, so don't drift back:** clutter and many small tricks; tags tilted at random angles floating over visuals; pollen drawn as spiky dots (they read as viruses); dandelion clip art; the same zig-zag template with a tiny app picture repeated four times; the slogans "The air comes with it" and "What's behind your allergies?"; a "five seconds" visual that doesn't look like logging; a messy map; obsessing over the 1 km location rounding in the privacy section.

**What he loved:** the playful version's feel (tilted hero phone, green italic keyword with a hand-drawn underline, colours, left/right rhythm, real CTAs); the giant-app version's simplicity and its statistics visual; the illustrated little world, made alive with a story you follow as you scroll.

## 1. The story

The page follows one day in birch season. Each section has a small white caption pill (icon + time) above its headline. The illustrated world behind the visuals changes with the time of day.

| #   | Section      | Caption                     | World                 | Visual                                            |
| --- | ------------ | --------------------------- | --------------------- | ------------------------------------------------- |
| 1   | Hero         | 07:30 · Birch season starts | dawn                  | the app's Log screen in a phone frame, tilted −4° |
| 2   | Log          | 08:40 · First sneeze        | morning               | 3-step logging card                               |
| 3   | Full picture | 08:40 · Behind the scenes   | — (map)               | map + readings sheet                              |
| 4   | Patterns     | Every week                  | — (mint stage)        | "Your spring" chart + 2 tiles                     |
| —   | Mid CTA      | —                           | —                     | yellow band                                       |
| 5   | Honest       | Six weeks later             | evening               | evidence card                                     |
| 6   | Privacy      | Every night                 | night                 | "Your data" card                                  |
| 7   | Closing CTA  | —                           | green band with hills | —                                                 |
| —   | Footer       | —                           | —                     | 112 strip, links                                  |

Layout: max width 1160 px, 24 px side margins. Sections 2–6 alternate text and visual (visual left on 2, 4, 6; right on 3, 5). Under 900 px the visual stacks below the text. Section spacing `clamp(96px, 11vw, 160px)`.

## 2. Copy

All copy goes in `apps/web/src/content/{en,de}.json` and must pass `pnpm check:phrases`. The keyword in each headline is `<em>`: Fraunces italic, `primary` colour. The emergency text keeps its current wording.

| Key                | EN                                                                                                                         | DE                                                                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| hero.caption       | 07:30 · Birch season starts                                                                                                | 07:30 · Die Birkenblüte beginnt                                                                                                    |
| hero.heading       | Make sense of your _allergies_.                                                                                            | Versteh deine _Allergien_.                                                                                                         |
| hero.lead          | Log how you feel in seconds. AllergyAI adds the pollen, weather and air around you, and shows possible patterns, honestly. | Notier in Sekunden, wie es dir geht. AllergyAI ergänzt Pollen, Wetter und Luft um dich herum und zeigt mögliche Muster, ehrlich.   |
| hero.cta (primary) | Get notified at launch                                                                                                     | Zum Start benachrichtigen                                                                                                          |
| hero.ctaSecondary  | See how it works                                                                                                           | So funktioniert's                                                                                                                  |
| hero.status        | In development. Not in app stores yet.                                                                                     | In Entwicklung. Noch nicht in den App Stores.                                                                                      |
| log.caption        | 08:40 · First sneeze                                                                                                       | 08:40 · Erstes Niesen                                                                                                              |
| log.heading        | Log it in _five seconds_.                                                                                                  | In _fünf Sekunden_ notiert.                                                                                                        |
| log.lead           | Tap what you feel, pick how strong it is, done. Then get back to your morning.                                             | Tipp an, was du spürst, wähl, wie stark, fertig. Dann weiter mit deinem Morgen.                                                    |
| context.caption    | 08:40 · Behind the scenes                                                                                                  | 08:40 · Im Hintergrund                                                                                                             |
| context.heading    | Every entry gets the _full picture_.                                                                                       | Jeder Eintrag bekommt das _ganze Bild_.                                                                                            |
| context.lead       | For each entry we add 14 pollen, weather and air-quality readings for where you were, from public data.                    | Zu jedem Eintrag ergänzen wir 14 Werte zu Pollen, Wetter und Luftqualität für den Ort, an dem du warst, aus öffentlichen Daten.    |
| patterns.caption   | Every week                                                                                                                 | Jede Woche                                                                                                                         |
| patterns.heading   | See your _patterns_.                                                                                                       | Sieh deine _Muster_.                                                                                                               |
| patterns.lead      | Watch your weeks add up: when symptoms come, which ones, and what the air was doing.                                       | Sieh, wie sich deine Wochen zusammenfügen: wann Beschwerden kommen, welche, und wie die Luft dabei war.                            |
| midCta.heading     | Spring is coming. Be ready.                                                                                                | Der Frühling kommt. Sei bereit.                                                                                                    |
| midCta.body        | Hear first when AllergyAI opens, in time for pollen season.                                                                | Erfahr es zuerst, wenn AllergyAI startet, rechtzeitig zur Pollensaison.                                                            |
| honest.caption     | Six weeks later                                                                                                            | Sechs Wochen später                                                                                                                |
| honest.heading     | _Honest_ about what it knows.                                                                                              | _Ehrlich_ in dem, was es weiß.                                                                                                     |
| honest.lead        | AllergyAI shows possible triggers, what fits, what doesn't, and what is still missing. It is not a diagnosis.              | AllergyAI zeigt mögliche Auslöser, was dafür spricht, was dagegen, und was noch fehlt. Es ist keine Diagnose.                      |
| privacy.caption    | Every night                                                                                                                | Jede Nacht                                                                                                                         |
| privacy.heading    | Your data _stays yours_.                                                                                                   | Deine Daten _bleiben deine_.                                                                                                       |
| privacy.lead       | Nothing is analysed until you agree. No ads, no tracking, and you can export or delete everything, any time.               | Nichts wird ausgewertet, bevor du zustimmst. Keine Werbung, kein Tracking, und du kannst alles jederzeit exportieren oder löschen. |
| privacy.cta        | Read our privacy promise                                                                                                   | Unser Datenschutz-Versprechen                                                                                                      |
| notify.heading     | Be there when it _blooms_.                                                                                                 | Sei dabei, wenn es _blüht_.                                                                                                        |
| notify.body        | (keep current notify.body until AAI-041 ships)                                                                             | (bleibt bis AAI-041)                                                                                                               |

Visual labels (map sheet, chart, cards) are in §4. "Get notified at launch" appears as the hero's primary CTA (`data-cta="primary"`, exactly one per page, AAI-040 test unchanged) and again as secondary CTAs (`data-cta="secondary"`) under section 2, in the mid CTA band and in the closing band. All of them link to `#notify`.

## 3. Look

- **Background** `bg` stone; visuals sit in 44 px-radius panels; white cards inside use 24–28 px radius and one soft shadow (`0 24px 40px rgba(20,60,40,.16)`) as the only depth.
- **Headlines** Fraunces 600, h1 `clamp(56px, 7.2vw, 96px)`, h2 `clamp(42px, 4.8vw, 62px)`, line height ~1.0, letter spacing −0.03em. **Body** Inter 400, `clamp(19px, 1.6vw, 22px)`, colour `#45454A`, max 32ch.
- **Hero keyword underline:** a hand-drawn SVG stroke (`#5FAE86`, 6 px, round caps) under "allergies" only.
- **Buttons:** primary = `primary` pill, 60 px tall, white bold text, soft green shadow. Secondary = `primarySoft` pill with `onPrimarySoft` text. No outlines.
- **Illustration accents** (illustrations only, never text): sun `#F7EBC1`, pollen `#F2C94C` with stroke `#C9971F` and pale pores `#FBE7A6`; greens `#E2F0E8 #BFE0CD #8FCBAA #5FAE86 #1E7A52 #145238`; night sky `#145238`→`#0F3A28`, moon `#F7EBC1`.
- **Pollen grains** are smooth yellow circles with a darker rim and three small pale pores (like birch pollen under a microscope). Never spikes.
- **The world** is one inline SVG component per time of day: rolling hills, 1–3 birches (white trunk, dark marks, hanging yellow catkins that release grains), round trees, grass with seed heads, a cloud, the sun (dawn/morning/evening) or moon and stars (night), a small house at night. Flat shapes, no outlines, no gradients except the sky.
- No tilted tags or stickers. The only tilted element is the hero phone.

## 4. Visuals

All app pictures are HTML/SVG drawn in code (no screenshots), marked `aria-hidden` with a one-line `aria-label` summary on the wrapper, and use **example data** with a small "Example" label in the corner of each visual. They follow the Clear Bloom components.

1. **Hero phone:** the Log screen (greeting "Good morning", title "How are you feeling?", pollen note "Birch pollen is high around Vienna today. Tissues handy?", 4 symptom cards with Sneezing and Itchy eyes selected, severity pills with Moderate selected, Started/Location rows, "Save it" button, tab bar). In AAI-059 this becomes interactive.
2. **Log card** (3 numbered steps on one white card): ① "Tap what you feel": Sneezing tile selected with a check badge (no dot or ring), Itchy eyes unselected. ② "How strong?": the 4 severity pills. ③ "Done": a green "Saved" bar with a "0:05" timer chip.
3. **Map** (panel 640 px tall): a simple map in the top ~60 % (`#EEF1EA` ground, one river, one horizontal and one vertical road, two park blocks, one soft yellow pollen glow centred on a pin, three wind arrows in a neat row top right, six pollen grains evenly spaced on a ring around the pin), a segmented control "Pollen · Wind · Air" top left. Bottom sheet (white, 32 px top radius): "Sneezing · 08:40" + pill "14 readings added", then three hairline rows with icon badges: Pollen "6 types" "Birch high · Grass low · 4 more none"; Weather "5 readings" "14 °C · 62 % humidity · 11 km/h wind"; Air quality "3 readings" "Good · fine dust low". The 14 readings are the ones `packages/providers` fetches today: 6 pollen (alder, birch, grass, mugwort, olive, ragweed), 5 weather (temperature, humidity, wind, precipitation, pressure), 3 air (European AQI, PM2.5, PM10). If that list changes, change the copy.
4. **Patterns** (mint `primarySoft` stage): "Your spring · 8 weeks" card with legend (Episodes = green bars, Birch pollen = yellow line with soft fill), 8 weekly bars W1–W8, then two white tiles "Most often: Sneezing" and "Usually: Mornings".
5. **Evidence card** (evening world): "Possible trigger", "Birch pollen" (Fraunces 34), evidence meter (1 of 3 segments) "Low evidence", hairline rows "Entries that fit 4", "Entries against 2", "Still missing: Rainy days". The band must follow the safety rules (n = 6 → at most moderate; we show low).
6. **Your data card** (night world): shield badge + "Your data"; row "Analyse my entries · Only if you agree" with an iOS switch on; row "Ads and tracking · Never" with a switch off; buttons "Export all" (`primarySoft`) and "Delete all" (`dangerSoft`). Decorative only, not real controls (`aria-hidden`, no focus).
7. **Mid CTA band:** sun yellow `#F7EBC1` rounded 40 px band, a few pollen grains top right, heading + body left, primary-styled secondary CTA right.
8. **Closing band:** `primary` green, 48 px radius, headline with `#BFE0CD` italic keyword, body, white pill ("Sign-up coming soon" until AAI-041, then the form), two hill layers at the bottom.
9. **Footer:** the emergency strip (`dangerSoft` background, current safety copy with 112), then "AllergyAI does not give medical advice." and links: Questions (`/faq/`), Privacy, legal notice.

## 5. Motion and interaction (Adrien picked ideas 1–7)

Rules for all of it:

- **Progressive enhancement.** The page is complete and readable with JavaScript off; every interactive bit starts from its static picture.
- **Small, plain JS.** No framework or animation library. Astro `<script>` modules per feature, total client JS ≤ 25 KB gzipped (CI budget). Lighthouse thresholds from AAI-043 stay as they are.
- **Reduced motion.** With `prefers-reduced-motion: reduce`, nothing moves on its own; interactions still work but switch state instantly.
- **Nothing is stored or sent**, except idea 4, which calls Open-Meteo only after the visitor presses a button (see AAI-063). No cookies, no localStorage.
- **Accessible.** Every interactive element is a real `<button>`/`<input>` with a label, keyboard operable, 44×44 px targets, visible focus ring, and an `aria-live="polite"` line announcing results.

| #   | Idea                            | Behaviour                                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Try-it phone** (hero)         | The hero phone works: tap symptom cards (toggle), pick severity, press "Save it". The phone shows "Saved" with a short puff of 8–12 pollen grains from the button and resets after 3 s. A small line under the phone: "Try it. Nothing is saved." Severity pills keep text labels (never colour only).                                        |
| 2   | **The day moves as you scroll** | A fixed, decorative sky layer behind the page shifts from dawn (top) to morning, evening, night (privacy section) using scroll position (`IntersectionObserver` + one CSS custom property, no scroll-jacking). A small sun/moon travels along an arc at the page edge. Off under reduced motion (each section keeps its own static world).    |
| 3   | **Sign-up meadow**              | In the closing band: a meadow with one flower per confirmed sign-up (aggregate count only, from AAI-041's count endpoint, cached ≥ 10 min; capped drawing at 500 flowers with "+N more"). After a visitor confirms, their flower grows in. Shows no names or emails. Before AAI-041 ships, it's hidden.                                       |
| 4   | **Today's air where you are**   | In the map section: a city field + "Show" button. On submit, the browser calls Open-Meteo geocoding, then the air-quality API (pollen + AQI) for today and updates the map sheet rows. Shows "Live data from Open-Meteo for {city}. Pollen data covers Europe." Nothing is stored. Errors show "Couldn't load live data. Showing an example." |
| 5   | **Pollen field guide**          | Hover, focus or tap a pollen grain in any world: a small white bubble names the plant and its usual months ("Birch pollen · usually March to May"). Grains are buttons only where the guide is on (one per world, max 3 per page).                                                                                                            |
| 6   | **Shake the birch**             | Tap/click a birch in a world: it sways and releases a short pollen cloud. A tiny "Bless you!" bubble appears on every third shake.                                                                                                                                                                                                            |
| 7   | **Pollen year slider**          | Below the Patterns section: a month slider (Jan–Dec). A row of six plant chips (alder, birch, grass, mugwort, olive, ragweed) lights up by how typical that pollen is in the chosen month. Data is a static JSON with its source cited in the file and a visible note "Typical for Central Europe. Varies by year and place."                 |

Idea 8 (5-second dare) was not picked.

## 6. Pages

- `/en/`, `/de/`: the page above.
- `/en/faq/`, `/de/faq/` (new): the existing FAQ items plus the "What it is, and what it is not" lists, in one inset grouped list style. Exactly one h1, the hero-style primary CTA at the end.
- The existing tests (one h1, one primary CTA, lang/hreflang, sitemap) apply to every page, so `sitemap.xml` lists the FAQ pages.
