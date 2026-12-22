# Phase 7 — Science: summary (step 7)

Phase 7 gives every country science that is paid for and earned:
- 19 open sub-branches with levels 0 to 20; points from scientists, money and metals; discoveries with names;
- a science department (5% at the start), default scientists, and automatic purchases of rare earths, lithium and copper;
- effects on production, jobs, materials, food, budget efficiency, fuel, wear, transport cost, deaths, ageing and happiness.

Orders come only from tests until players and the AI exist. Checked by `npm test`: 409 tests, all passing on 22 December 2026.
`npm run typecheck` is clean.

## Acceptance test (Part XIII)

The Part XIII test is "No technology without its requirements". It is checked in `tests/phase7.test.ts`: 20 turns with seed 12345 and the
development plan of `tests/dev-plan.ts`, in two games. **Plain**: autocracy, 20% tax, the default split; then one turn with every open
sub-branch at level 5 and one at level 20. **Mixed**: six systems, high and low taxes, 15% for science and three chosen sub-branches per
country; Japan puts all points into one, Canada gives science no money, France has far more scientists than money, Germany gives impossible orders.

| Check, for every country and turn | Result |
| --- | --- |
| Mixed game played twice with one seed | identical |
| Levels and points | equal to a second calculation in the test; none without experts, money, metals, the minimum time and the level before |
| Points above a top speed | go to the other sub-branches first; wasted only when none can take them |
| Effects of all 19 sub-branches | equal to formulas written separately, also at levels 5 and 20; each new level acts in the right turn |
| Science payments | each has a purpose and a log entry; none above the department's share |
| Rare earths, lithium, copper | start + dug + bought = used + sold + returned + end, to the unit |
| Canada, without science money | no level in 20 turns |
| Impossible orders | 100 refused for 11 reasons, each logged and without any change |

The checks can fail: 16 rules broken on purpose in temporary copies were all caught. No game code was changed.

## Values reached on turn 20 (billions)

| Game, with the plan | GDP | Reserve | Population | Happiness | Highest level |
| --- | --- | --- | --- | --- | --- |
| Plain | 8,940 | 265 | 8,898 million | 6.6 to 18.2 | 2 |
| Mixed | 8,096 | 457 | 8,918 million | −10.9 to 26.2 | 4, in every sub-branch |

## Trials

Run with Wellbeing at 2 and Public health at 3 points per level, the values before the change below.

Each value is the mean of 4 runs with the plan: one normal, and one each with Brazil, Japan or Spain without orders. "Level 5" = every country
starts with it. Without any change the four runs give 8,608 to 8,940, mean 8,824.

| Trial | World GDP turn 20 | Lowest to highest |
| --- | --- | --- |
| Mining 5 | +0.4% | 8,674 to 8,949 |
| Mining 5, and mines cheaper by the same factor | +1.3% | 8,662 to 9,307 |
| Materials science 5 (turn 40: +0.1%) | 0.0% | 8,763 to 8,931 |
| Biotechnology 5 everywhere | +4.5% | 9,065 to 9,451 |
| Biotechnology 5 only in the 20 countries with least farmland per person | +0.3% | 8,650 to 8,996 |
| Services 5 | +6.7% | 9,030 to 9,766 |
| Computing 5 | +9.3% | 9,455 to 9,826 |
| Agriculture 5 | +6.9% | 9,092 to 9,652 |
| Up to 65% of the experts as scientists (turn 40: +2.0%) | +3.2% | 8,988 to 9,193 |
| Up to 80% | +4.3% | 9,142 to 9,252 |
| Default scientists outside the 20% move limit | +6.1% | 9,106 to 9,617 |

| Happiness | Lowest / middle / highest | Above +20 | Below 0 |
| --- | --- | --- | --- |
| Before, turn 20 | 8.8 / 14.7 / 20.2 | 0 or 1 of 140 | 0 |
| Before, turn 40 | −0.5 / 19.9 / 29.2 | 72 | 3 |
| **With Wellbeing 1 and Public health 1.5 (now), turn 40** | −4.7 / 15.6 / 24.1 | 7 | 7 |
| Before, level 5 everywhere, turn 20 | 16.2 / 22.5 / 34.3 | 122 | 0 |
| Now, level 5 everywhere, turn 20 | 10.1 / 16.8 / 28.6 | 12 | 0 |

Recommendations; only the last one changes a setting:
- **Mining science: keep.** Cheaper mines are within the noise too. Its use is fewer miners; ore limits are real data.
- **Materials science: keep.** It adds no GDP because capital is not what is short, not even after 40 turns.
- **Biotechnology: keep.** From the start it adds 4.5% and halves the world's food imports. In the 20 countries with least farmland it cuts
  imports by a quarter, but not their GDP: it buys food security.
- **Services, Computing, Agriculture: keep.** They are still the strongest, at 7% to 9% for five levels, but no single one decides the game.
- **Half of the experts: keep until the AI exists (Phase 13).** More scientists give 2% to 4%, but at 80% there are fewer experts (65 instead of
  69 million), because teachers run out.
- **Slow start: keep the 20% rule.** The gain is real, but the rule is in the concept; the AI's economy minister must leave room for scientists.
- **Wellbeing 2 → 1 and Public health 3 → 1.5: done** (owner, 22 December 2026; section 47 says 2 and 3). By turn 40 half of the world was
  above +20, so few countries could lose people. Now it is 7 countries, with 7 below 0 and some migration; world GDP is the same.

## Open settings of Phase 7 (`src/game/settings.ts`, start values approved by the owner, to test)

| Setting | Now | Section |
| --- | --- | --- |
| `research` | 500 × 1.3 per level; 2 + half the level turns; 1 point per scientist ÷ (population ÷ 500,000); metals 0.1, 0.1, 0.2 per 100; buys 1.25 × the need; +5% per AI level | 47, 53 |
| `departmentShares.science`, `defaultScientists` | 5%; at most half of the experts | 9, 47 |
| `scienceLevelsToDouble`, `roboticsLevelsToDouble` | 10 and 10 | 6, 47 |
| `budgetEfficiency.perAiLevel` | 5 points, at most 100% in total | 47 |
| `wearPerMaterialsLevel` | 0.2 points | 47 |
| `transportCost.perTransportLevel`, `perSatellitesLevel` | 5% and 3% | 2, 47 |
| `happiness.publicHealthPoints`, `wellbeingPoints` | 1.5 and 1 (concept: 3 and 2) | 47 |

## Known problems

- Without orders nobody mines, so there are no metals and no research (until Phase 13).
- With the default split every country learns the same: all 19 sub-branches rise together. Differences come only from choices.
- Effects that wait: the war domains (Phase 12), spying and theft (Phase 11), wonders and great people, shared research (Phase 9).

## What Phase 8 must decide

- **Scope.** Which relation parts work now: diplomacy money and trade do; culture is 0, and war, capture and spying wait for Phases 11 and 12.
- **Sanctions.** Section 17 lets only an alliance sanction, but alliances come in Phase 9: move sanctions there, or build only the rule now.
- **Treaties, trade agreements and pressure.** Sections 16 and 17 name them, but give no effects or numbers.
- **Diplomacy money.** The department opens: its start share, which department gives it up, whether budget efficiency applies, and how it is
  split over countries without an order. "National budget" in the formula needs one definition.
- **Trade between two countries.** What counts (resources, food, transport or not), and what happens when a GDP is 0.
- **Trade by offers.** Offers with an own price, standing orders, and how they work beside today's world market.
- **What relations change** before the AI exists: today no rule reads them.
- **Size.** 140 countries make 9,730 pairs per turn: how to store and log them without slowing the game.
