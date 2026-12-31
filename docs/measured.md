# Measured numbers of the current rules

The "before" numbers for the next rule change (section 4b of `CLAUDE.md`). Replace them after every change of a game rule.
The first lines of `scripts/measure.ts` explain every number.

State: after Phase 12 step 11 (31 December 2026). Step 11 changed only the games with vassals (the last table); the usual games were played again with the same numbers, `rounds` has no vassals and was not played again.

## Usual games: `node scripts/measure.ts now`

| 40 turns, every run | now |
|---|---|
| keeps its place | 6.0% / 5.8% |
| empty years | 6.0% / 5.8% |
| lead changes | 19 / 12 |
| different leaders | 9 / 5 |
| small countries in the top 10 | 7 / 5 |
| link population and place | -0.17 / -0.02 |
| places gained by good play | 36.5 / 37.0 |
| by GDP: keeps its place | 40.0% / 38.8% |
| by GDP: empty years | 35.6% / 34.5% |
| by GDP: lead changes | 2 / 6 |
| by GDP: link population and place | 0.99 / 0.99 |
| world GDP, billion | 11661 / 12212 |
| population, million | 9583 / 9718 |
| largest country, share of GDP | 17.5% / 17.2% |
| with a neighbour of twice their GDP | 115 / 114 |
| happiness, lowest | 5.0 / 6.3 |
| happiness, middle | 20.1 / 18.9 |
| happiness, highest | 30.2 / 28.3 |
| countries above +20 | 72 / 48 |
| revolts | 0 / 0 |
| single wars won, equal money | 7.7% / 6.9% |
| single wars won, 1.5 times | 67.1% / 65.4% |
| single wars won, twice | 91.1% / 91.1% |
| mixed: migrants, million | 83.7 / 50.9 |
| mixed: found no place, million | 0.0 / 0.0 |
| mixed: most arrivals in a year | 3.0% / 3.0% |
| mixed: revolts | 7 / 5 |
| mixed: countries above +20 | 54 / 57 |
| mixed: empty years | 8.2% / 7.8% |
| mixed: lead changes | 25 / 24 |
| mixed: world GDP, billion | 10270 / 10357 |
| wars: empty years | 6.0% / 7.2% |
| wars: lead changes | 20 / 6 |
| wars: different leaders | 11 / 5 |
| wars: small countries in the top 10 | 7 / 6 |
| wars: link population and place | -0.29 / -0.15 |
| wars: largest country, share of GDP | 18.3% / 17.7% |
| wars: most regions of one country | 1 / 1 |
| wars: happiness of conquerors at the end | 3.1 / 3.6 |
| wars: revolts | 0 / 1 |
| wars: revolts of conquerors | 0 / 1 |
| wars: declared | 25 / 25 |
| wars: ended by a capital | 8 / 5 |
| wars: with tribute | 16 / 19 |
| wars: ended | 25 / 25 |
| wars: still fighting | 0 / 0 |
| wars: years, all together | 135 / 149 |
| wars: GDP share of those that fought | 22.7% / 48.8% |
| wars: world GDP, billion | 10432 / 10903 |
| wars: lost by the attacker | 9 / 12 |
| wars: attacked countries that learned | 0 / 0 |
| wars: armies that gave up | 8 / 9 |
| wars: ended after more than 5 years | 13 / 16 |

## Constant wars: `node scripts/measure.ts now --only=rounds --turns=100 --runs=6`

