# Known limitations

What AllergyAI reports can and cannot tell you. The app's "About this analysis" screen (reachable from every report) says the same in plain words, in English and German; its copy lives in `apps/mobile/src/i18n/{en,de}.json` under `about`. `pnpm check:docs` asserts that every section below exists.

## Not a diagnosis

AllergyAI is a symptom diary with a cautious pattern finder. It does not diagnose allergies or any other condition, is no substitute for seeing a doctor or for an allergy test, and gives no medication or treatment advice. Breathing difficulty, swelling of the throat or tongue, fainting or rapidly worsening symptoms are emergencies: the app shows the emergency number (EU: 112) and nothing else matters more.

## Correlation is not causation

A report lists things that were present together with your symptoms ("possible triggers"). Things that happen at the same time are not necessarily related: birch pollen and sunny spring weather rise together, and a cat may only ever be met in a dusty flat. Every hypothesis lists its confounders (other candidates present in the same episodes) and what speaks against it.

## Sample size and confidence

Code, not the model, decides how confident a report may sound, from the number of episodes in the observation window (90 days by default): fewer than 3 episodes → "insufficient evidence"; 3–5 → at most "low"; 6 or more → at most "moderate". There is no "high". The on-phone analysis also compares with days without symptoms and lowers the band when the difference could easily be coincidence or another factor explains it (DECISIONS D61). It therefore often needs several weeks of entries, good days included, and it misses real triggers more often than it names wrong ones. How often is only known for simulated diaries (`scripts/trigger-sim/README.md`), not for real people.

## Pollen data: Europe only and seasonal

Pollen values come from Open-Meteo (CAMS European air-quality model). They cover Europe only, for six types (alder, birch, grass, mugwort, olive, ragweed), and are modelled forecasts for an area, not measurements at your location. Outside Europe pollen is "unavailable", never zero; outside a plant's flowering season its value is usually near zero, which is a real reading, not missing data.

## Coarse location

Locations are rounded to 2 decimal places (about 1 km) on the device before they are saved, and a manually chosen place stores the place's centre. Weather and air quality are model values for that grid cell and hour, which can differ from what you experienced indoors, on a balcony or across town.

## The AI model can be wrong

Reports are written by a large language model that only summarises evidence computed by deterministic code. It can still misread or overstate that evidence. Code checks every report after the model responds (confidence ceiling, allowed triggers, banned wording) and replaces it with a safe fallback when the check fails, but a report that passes can still be wrong. On the demo build there is no model: reports are drafted by simple counting rules (DECISIONS D16).

## No clinical validation

AllergyAI has not been tested in a clinical study, and its reports have not been compared with allergist diagnoses or test results. Nothing in the app may claim otherwise.
