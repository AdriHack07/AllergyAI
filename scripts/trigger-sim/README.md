# Simulated diaries for the trigger analysis

`pnpm sim:triggers [diaries] [logger] [first seed] [--entries-only]` (AAI-150, DECISIONS D61).

It invents people whose triggers we choose, a Vienna-like year of pollen and weather, and how unevenly they log. Then it runs the app's own `analyse()` on each diary and counts how often a real trigger was named, and how often something else was. "Named" means a band of `low` or `moderate`.

**These numbers are not clinical evidence and must not be used in the app, the store listing or marketing.** The people, reactions and logging habits are assumptions. The numbers are good for comparing two versions of the rules, not for saying how often the app is right for a real person.

## Results, 2026-12-24

200 diaries per person type on a seed the rules were not tuned on (5000000). "Before" is the counting rule of FLOW-V2.md §6 alone, without exposures on fine days, as the app worked until then.

| Logging, 12 weeks | Named something wrong | Real trigger found | Top entry is real, when one is named |
|---|---|---|---|
| Keen (95 % of bad days, 70 % of fine ones) | 82 % → 9 % | 66 % → 81 % | 63 % → 98 % |
| Typical (70 %, 35 %) | 73 % → 6 % | 65 % → 52 % | 62 % → 89 % |
| Bad days only (70 %, 8 %) | 50 % → 11 % | 36 % → 45 % | 62 % → 68 % |

After 8 weeks of typical logging: wrong 53 % → 6 %, found 55 % → 36 %. After 4 weeks hardly anything is named (7 %).

## What stays weak

- **Animals and cleaning products** need many answers to "Around you": found in about 1 of 6 typical diaries after 12 weeks, 7 of 10 keen ones.
- **Birch followed by grass:** with symptoms nearly every day there is little to compare with (36 % for typical logging).
- **A bad stretch for another reason,** such as a virus while something blooms, still misleads: up to 1 in 3 for keen loggers in spring.
- Delayed reactions, medicines that hide symptoms, and indoor triggers such as dust mites are not simulated.

`scripts/__tests__/trigger-sim.test.ts` guards the main numbers in CI. Never loosen a limit to get green.
