# Marketing engine

A small routine that brings people to the sign-up list, timed by the pollen season. It costs nothing to run. DECISIONS D27.

The rhythm is give, give, give, ask: most of what we publish helps people with an allergy whether or not they ever use the app.

It has two parts: the videos, made and posted by a machine twice a week ([VIDEO.md](VIDEO.md)), and the older picture posts below, which a person pastes.

## How it runs

1. Every Monday the workflow `marketing-weekly` picks the next post from `posts/`. Posts about alder, birch and grass wait until the forecast shows that pollen in Vienna.
2. It opens a GitHub issue with the image and the text, ready to paste, and assigns it to Adrien.
3. Adrien posts it and closes the issue. While an issue is open, no new one is created, so nothing piles up.

Each post goes out once per year. If the forecast can't be reached, pollen posts wait; the script never guesses.

**On switch:** the workflow does nothing until the repository variable `MARKETING_LINK` (the page where people can sign up) exists. The app's name comes from `apps/web/src/site.json`, the same place the website reads it. Turn it on only when the name's trademark check is done and AAI-041 (sign-up list) and the legal notice are live, because until then a visitor has nothing to sign up for. **Off switch:** delete the variable.

`pnpm marketing:next` prints the post that is due without opening anything.

## Sign-up list

The code is in `supabase/functions/waitlist` and is tested, but it is not deployed. The hosted database (EU) has the table and deletes unconfirmed addresses after 7 days. Going live still needs an email sender with a verified domain (Resend), the website address and the legal notice, set as the secrets listed in `supabase/README.md`; until then the function answers 503. The website then gets `PUBLIC_WAITLIST_URL`, and the form appears.

## Channels

| Channel | Job | Effort |
|---|---|---|
| Sign-up list (`emails/`) | The only audience we own. Everything else points here. | Automatic once AAI-041 is live |
| Search articles (`apps/web/src/content/articles/`) | Answer what people look up each season | None after publishing |
| Short videos on Instagram, TikTok and YouTube (`videos/`) | Reach people who have never heard of us | None, or a minute per video while drafts are approved |
| Picture posts on Instagram (`posts/`) | Shows the tone and the app | About 5 minutes a week |
| Local press and printed cards | One push at the start of birch season | One afternoon a year |

Not used: paid ads, influencers, cold email. In Austria, unrequested advertising email needs prior consent even between businesses, and [cooperation requests count as advertising](https://www.wko.at/internetrecht/e-mail-fax-telefonwerbung-telekommunikationsgesetz-detail).

## Season

| When (Vienna) | What happens | What we do |
|---|---|---|
| January | Quiet | Introduce the app |
| February | Hazel and alder | First pollen posts |
| March | Birch usually starts at the end of the month | Main push |
| May | Grasses start | Second push |
| August, September | Ragweed | Next batch, not written yet |

Timing: [MedUni Vienna, Pollenservice Wien](https://www.meduniwien.ac.at/web/en/pollenservice-wien/pollensaison-was-kommt).

## Rules for new posts

- The safety rules in `AGENTS.md` apply. Marketing text helps define a product's intended purpose under EU medical device law, so one careless caption matters.
- Never promise to find a cause, name an allergy, or suggest treatment. No invented reviews, numbers or users.
- When a post is about the app, say what it is (an allergy diary), who it is for (people who don't know what sets off their symptoms) and what to do next.
- Say the app is in development until it is in the store. The first version is iPhone only, keeps entries on the phone and has no AI report, so promise none of the rest.
- The analysis of possible triggers is paid, and the price is open. Never call the app or the analysis free, and never sell it as finding out what someone is allergic to.
- The app will collect usage data. Never write "no tracking"; post 08 must match the privacy policy before it goes out.
- Write `{{name}}` and `{{link}}`, never the real name or address. Keep the name out of images.
- Every factual claim names its source in the caption.
- Forecast posts credit Open-Meteo and CAMS.
- `pnpm check:phrases` scans this folder.

## Adding a post

Copy a file in `posts/`, with the next number. `from` and `until` are month-day. `pollen` is optional: `alder_pollen`, `birch_pollen` or `grass_pollen`. `ground` is `stone`, `mint`, `yellow` or `green`. `screen` is optional and names a file in `screens/`. Then run `pnpm marketing:images`.

The next batch is due in July: ragweed, mugwort, and a look back at the season.

## What to measure

Confirmed sign-ups per week. Ask "Where did you hear about us?" as an optional field on the sign-up form rather than adding tracking. After eight posts, drop Instagram if it brings fewer than 10 sign-ups, and put the time into articles.
