# Phase 1 — World data: summary (step 8)

Phase 1 turns the KAJ 100-turn map into **140 countries** with real-world data for **2024**. All values are
real units; nothing is scaled for the game yet. Checked by `npm test` (45 tests, all passing on 17 December 2026).

## Result

| Item | Value |
| --- | --- |
| Countries | 140 (22 combined, 118 single-member), made of 178 real countries |
| Land links | 274 (8 countries with no land neighbour) |
| Coastal countries | 109 |
| Sea links | 217 (nearest coasts within 800 km; 5 dropped by the owner; Australia – New Zealand confirmed by the owner) |
| Every country reachable | yes, through land and sea links |
| World population | 8,097,892,629 |
| Countries with oil / gas / coal | 89 / 89 / 61 |
| Countries with iron ore / copper / bauxite | 17 / 14 / 13 |
| Countries with rare earths / lithium / uranium | 12 / 9 / 33 |

## Files

| File | What it holds | Review page |
| --- | --- | --- |
| `src/maps/map140.ts` | the 140 countries, their real members, land neighbours | `docs/map140.md` |
| `src/data/country-codes.ts` | codes for the 178 real countries | `docs/country-codes.md` |
| `src/data/countries-raw.ts` | 178 real countries in real units | `docs/countries-raw.md` |
| `src/data/countries140.ts` | 140 countries: population, land, coast, centre, 13 resources | `docs/countries140.md` |
| `src/maps/sea140.ts` | sea neighbours | `docs/sea140.md` |
| `src/maps/distance.ts` | great-circle km between country centres (worked out when needed) | — |
| `data/sources.json` | every source, URL, file size, SHA-256, licence | — |

Each data file is made by a script in `scripts/` and is not edited by hand. Downloaded files go in `data/raw/`
(not committed).

## Sources (all free)

| Data | Source | Licence | Year |
| --- | --- | --- | --- |
| Population, land, farmland, fresh water, fish, forest | World Bank WDI | CC BY 4.0 | 2024 (fresh water 2021–2022) |
| Shapes, borders, coastline, centres | Natural Earth 1:10m admin-0 v5.1.1 | Public domain | 2022 shapes |
| Oil, gas, coal | EIA International Energy Statistics | Public domain | 2024 |
| Iron ore, copper, bauxite, rare earths, lithium | USGS Mineral Commodity Summaries 2026 | Public domain | 2024 |
| Uranium | Owner-supplied 33-country table; limit = cumulative production ÷ 50 | Accepted by the owner | to 2024–2025 |
| Kosovo farmland and coal | Owner-supplied: 189,131 ha; 8.07 million t | Accepted by the owner | 2025 / 2024 |

## Owner's decisions (17 December 2026)

- Map: Brazil – France and France – Suriname dropped; Denmark & Greenland – Sweden and France – United Kingdom
  added. France and the Netherlands count only their European land for links.
- Data: 19 missing values set by the owner (list in `docs/countries-raw.md`); Vatican City and Western Sahara
  contribute nothing; the Caspian shore counts as coast; landlocked countries have no fish.
- Sea: 800 km coast-to-coast rule; georgia – iran, georgia – kazakhstan, jordan – turkey, kazakhstan – turkey,
  greece – russia dropped (land between the coasts).

## Part XIII acceptance test

"Every area has correct data; no historical economy or military imported."

- Every one of the 140 countries has every value, finite and not negative; no missing values remain. **Pass.**
- The country records hold only real-world data (population, land, coast, centre, resources); no economy,
  military or relations fields. **Pass** (checked by `tests/phase1.test.ts`).

## Open items

1. **Timber factor:** forest is still in km²; the factor that turns it into timber is not set.
2. **Kosovo forest:** 0 until the owner gives a figure.
3. **Turn-1 starting record (new step 9, owner, 17 December 2026):** Phase 1 also lists an initial world state.
   The 8-step plan ends with the data and checks, so step 9 builds it from this data plus the fixed starting
   values: neighbours and distances calculated; the same age split and workers 89% unskilled, 10% skilled,
   1% expert for every country (section 8); 0 for GDP before turn 1, industry, infrastructure, science,
   military, culture, diplomatic influence and extraction capacity (sections 2 and 7); no relationships,
   alliances or loans. Values still open (the starting constant, the age split rates) become clearly marked
   settings, set later by testing.
