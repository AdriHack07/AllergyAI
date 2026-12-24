# App Store submission pack

Drafts and rules for the first iOS release, which runs on the phone without a server (DECISIONS D28). Checked against Apple's pages on 2026-12-22; check again before submitting. Everything here is a draft until Adrien approves the wording, and nothing here is legal advice.

## Apple rules that shape this app

| Rule | What it means here |
|---|---|
| [5.1.1(ix)](https://developer.apple.com/app-store/review/guidelines/) | Apps in regulated fields such as healthcare, or that need sensitive user information, "should be submitted by a legal entity that provides the services, and not by an individual developer". An individual account can be refused on this ground. It is less likely when health data stays on the phone, but not excluded. |
| 1.4.1 | Remind users to check with a doctor. The report footer, About this analysis and the listing do this. |
| 5.1.1(i) | A privacy policy link in App Store Connect **and** in the app. |
| 5.1.1(v) | Without significant account features, the app must work without a login. If accounts exist, deletion must be in the app. |
| 5.1.2(i) | Name any third-party AI and get explicit permission before sending it personal data. |
| 5.1.3 | Health data never goes to advertising and is not stored in iCloud. |
| 2.1 | App Review needs a working way in. An email code cannot be passed to a reviewer. |
| [Medical device status](https://developer.apple.com/help/app-store-connect/manage-app-information/declare-regulated-medical-device-status) | New apps in Health & Fitness or Medical must declare Yes or No for the EEA, UK and US. "No" is only true once the intended purpose has been reviewed (DECISIONS D6). |
| [Trader status](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-compliance-information) | Required for the EU. A trader's address or P.O. box, phone and email are shown on the store page. |
| [SDK](https://developer.apple.com/news/upcoming-requirements/) | Build with Xcode 26 or later. |

## What is still missing before a submission

| # | Gap | Needed for |
|---|---|---|
| 1 | Privacy policy link inside the app, and a live page to point it at (PR 97) | Any release |
| 2 | App name and final icon (`apps/mobile/assets/icon.png` is a draft) | Any release |
| 3 | Store screenshots, after the Today / History / Analysis / Profile screens are merged | Any release |
| 4 | A pass on a real iPhone: Dynamic Type, VoiceOver, offline, restart keeps entries | Any release |
| 5 | Consent wording for the on-phone release: name Open-Meteo, drop the "Draft wording" line after legal review | Any release |
| 6 | The iPhone's backup can include the entries database. Exclude it, or say so in the policy | Any release |
| 7 | Hosted Supabase, edge function entry files, the app calling the report endpoint, email sender, server account deletion, a way in for App Review | AI release |
| 8 | Premium: Paid Apps Agreement with bank and tax details; one subscription group with `com.adrihack07.allergyai.premium.yearly` (€30) and `.monthly` (€5), no trial, and the consumable `com.adrihack07.allergyai.report` (€5), sent to review with the first version and a paywall screenshot each; terms and privacy links in the description; `PRIVACY_URL` in `src/premium/config.ts`; "Delete everything" says it does not cancel the subscription | Any release with the paywall |
| 9 | Usage counts (`EXPO_PUBLIC_USAGE_URL`; off and hidden without it): opt-in and off by default, daily counts without health data or ids, own Supabase project in Frankfurt, kept 24 months. Needs that project running and the policy text below | Any release with usage counts |
| 10 | Open-Meteo commercial plan, with its key kept on a small server and not in the app. Then the server, not Open-Meteo, receives the rounded coordinates | Any release with the paywall |
| 11 | Paid Gemini tier and data processing agreements | AI release |

## Listing draft

`[App name]` is open (DECISIONS D10). Category: Health & Fitness. Price: free to download, no ads. The trigger analysis is paid (Adrien, 2026-12-23, DECISIONS D40; StoreKit 2, no purchase service): €5 for one report, or "Premium" with unlimited reports at €5 a month or €30 a year. Copy may sell "possible triggers", never a way to find out what someone is allergic to: that would promise a diagnosis.

### English

- **Subtitle:** Symptom diary with pollen data
- **Promotional text:** Log how you feel in seconds and see the pollen, weather and air quality around you at that moment.
- **Keywords:** pollen,hay fever,symptoms,diary,tracker,air quality,weather,birch,grass,sneezing,journal,log
- **Description:**

> Sneezing again, and no idea why today? Log it in a few seconds. [App name] adds the weather, pollen and air quality for that place and hour, so your diary holds more than you could remember.
>
> The optional paid analysis shows what tended to occur at the same time as your symptoms. Every pattern comes with the number of entries behind it, what speaks against it, and what is still missing.
>
> • Log symptoms in a few taps, in English or German
> • Pollen for alder, birch, grass, mugwort, olive and ragweed (Europe, in season)
> • Weather and air quality added for you
> • Calm patterns that say so when there is too little to go on
> • Your location is rounded to about 1 km
> • Export or delete everything at any time
> • No ads, no tracking. You choose whether to share anonymous usage counts
>
> You can buy a single report, or subscribe to Premium for the analysis and unlimited reports. The subscription renews automatically until you cancel it in your Apple Account settings. Logging, history, export and deletion are free.
>
> [App name] is a diary. It gives no diagnosis and does not replace medical advice. Please talk to a doctor before making medical decisions. In an emergency, call 112.
>
> Weather data by Open-Meteo.com. Pollen and air quality: CAMS European air quality forecast (Copernicus).

### Deutsch

- **Untertitel:** Tagebuch mit Pollendaten
- **Werbetext:** Halte in Sekunden fest, wie es dir geht, und sieh Pollen, Wetter und Luftqualität genau zu diesem Zeitpunkt.
- **Keywords:** pollen,heuschnupfen,symptome,tagebuch,pollenflug,luftqualität,wetter,birke,gräser,niesen
- **Beschreibung:**

> Schon wieder Niesen, und du weißt nicht, warum gerade heute? Halte es in wenigen Sekunden fest. [App-Name] ergänzt Wetter, Pollen und Luftqualität für diesen Ort und diese Stunde.
>
> Die optionale kostenpflichtige Auswertung zeigt, was oft gleichzeitig mit deinen Beschwerden aufgetreten ist. Bei jedem Muster steht, auf wie vielen Einträgen es beruht, was dagegen spricht und was noch fehlt.
>
> • Beschwerden mit wenigen Fingertipps erfassen, auf Deutsch oder Englisch
> • Pollen von Erle, Birke, Gräsern, Beifuß, Olive und Ambrosia (Europa, in der Saison)
> • Wetter und Luftqualität werden für dich ergänzt
> • Ruhige Auswertungen, die offen sagen, wenn es noch zu wenig Daten gibt
> • Dein Ort wird auf etwa 1 km gerundet
> • Alles jederzeit exportieren oder löschen
> • Keine Werbung, kein Tracking. Du entscheidest, ob du anonyme Nutzungszahlen teilst
>
> Du kannst einen einzelnen Bericht kaufen oder Premium mit der Auswertung und unbegrenzten Berichten abonnieren. Das Abo verlängert sich automatisch, bis du es in den Einstellungen deines Apple Accounts kündigst. Erfassen, Verlauf, Export und Löschen sind kostenlos.
>
> [App-Name] ist ein Tagebuch. Es stellt keine Diagnose und ersetzt keinen ärztlichen Rat. Bitte sprich mit einer Ärztin oder einem Arzt, bevor du medizinische Entscheidungen triffst. Im Notfall wähle 112.
>
> Wetterdaten von Open-Meteo.com. Pollen und Luftqualität: CAMS European air quality forecast (Copernicus).

## Privacy label answers

Apple counts data as collected when it leaves the phone and is kept longer than the request needs. Open-Meteo keeps [server logs that can contain coordinates for 90 days](https://open-meteo.com/en/terms), so location counts even in the on-phone release.

| Data type | On-phone release | AI release |
|---|---|---|
| Coarse location | Collected, app functionality, **not** linked to identity | Collected, app functionality, linked |
| Health | Not collected (stays on the phone) | Collected, app functionality, linked |
| Email address | Not collected | Collected, app functionality, linked |
| User ID | Not collected | Collected, app functionality, linked |
| Other user content (notes) | Not collected | Collected, app functionality, linked |
| Photos | Not collected | Only once AAI-021 ships |
| Product interaction | Collected for analytics once usage counts ship: **not** linked, no user, device or install id | Same |
| Purchase history | Not collected: Apple handles purchases, and usage counts carry no identity | Same |
| Tracking | No | No |

Age rating questionnaire: "Medical or Treatment Information": infrequent. Everything else: none. Export compliance is answered in `app.json` (standard encryption only).

## Notes for App Review (on-phone release)

> [App name] is a personal symptom diary. It adds public weather, pollen and air-quality data to entries and counts what occurred together. It gives no diagnosis and no treatment or medication advice, and it is not a medical device. There is no account and no sign-in: all entries stay on the device. Only a location rounded to about 1 km is sent to Open-Meteo to fetch the data, and only if the user adds a location. To see a pattern report, add three or more entries, open Analysis and subscribe to Premium (sandbox); it opens Possible triggers and the full report. A single report can be bought there instead, from three entries with symptoms and three fine days. If the reviewer agrees to share usage counts, daily counts of features used are sent without health data or any id. The method and its limits are described under "About this analysis".

"It is not a medical device" stays only if the regulatory review supports it.

## Privacy policy: what changes for the on-phone release

PR 97 describes the version with accounts and AI. For an on-phone release these sections are replaced (the others stay):

| Section | English | Deutsch |
|---|---|---|
| What we process | Your entries, notes, settings and reports are stored only on your phone. We have no account system and cannot see them. Your phone's own backup may include them, depending on your settings. | Deine Einträge, Notizen, Einstellungen und Berichte werden nur auf deinem Handy gespeichert. Es gibt kein Konto, und wir können sie nicht sehen. Je nach deinen Einstellungen kann das Backup deines Handys sie enthalten. |
| Weather, pollen, air quality | If you add a location, its rounded coordinates (about 1 km) and the time are sent from your phone to Open-Meteo. When you search for a city, the text you type is sent. Open-Meteo also sees your IP address and deletes its server logs after 90 days. No symptoms or notes are sent. | Wenn du einen Ort hinzufügst, werden die gerundeten Koordinaten (etwa 1 km) und die Zeit von deinem Handy an Open-Meteo gesendet. Bei der Städtesuche wird der eingegebene Text gesendet. Open-Meteo sieht dabei auch deine IP-Adresse und löscht seine Server-Protokolle nach 90 Tagen. Beschwerden oder Notizen werden nicht gesendet. |
| Usage counts | Only if you agree: daily counts of screens and features used, app version, language and platform. No health data, notes, places or identifiers. Stored in Frankfurt (Supabase) for 24 months. Supabase sees your IP address during sending; we do not store it with the counts. Counts already sent cannot be traced to you, so they cannot be deleted individually. | Nur wenn du zustimmst: tägliche Zählungen genutzter Ansichten und Funktionen, App-Version, Sprache und Plattform. Keine Gesundheitsdaten, Notizen, Orte oder Kennungen. Gespeichert in Frankfurt (Supabase) für 24 Monate. Supabase sieht beim Senden deine IP-Adresse; wir speichern sie nicht mit den Zählungen. Gesendete Zählungen lassen sich dir nicht zuordnen und daher nicht einzeln löschen. |
| Reports | Reports are calculated on your phone with counting rules. No AI model is used and nothing is sent. | Berichte werden auf deinem Handy mit Zählregeln berechnet. Es wird kein KI-Modell verwendet und nichts gesendet. |
| How long | Until you delete an entry, use "Delete everything" or remove the app. | Bis du einen Eintrag löschst, "Alles löschen" verwendest oder die App entfernst. |

## Building and sending

Needs the Expo and Apple accounts. Then, in `apps/mobile`:

1. `npx eas-cli@latest login`, then `npx eas-cli@latest init` (writes the project id into `app.json`).
2. `npx eas-cli@latest build --platform ios --profile production` (offers to create the signing certificate).
3. `npx eas-cli@latest submit --platform ios --latest` sends it to TestFlight.

The widget adds a second App ID and the app group `group.com.adrihack07.allergyai`; EAS creates both on the first signed build.

The bundle id `com.adrihack07.allergyai` cannot be changed after the first upload. Users never see it.