| 100 turns, every run | now |
|---|---|
| rounds: wars declared | 461 / 556 / 472 / 568 / 530 / 553 |
| rounds: conquered | 108 / 106 / 108 / 102 / 99 / 96 |
| rounds: peace with tribute | 282 / 345 / 293 / 383 / 354 / 361 |
| rounds: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: absorbed | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: debts taken over, billion | 47.6 / 56.9 / 42.1 / 52.4 / 31.3 / 57.7 |
| rounds: countries left after a quarter | 76 / 81 / 82 / 84 / 87 / 79 |
| rounds: after half | 52 / 63 / 52 / 62 / 63 / 60 |
| rounds: after three quarters | 41 / 45 / 38 / 50 / 51 / 49 |
| rounds: at the end | 32 / 34 / 32 / 38 / 41 / 44 |
| rounds: largest country, share of GDP | 25.8% / 22.5% / 31.4% / 28.2% / 23.7% / 23.1% |
| rounds: largest country, share of people | 28.1% / 27.3% / 28.5% / 30.2% / 27.4% / 22.0% |
| rounds: most regions of one country | 20 / 16 / 24 / 18 / 12 / 14 |
| rounds: conquerors at the end | 22 / 21 / 23 / 20 / 28 / 20 |
| rounds: happiness of conquerors at the end | -6.5 / -8.1 / -9.9 / -12.0 / -2.5 / -14.9 |
| rounds: revolts | 59 / 75 / 62 / 55 / 51 / 45 |
| rounds: revolts of conquerors | 51 / 55 / 48 / 41 / 45 / 36 |
| rounds: empty years | 5.3% / 5.1% / 4.5% / 4.3% / 4.4% / 4.5% |
| rounds: lead changes | 68 / 31 / 59 / 69 / 66 / 41 |
| rounds: different leaders | 26 / 19 / 26 / 22 / 21 / 20 |
| rounds: small countries in the top 10 | 3 / 0 / 2 / 5 / 1 / 3 |
| rounds: link population and place | -0.01 / -0.02 / -0.17 / -0.34 / -0.12 / -0.12 |
| rounds: world GDP, billion | 11485 / 13541 / 13346 / 14051 / 14225 / 13937 |
| rounds: population, million | 9926 / 10802 / 10699 / 10941 / 11093 / 10907 |
| rounds: lost by the attacker | 313 / 394 / 336 / 418 / 397 / 415 |
| rounds: attacked countries that learned | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: armies that gave up | 313 / 385 / 315 / 405 / 379 / 396 |
| rounds: ended after more than 5 years | 32 / 44 / 45 / 44 / 47 / 38 |

## Constant wars with Military alliances and vassals: `node scripts/measure.ts now easy:vassals.startRelation=20,vassals.lowestRelation=20 both:vassals.startRelation=20,vassals.lowestRelation=20,alliances.startRelation=20,alliances.endRelation=10 --only=blocks --turns=100 --runs=6`

easy = vassals from a relation of 20 on; both = Military alliances from 20 on too, ended below 10. Without vassals (`none:vassals.startRelation=100`) the games are those of step 9c;
the averages before step 10 are in `CLAUDE.md`, section 6l.

