# The iteration machine

How AllergyAI learns from use and turns that into the next change. Decision: D32. Work list: BACKLOG "Milestone Iteration" (AAI-110 to AAI-116).

```
agreed phones → counts → weekly readout → one GitHub issue → any agent builds it → release → counts
```

## 1. What is counted

The lists in `packages/core/src/usage.ts` are complete: an event or value that isn't there is refused on the phone and again on the server.

- Screens opened, from where, and roughly for how long.
- New entries, with nothing about them.
- Which features are used, paywall steps, and where errors appear.
- Funnel steps, once per phone: agreed, first entry, third entry, saw Analysis, saw the paywall, bought, came back after 1 day, 1 week, 4 weeks.
- One-tap answers to three fixed questions.
- With each batch: app version, language, platform.

**Never counted:** symptoms, faces, whether an entry was "fine", anything inside the logging popup, notes, places, weather or pollen, trigger names, red flags, the emergency screen. A test fails if such words enter the list. The popup is on the list because "Fine" never opens it: opening it, filling its fields or taking long would already say that someone feels ill. So logging is judged by whether people come back and make a third entry, by the "Is logging easy?" question, and by watching people use it.

**The server holds counts, not people.** The phone sends "3 × opened Analysis from Today, on 12 March". There is no user, device or install id, so two batches can't be tied together. What that gives up: we can't replay one person's path. The phone works out steps and test results itself, so funnels, return rates and A/B tests still work.

## 2. Consent

- **Ask first, always.** Austrian law (§ 165(3) TKG 2021, from ePrivacy Art. 5(3)) covers reading or storing data on a device when it isn't strictly necessary, [whether or not it is personal data](https://edpb.europa.eu/system/files/2024-10/edpb_guidelines_202302_technical_scope_art_53_eprivacydirective_v2_en_0.pdf). The [Austrian authority's FAQ](https://dsb.gv.at/dam/jcr:a6ebcf0b-0874-4aa5-b88d-f79bcce5330c/DSB%20FAQ%20zum%20Thema%20Cookies%20und%20Datenschutz.pdf) counts evaluating user behaviour as needing consent. Apple asks for it too, "even if such data is considered to be anonymous" ([5.1.1(ii)](https://developer.apple.com/app-store/review/guidelines/)).
- Its own question, apart from the health consent. Yes and No are equally large and one tap each. Nothing is preselected.
- No changes nothing in the app. Paid features never depend on it (Apple, same rule).
- Changing the answer takes the same number of taps as giving it (Profile → Privacy). No deletes everything not sent yet. Counts already sent can't be traced back to a phone, so they can't be deleted; the question says so.
- The server's host sees the IP address while a batch arrives, as with any request. It is never stored with the counts. The privacy policy must say this.
- Counts are kept 24 months, batch ids 7 days.

This is our reading, not legal advice. It goes into the legal review (D6).

## 3. A/B tests

Tests live in `packages/core/src/experiments.ts`; a screen asks `useVariant("id")`.

1. **One test at a time**, two variants, today's design first. Users who said no always see today's design.
2. **Plan before starting:** main goal, guardrail (something that must not get worse), today's rate and the smallest gain worth shipping. `peoplePerGroup` gives the size.
3. **No peeking.** The readout shows only progress until the planned size is reached. After 56 days without it, the test ends as "too few" and today's design stays.
4. Results count only people who had the full window to reach the goal.
5. "No difference" keeps today's design. The losing code is deleted within one release.
6. A shipped or stopped test stays in the list, because old app versions still report it. Same for events.
7. A test starts and stops with an app release. There is no remote switch in v1.

**Never tested:** emergency and red-flag screens, consent, privacy and limitation texts, confidence wording, prices, and anything that makes declining, cancelling or deleting harder.

## 4. While there are few users

People needed **in each group**, for an 80 % chance to notice the gain:

| Today | Smallest gain worth noticing | People per group |
|---|---|---|
| 40 % | to 60 % | 97 |
| 40 % | to 50 % | 388 |
| 40 % | to 45 % | 1,534 |
| 5 % | to 10 % | 435 |
| 5 % | to 7 % | 2,213 |

So the machine changes how it learns as the number of new agreeing users in 8 weeks grows:

| Stage | New users in 8 weeks | How the next change is picked |
|---|---|---|
| 1 Watch | under 200 | No A/B tests. Fix the weakest funnel step for everyone, ship, compare the next 4 weeks. Adrien watches 5 people use the app; that finds most big problems. |
| 2 Bold | 200 to 1,999 | One test at a time, only between clearly different designs (gains of 10 points or more). |
| 3 Fine | 2,000 or more | Smaller changes can be tested too. |

A before/after comparison is weaker than a test: season, press and versions change too. Pollen season alone will move every number, so compare with the same step of the funnel, not with raw use.

## 5. The loop

Every Monday `iteration-weekly` reads the counts and opens **one** issue labelled `iteration`, unless one is still open:

1. A test has a verdict → "ship the winner" or "remove the test".
2. Otherwise, no test is running → take the weakest funnel step and the next idea for it from `config/iteration-ideas.json`. Stage 1 builds it for everyone, stages 2 and 3 as a test.
3. Otherwise → nothing to build; the run only notes progress.

Issues carry acceptance criteria, so any agent can take one like a BACKLOG issue. This repository is public, so issues and logs show percentages and never user or sales totals. Below 20 people the readout says "too few to show".

## 6. What Adrien gets

Nothing to do each week. He sees screenshots in the PR when a new design is built, and can veto it there.
