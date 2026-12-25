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
| 1 | The legal pages online (PR 175), then their address in `apps/mobile/src/legal/site.json`. That one line switches on the links in Profile and the paywall and the ones in the listing | Any release |
| 2 | App name and final icon (`apps/mobile/assets/icon.png` is a draft). Adrien picked Anther (PR 181); check in App Store Connect that it is free. The name is `expo.name` in `app.json`; the listing takes it from there and adds "Allergy diary" or "Allergietagebuch" | Any release |
| 3 | Store screenshots: done (`pnpm store:screenshots`). Redraw when a screen changes, and compare them once with a real iPhone, because they are drawn from the web build | Any release |
| 4 | A pass on a real iPhone: Dynamic Type, VoiceOver, offline, restart keeps entries | Any release |
| 5 | Consent wording for the on-phone release: name the weather server and Open-Meteo, drop the "Draft wording" line after legal review | Any release |
| 6 | Decided: the iPhone's own backup keeps the entries, because without an account it is the only way to a new phone. The policy says so (PR 175). The app itself puts nothing in iCloud | Done |
| 7 | Hosted Supabase, edge function entry files, the app calling the report endpoint, email sender, server account deletion, a way in for App Review | AI release |
| 8 | Premium: Paid Apps Agreement with bank and tax details; one subscription group with `com.adrihack07.allergyai.premium.yearly` (€30) and `.monthly` (€5), no trial, and the consumable `com.adrihack07.allergyai.report` (€5), sent to review with the first version and a paywall screenshot each; terms and privacy links in the description | Any release with the paywall |
| 9 | Usage counts (`EXPO_PUBLIC_USAGE_URL`; off and hidden without it): opt-in and off by default, daily counts without health data or ids, own Supabase project in Frankfurt, kept 24 months. Needs that project running and the policy text | Any release with usage counts |
| 10 | The weather server runs, and the store builds call it (`EXPO_PUBLIC_WEATHER_URL`). Still to buy: the Open-Meteo commercial plan for its key, and a Supabase plan that doesn't pause an idle project | Any release with the paywall |
| 11 | Paid Gemini tier and data processing agreements | AI release |

## Listing

Free to download, no ads, category Health & Fitness. The analysis is paid (DECISIONS D40): €5 for one report, or Premium with unlimited reports at €5 a month or €30 a year. Copy may sell "possible triggers", never a way to find out what someone is allergic to: that would promise a diagnosis.

| What | Where |
|---|---|
| Title, subtitle, promotional text, keywords, description (EN, DE) | `store/listing.json` |
| Names, descriptions and prices of the three products | `store/listing.json`, `products`; typed into App Store Connect by hand |
| Notes for App Review | `store/listing.json`, `review`; pasted by hand |
| Screenshot headlines | `store/screenshots.json` |
| Screenshots, 6 per language, 1320 x 2868 | `pnpm grind:build && pnpm store:screenshots`, saved in `apps/mobile/store-screenshots/` (git-ignored) |
| What gets uploaded, with the age rating | `apps/mobile/store.config.js` |

`store-listing.test.ts` checks Apple's length limits, the terms and privacy links, and that the products match the app. `pnpm check:phrases` scans the texts.

The listing says "no tracking" and does not mention usage counts, because the release has none. Add a line when they ship (gap 9). The screenshots show made-up entries. The two paid screens say "With Premium" ([2.3.2](https://developer.apple.com/app-store/review/guidelines/)).

## Privacy label answers

Apple counts data as collected when it leaves the phone and is kept longer than the request needs. The phone sends rounded coordinates and the hour, or a typed city name, to our weather server in Frankfurt (Supabase; address in `eas.json`), never a user id. Once PR 184 is in, the paid analysis also sends the rounded home place, a date range and the time zone; those requests are not stored. The server asks Open-Meteo, which never sees the phone's network address but [may keep the coordinates in its logs for 90 days](https://open-meteo.com/en/terms). Our server keeps the answer by place and hour, and an hourly changing keyed hash of the network address, both for about 2 hours. So location counts as collected, also in the on-phone release, but not as linked to anyone. Supabase keeps its request logs, with the network address but no coordinates, for up to 7 days.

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

## Notes for App Review

The text is `review` in `store/listing.json`. It must not claim "not a medical device" before the regulatory review supports it.

Age rating (in `store.config.js`): "Medical or Treatment Information" infrequent, health topics yes, everything else none. Export compliance is answered in `app.json` (standard encryption only).

## Privacy policy and terms

The texts live in `apps/web/src/content/legal/` (PR 175) and describe the on-phone release with the weather server. They stay offline until Adrien approves them. Then put the website's address in `apps/mobile/src/legal/site.json`, for example `https://example.com`. The Impressum doubles as the support page Apple asks for. `TERMS_URL` stays Apple's standard agreement unless the lawyer decides otherwise.

## Building and sending

Needs the Expo and Apple accounts. Then, in `apps/mobile`:

1. `npx eas-cli@latest login`, then `npx eas-cli@latest init` (writes the project id into `app.json`).
2. `npx eas-cli@latest build --platform ios --profile production` (offers to create the signing certificate).
3. `npx eas-cli@latest submit --platform ios --latest` sends it to TestFlight.
4. `pnpm store:screenshots` in the repository root (after `pnpm grind:build`), then `npx eas-cli@latest metadata:push` here uploads the texts, age rating and screenshots. It stops while the privacy or support link is missing.

The widget adds a second App ID and the app group `group.com.adrihack07.allergyai`; EAS creates both on the first signed build.

The bundle id `com.adrihack07.allergyai` cannot be changed after the first upload. Users never see it.