| 100 turns, every run | now | easy | both |
|---|---|---|---|
| blocks: attacks on a country that another one attacks | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: conquered by one that holds no land | 1 / 3 / 0 / 0 / 1 / 1 | 0 / 1 / 1 / 0 / 1 / 1 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: countries with a Military alliance at half | 3.6% / 5.5% / 3.2% / 3.3% / 3.1% / 0.0% | 1.8% / 1.9% / 1.9% / 1.9% / 5.6% / 0.0% | 22.8% / 14.7% / 17.5% / 19.3% / 22.6% / 18.2% |
| blocks: at the end | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 4.2% / 4.3% / 2.0% / 2.1% / 4.3% / 2.1% | 101 / 98 / 104 / 104 / 89 / 109 |
| blocks: wars that a helper joined | 15 / 15 / 25 / 24 / 9 / 15 | 92 / 129 / 112 / 107 / 114 / 114 | 101 / 119 / 113 / 115 / 137 / 145 |
| blocks: years of small countries with an ally | 5.0% / 4.3% / 3.8% / 3.0% / 2.2% / 2.2% | 0.9% / 1.5% / 0.6% / 0.0% / 1.6% / 0.5% | 8.8% / 3.9% / 8.0% / 9.3% / 7.4% / 6.4% |
| blocks: attacks in 100 years, small, no ally | 18.7 / 19.0 / 18.3 / 19.5 / 17.0 / 17.7 | 11.1 / 10.3 / 9.3 / 10.6 / 9.9 / 9.0 | 10.2 / 8.3 / 7.8 / 5.9 / 8.0 / 8.3 |
| blocks: the same, with an ally | 0.0 / 0.0 / 3.2 / 0.0 / 0.0 / 2.4 | 0.0 / 9.4 / 0.0 / 0.0 / 8.3 / 0.0 | 0.00 / 2.33 / 0.00 / 0.24 / 0.30 / 0.31 |
| blocks: small and attacked alone: conquered | 24.9% / 19.0% / 27.2% / 22.1% / 16.8% / 22.1% | 23.3% / 28.6% / 28.6% / 25.4% / 34.0% / 43.8% | 35.6% / 39.4% / 32.5% / 34.3% / 45.5% / 23.9% |
| blocks: small and helped: conquered | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 0.0% / 44.4% / 0.0% / 12.5% / 12.5% / 9.1% |
| blocks: conquered in 100 years, small, no ally | 4.65 / 3.54 / 4.96 / 4.30 / 2.83 / 3.87 | 2.58 / 2.94 / 2.65 / 2.61 / 3.38 / 3.84 | 3.53 / 3.25 / 2.52 / 2.02 / 3.66 / 1.94 |
| blocks: the same, with an ally | 0.00 / 0.00 / 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 2.33 / 0.00 / 0.24 / 0.30 / 0.31 |
| blocks: countries with a protector at half | 27.3% / 17.8% / 17.5% / 18.3% / 14.1% / 20.6% | 70.6% / 71.4% / 75.0% / 75.5% / 75.9% / 74.8% | 69.3% / 70.6% / 68.4% / 68.4% / 70.8% / 69.4% |
| blocks: countries with a protector at the end | 17.9% / 18.4% / 20.0% / 21.4% / 16.7% / 22.9% | 74.7% / 76.1% / 79.0% / 73.2% / 75.0% / 77.9% | 67.3% / 72.4% / 69.2% / 69.2% / 68.5% / 65.1% |
| blocks: vassalages begun | 19 / 16 / 16 / 16 / 15 / 16 | 130 / 129 / 134 / 118 / 124 / 119 | 112 / 114 / 117 / 116 / 121 / 119 |
| blocks: years of all vassalages | 1082 / 1103 / 997 / 1056 / 931 / 1187 | 7164 / 7182 / 7635 / 7449 / 7387 / 7481 | 7346 / 7441 / 7411 / 7348 / 6997 / 7642 |
| blocks: ended because of the fee | 2 / 1 / 1 / 1 / 3 / 1 | 32 / 30 / 25 / 20 / 24 / 21 | 21 / 20 / 22 / 22 / 26 / 27 |
| blocks: most vassals of one country | 4 / 4 / 4 / 4 / 4 / 4 | 11 / 11 / 15 / 12 / 14 / 11 | 10 / 11 / 10 / 10 / 9 / 9 |
| blocks: largest country with its vassals, share of GDP | 22.4% / 25.6% / 28.2% / 26.5% / 26.8% / 26.9% | 23.9% / 24.9% / 25.2% / 25.3% / 29.5% / 24.3% | 24.2% / 23.2% / 21.6% / 25.2% / 25.3% / 20.7% |
| blocks: years of small countries with a protector | 17.4% / 21.4% / 24.5% / 18.7% / 16.9% / 21.1% | 81.2% / 87.2% / 85.9% / 85.1% / 86.2% / 86.6% | 81.1% / 86.9% / 80.3% / 77.7% / 83.3% / 82.2% |
| blocks: attacks in 100 years, small, with a protector | 2.1 / 2.2 / 3.8 / 3.0 / 1.9 / 2.8 | 1.4 / 2.2 / 2.2 / 2.0 / 2.2 / 2.1 | 1.5 / 2.1 / 2.0 / 1.9 / 2.5 / 2.2 |
| blocks: small and protected: conquered | 33.3% / 20.0% / 20.0% / 30.0% / 28.6% / 36.4% | 14.6% / 19.2% / 12.5% / 13.7% / 14.8% / 13.0% | 21.2% / 15.8% / 23.9% / 17.9% / 14.4% / 10.2% |
| blocks: conquered in 100 years, small, with a protector | 0.70 / 0.45 / 0.75 / 0.91 / 0.53 / 1.02 | 0.20 / 0.41 / 0.26 / 0.27 / 0.32 / 0.27 | 0.30 / 0.32 / 0.45 / 0.34 / 0.35 / 0.22 |
| blocks: attacks of a protector with a vassal | 0 / 1 / 1 / 0 / 1 / 0 | 26 / 36 / 29 / 36 / 22 / 23 | 8 / 9 / 8 / 7 / 2 / 14 |
| blocks: fees, billion | 3081.9 / 2392.1 / 1815.4 / 2431.4 / 1816.8 / 1924.4 | 19107.0 / 16534.6 / 17848.2 / 15758.5 / 13605.9 / 14137.2 | 17856.8 / 15960.2 / 15313.6 / 15027.6 / 12855.4 / 11962.7 |
| blocks: fees, share of the national income of the vassals | 25.0% / 24.9% / 24.9% / 24.9% / 24.9% / 24.8% | 24.8% / 24.8% / 24.7% / 24.8% / 24.8% / 24.8% | 24.8% / 24.9% / 24.8% / 24.8% / 24.9% / 24.8% |
| blocks: surplus bought by protectors, at the world price, billion | 928.2 / 1520.0 / 1033.3 / 915.4 / 1385.3 / 1400.5 | 1973.3 / 2564.4 / 2059.5 / 2384.3 / 2443.9 / 2290.7 | 1864.7 / 1803.2 / 2369.5 / 2096.2 / 2237.7 / 1860.7 |
| blocks: half price: cost of the vassals, share of their national income | 3.8% / 7.9% / 7.1% / 4.7% / 9.5% / 9.0% | 1.3% / 1.9% / 1.4% / 1.9% / 2.2% / 2.0% | 1.3% / 1.4% / 1.9% / 1.7% / 2.2% / 1.9% |
| blocks: the same, share of the national income of the protectors | 0.4% / 0.6% / 0.5% / 0.5% / 0.6% / 0.7% | 0.6% / 0.7% / 0.6% / 0.8% / 0.8% / 0.9% | 0.6% / 0.5% / 0.7% / 0.7% / 0.8% / 0.7% |
| blocks: half price for food: share of the GDP of the vassals | 4.0% / 3.1% / 3.5% / 3.2% / 2.7% / 3.1% | 0.9% / 0.9% / 0.7% / 0.8% / 0.7% / 0.8% | 0.9% / 1.0% / 0.9% / 1.0% / 0.8% / 1.2% |
| blocks: questions to an ally answered | 40 / 64 / 56 / 45 / 40 / 43 | 45 / 64 / 51 / 46 / 42 / 33 | 177 / 163 / 175 / 162 / 164 / 185 |
| blocks: of them with no | 12 / 17 / 19 / 16 / 10 / 14 | 3 / 4 / 2 / 0 / 0 / 1 | 64 / 63 / 83 / 49 / 30 / 57 |
| blocks: attacks of two allies | 14 / 30 / 17 / 11 / 19 / 14 | 33 / 49 / 41 / 41 / 36 / 31 | 93 / 67 / 72 / 89 / 109 / 104 |
| blocks: of them conquered the country | 4 / 7 / 4 / 3 / 6 / 4 | 6 / 9 / 5 / 3 / 5 / 0 | 20 / 16 / 16 / 17 / 26 / 14 |
| blocks: attacks of two allies on a small country | 6 / 11 / 10 / 7 / 8 / 7 | 6 / 31 / 22 / 26 / 19 / 24 | 57 / 48 / 50 / 51 / 71 / 73 |
| blocks: of them conquered it | 3 / 1 / 4 / 2 / 3 / 2 | 1 / 5 / 2 / 2 / 2 / 0 | 11 / 9 / 11 / 10 / 11 / 9 |
| blocks: small countries left at half | 15 / 24 / 18 / 15 / 23 / 18 | 47 / 46 / 48 / 47 / 48 / 47 | 50 / 47 / 49 / 50 / 48 / 55 |
| blocks: small countries left (of 70) | 9 / 13 / 8 / 8 / 17 / 11 | 43 / 41 / 44 / 43 / 40 / 39 | 43 / 41 / 41 / 45 / 41 / 48 |
| blocks: years of a war, average | 2.0 / 1.9 / 2.1 / 2.0 / 2.0 / 2.1 | 2.4 / 2.2 / 2.6 / 2.4 / 2.4 / 2.4 | 2.9 / 2.6 / 2.7 / 2.7 / 2.4 / 2.6 |
| blocks: longest war | 7 / 9 / 8 / 7 / 6 / 7 | 10 / 8 / 9 / 7 / 9 / 9 | 10 / 8 / 9 / 9 / 6 / 8 |
| blocks: countries at war, average | 24.9% / 25.4% / 25.7% / 26.2% / 25.1% / 24.3% | 11.7% / 12.0% / 11.4% / 10.8% / 11.2% / 11.0% | 11.8% / 10.2% / 10.7% / 10.9% / 12.8% / 12.8% |
| blocks: most countries in connected wars | 6 / 5 / 6 / 5 / 5 / 8 | 7 / 9 / 10 / 9 / 9 / 8 | 10 / 11 / 15 / 10 / 12 / 10 |
| blocks: most wars of one country | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 |
| blocks: largest country with its ally, share of GDP | 22.0% / 23.5% / 27.8% / 26.1% / 25.1% / 26.4% | 20.2% / 19.5% / 19.5% / 17.9% / 22.2% / 17.9% | 19.6% / 34.5% / 32.8% / 23.2% / 23.2% / 19.5% |
| blocks: wars declared | 534 / 639 / 526 / 584 / 580 / 553 | 250 / 273 / 236 / 238 / 236 / 236 | 184 / 171 / 168 / 175 / 197 / 229 |
| blocks: conquered | 101 / 91 / 100 / 98 / 92 / 92 | 45 / 48 / 40 / 43 / 48 / 45 | 39 / 42 / 36 / 36 / 51 / 31 |
| blocks: peace with tribute | 259 / 322 / 258 / 294 / 300 / 260 | 149 / 157 / 138 / 149 / 140 / 140 | 105 / 95 / 107 / 108 / 112 / 152 |
| blocks: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: absorbed | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: debts taken over, billion | 90.2 / 36.4 / 43.1 / 24.8 / 30.0 / 70.2 | 8.1 / 19.0 / 31.9 / 8.4 / 18.3 / 24.2 | 2.9 / 14.8 / 2.1 / 62.2 / 17.0 / 6.7 |
| blocks: countries left after a quarter | 80 / 83 / 77 / 85 / 81 / 83 | 117 / 116 / 119 / 119 / 118 / 118 | 125 / 123 / 124 / 123 / 122 / 127 |
| blocks: after half | 55 / 73 / 63 / 60 / 64 / 63 | 109 / 105 / 108 / 106 / 108 / 107 | 114 / 109 / 114 / 114 / 106 / 121 |
| blocks: after three quarters | 44 / 57 / 50 / 50 / 54 / 54 | 96 / 96 / 103 / 99 / 99 / 100 | 107 / 102 / 107 / 109 / 98 / 117 |
| blocks: at the end | 39 / 49 / 40 / 42 / 48 / 48 | 95 / 92 / 100 / 97 / 92 / 95 | 101 / 98 / 104 / 104 / 89 / 109 |
| blocks: largest country, share of GDP | 22.0% / 23.5% / 27.8% / 26.1% / 25.1% / 26.4% | 18.3% / 19.1% / 19.5% / 17.9% / 22.2% / 17.9% | 17.5% / 17.7% / 17.6% / 21.2% / 20.5% / 17.8% |
| blocks: largest country, share of people | 22.0% / 24.3% / 30.1% / 26.4% / 26.4% / 27.6% | 19.1% / 20.5% / 19.1% / 18.8% / 22.0% / 18.7% | 19.3% / 19.0% / 18.9% / 22.6% / 21.1% / 19.3% |
| blocks: most regions of one country | 13 / 13 / 17 / 16 / 14 / 16 | 6 / 10 / 8 / 7 / 11 / 6 | 6 / 10 / 4 / 5 / 8 / 6 |
| blocks: conquerors at the end | 20 / 24 / 19 / 17 / 24 / 22 | 19 / 15 / 18 / 17 / 16 / 17 | 19 / 15 / 18 / 18 / 18 / 15 |
| blocks: happiness of conquerors at the end | -17.9 / -7.7 / -6.3 / -11.3 / -8.8 / -8.2 | 1.3 / -3.0 / 2.5 / -5.0 / -0.4 / -2.4 | -4.5 / -2.7 / 4.1 / 0.2 / -4.4 / -4.3 |
| blocks: revolts | 50 / 65 / 58 / 52 / 59 / 56 | 45 / 32 / 37 / 31 / 32 / 34 | 31 / 27 / 25 / 26 / 37 / 34 |
| blocks: revolts of conquerors | 42 / 44 / 44 / 37 / 49 / 43 | 32 / 21 / 31 / 22 / 23 / 24 | 26 / 20 / 21 / 20 / 24 / 20 |
| blocks: empty years | 4.6% / 5.1% / 4.6% / 5.3% / 5.1% / 4.8% | 4.6% / 5.5% / 5.1% / 5.6% / 5.0% / 5.0% | 5.0% / 6.4% / 7.2% / 5.5% / 5.2% / 6.1% |
| blocks: lead changes | 80 / 18 / 16 / 33 / 20 / 8 | 61 / 18 / 30 / 17 / 12 / 17 | 68 / 4 / 16 / 42 / 27 / 33 |
| blocks: different leaders | 26 / 8 / 10 / 11 / 7 / 7 | 23 / 9 / 7 / 8 / 8 / 8 | 20 / 4 / 4 / 7 / 8 / 6 |
| blocks: small countries in the top 10 | 3 / 6 / 2 / 4 / 7 / 3 | 6 / 6 / 5 / 3 / 5 / 4 | 2 / 5 / 3 / 5 / 3 / 3 |
| blocks: link population and place | 0.01 / -0.04 / 0.02 / 0.01 / -0.12 / -0.00 | 0.00 / -0.12 / 0.02 / -0.05 / -0.02 / -0.08 | 0.12 / -0.09 / -0.12 / 0.03 / 0.13 / 0.09 |
| blocks: world GDP, billion | 11505 / 13750 / 12753 / 14095 / 13738 / 12795 | 13806 / 14999 / 15447 / 14603 / 15480 / 14598 | 13979 / 15620 / 15426 / 14853 / 15012 / 14219 |
| blocks: population, million | 9833 / 10822 / 10566 / 10801 / 11054 / 10735 | 10981 / 11618 / 11827 / 11661 / 11682 / 11597 | 11223 / 12070 / 12101 / 11793 / 11460 / 11604 |
| blocks: lost by the attacker | 296 / 400 / 302 / 345 / 352 / 328 | 198 / 209 / 188 / 192 / 182 / 177 | 184 / 150 / 160 / 189 / 191 / 248 |
| blocks: attacked countries that learned | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: armies that gave up | 262 / 349 / 275 / 305 / 321 / 288 | 172 / 176 / 151 / 167 / 157 / 158 | 121 / 115 / 119 / 122 / 137 / 172 |
| blocks: ended after more than 5 years | 28 / 29 / 36 / 33 / 37 / 37 | 24 / 20 / 29 / 25 / 26 / 24 | 26 / 20 / 19 / 23 / 14 / 26 |
