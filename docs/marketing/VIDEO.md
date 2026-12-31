# The video machine

Twice a week it picks a topic, writes a script, films the app, speaks the text, edits the video and posts it to Instagram, TikTok and YouTube. DECISIONS D27.

## What happens on Tuesday and Friday

| Step | How | Code |
|---|---|---|
| Research | Pollen forecast for Vienna, the facts that fit the season, and the numbers of earlier videos from Buffer | `video/weekly.mjs`, `publish.mjs` |
| Script | The hand-written ones in `videos/` first, each once a year. After that Gemini writes a new one from the research | `video/write.mjs` |
| Check | Banned phrases, forbidden claims, length, and a named source for every statement about plants, months or numbers. A script that fails goes back to Gemini, three times at most; then there is no video | `video/check.mjs` |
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

Copy a file in `videos/`, then run `node scripts/marketing/video/check.mjs`. Stars colour a word. `voice` spells a word the way it sounds. Facts live in `facts.json`; add one only with a source you have opened.

To see it:

```
pnpm grind:build
pip install -r scripts/marketing/video/requirements.txt
node scripts/marketing/video/voice.mjs voice
PIPER_VOICE=voice/voice.onnx node scripts/marketing/video/render.mjs docs/marketing/videos/01-hatschi.json video-out
```

## Limits

- The checks catch forbidden words and unsourced facts, not a bad joke or a wrong impression. That is what the draft phase is for.
- The videos show only free features. The paid analysis isn't filmed.
- The voice is synthetic. Every video says so at the end, and each platform's AI label is set.
- Buffer and Gemini are tested against stand-ins only, until the keys exist.
