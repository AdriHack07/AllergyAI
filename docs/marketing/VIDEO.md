# The video machine

Twice a week it picks a topic, writes a script, films the app, speaks the text, edits the video and posts it to Instagram, TikTok and YouTube. DECISIONS D27.

## Give, give, give, ask

Three videos in a row help the person watching. The fourth is about the app. The count comes from the issue labels, so it can't drift.

| Kind | What it has to do | What the checks insist on |
|---|---|---|
| `tip` | Be worth saving for someone who never installs the app | A sourced fact, a drawing per tip, no app and no app name |
| `app` | Make sense to a stranger who has never heard of us | In the first two scenes, who it is for: people who don't know what sets off their sneezing. Then "Allergietagebuch", then the sample analysis with "mögliche Auslöser" |

Scripts don't write their own ending. `video/ending.mjs` adds the call to action, the source and the disclaimer to the video and the caption. A tip asks people to save it and follow. What an app video asks for depends on the repository variable `MARKETING_STAGE`:

| Value | Call to action |
|---|---|
| not set or `soon` | Follow us to hear when it starts. True today |
| `list` | Sign up through the link in the profile. Set it when the sign-up list is live |
| `store` | Now in the App Store. Set it on launch day |

## What happens on Tuesday and Friday

| Step | How | Code |
|---|---|---|
| Research | Pollen forecast for Vienna, the facts that fit the season, and the numbers of earlier videos from Buffer | `video/weekly.mjs`, `publish.mjs` |
| Script | The hand-written ones in `videos/` first, each once a year. After that Gemini writes a new one from the research | `video/write.mjs` |
| Check | Banned phrases, forbidden claims, length, and a named source for every statement about plants, months or numbers. A script that fails goes back to Gemini, three times at most; then there is no video. For new scripts, Gemini also compares every statement with the named facts in a separate call | `video/check.mjs`, `write.mjs` |
| Filming | Taps through the real app (demo build, made-up entries) and records it frame by frame | `video/film.mjs` |
| Voice and tune | Piper with the German voice "Thorsten" (CC0), on the runner. The tune is computed, so there is no music licence | `video/sound.py` |
| Editing | Draws every frame from `stage.html` (1080 × 1920, 30 per second) and joins it with the sound | `video/render.mjs` |
| Posting | Buffer, for 18:00 Vienna time | `video/publish.mjs` |

The workflow is `marketing-video`. Each video leaves a GitHub issue labelled `marketing-video`, which is also how the machine remembers what it has used.

## Switching it on

Set the repository variable `MARKETING_VIDEO`:

| Value | Effect |
|---|---|
| not set | Off. A manual run still makes a video to look at and posts nothing |
| `issue` | Opens an issue with the video and the text, to post by hand |
| `draft` | Puts it into Buffer as drafts; someone approves each one |
| `live` | Posts by itself |

`draft` and `live` need the secret `BUFFER_API_KEY`, with Instagram (a business or creator account), TikTok and YouTube connected in Buffer. New scripts need the secret `GEMINI_API_KEY`; without it, the machine stops when the hand-written ones run out.

Not before the name's trademark check, the legal notice and the sign-up list are done. Start with `draft` and move to `live` once about ten drafts in a row needed no change.

**Off switch:** delete the variable. Posts already scheduled are in Buffer's queue and have to be deleted there.

## Why Buffer

TikTok doesn't approve tools that only post to your own accounts, and posts from unapproved ones stay private ([guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines)). Buffer is approved, posts to all three from one key, and its free plan covers three channels with ten waiting posts each ([plans](https://buffer.com/faq/plans-pricing/)).

## Writing a script by hand

Copy a file in `videos/`, then run `node scripts/marketing/video/check.mjs`. `kind` is `tip` or `app`. Stars colour a word. A `tip` scene names a drawing from `ICONS` in `check.mjs`. `voice` spells a word the way it sounds; words the voice always gets wrong go into `SAY` in `sound.py`. Facts live in `facts.json`; add one only with a source you have opened.

To see it:

```
pnpm grind:build
pip install -r scripts/marketing/video/requirements.txt
node scripts/marketing/video/voice.mjs voice
PIPER_VOICE=voice/voice.onnx node scripts/marketing/video/render.mjs docs/marketing/videos/tip-01-schnupfen.json video-out
```

## Limits

- The checks catch forbidden words and unsourced facts, not a bad joke or a wrong impression. That is what the draft phase is for.
- App videos show the app's own sample analysis, with made-up entries. It is labelled as an example and as paid.
- The voice is synthetic. Every video says so at the end, and each platform's AI label is set.
- Buffer and Gemini are tested against stand-ins only, until the keys exist.
