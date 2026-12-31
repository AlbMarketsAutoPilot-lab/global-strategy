# Measured numbers of the current rules

The "before" numbers for the next rule change (section 4b of `CLAUDE.md`). Replace them after every change of a game rule.
The first lines of `scripts/measure.ts` explain every number.

State: after Phase 12 step 10 (25 December 2026).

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
| blocks: conquered by one that holds no land | 2 / 2 / 0 / 0 / 2 / 0 | 0 / 0 / 1 / 0 / 0 / 0 | 0 / 1 / 0 / 0 / 0 / 0 |
| blocks: countries with a Military alliance at half | 6.5% / 6.1% / 3.3% / 6.3% / 0.0% / 9.2% | 3.5% / 0.0% / 1.8% / 0.0% / 5.7% / 3.7% | 25.2% / 20.5% / 13.9% / 17.4% / 19.6% / 16.1% |
| blocks: at the end | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 0.0% / 2.1% / 0.0% / 0.0% / 4.3% / 4.2% | 26.8% / 15.8% / 20.0% / 18.8% / 25.2% / 26.9% |
| blocks: wars that a helper joined | 18 / 18 / 31 / 29 / 9 / 19 | 106 / 94 / 99 / 93 / 117 / 119 | 139 / 115 / 102 / 115 / 138 / 122 |
| blocks: years of small countries with an ally | 3.4% / 4.3% / 2.3% / 2.9% / 3.1% / 2.9% | 0.8% / 0.0% / 0.5% / 0.0% / 1.6% / 1.3% | 9.5% / 10.3% / 7.2% / 8.2% / 6.2% / 5.7% |
| blocks: attacks in 100 years, small, no ally | 20.9 / 18.5 / 17.3 / 16.5 / 18.6 / 17.7 | 12.6 / 9.7 / 9.7 / 9.7 / 10.7 / 9.8 | 10.5 / 9.7 / 8.0 / 8.2 / 9.0 / 8.2 |
| blocks: the same, with an ally | 2.0 / 1.3 / 4.9 / 3.8 / 0.0 / 0.0 | 3.1 / 0.0 / 5.0 / 0.0 / 14.7 / 5.6 | 3.6 / 2.6 / 3.4 / 2.2 / 3.5 / 6.1 |
| blocks: small and attacked alone: conquered | 24.7% / 23.3% / 25.1% / 25.0% / 19.6% / 21.2% | 22.2% / 31.5% / 32.7% / 22.7% / 32.2% / 32.2% | 35.0% / 35.7% / 42.9% / 34.8% / 32.6% / 39.5% |
| blocks: small and helped: conquered | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 6.7% / 0.0% / 0.0% / 25.0% / 0.0% / 0.0% |
| blocks: conquered in 100 years, small, no ally | 5.12 / 4.27 / 4.30 / 4.10 / 3.62 / 3.74 | 2.77 / 3.00 / 3.11 / 2.14 / 3.37 / 3.01 | 3.58 / 3.39 / 3.45 / 2.86 / 2.81 / 3.17 |
| blocks: the same, with an ally | 0.00 / 0.00 / 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 / 0.00 / 0.00 / 0.00 | 0.24 / 0.00 / 0.00 / 0.55 / 0.00 / 0.00 |
| blocks: countries with a protector at half | 19.4% / 18.2% / 20.0% / 18.8% / 20.8% / 18.5% | 68.1% / 78.3% / 76.6% / 78.3% / 74.5% / 73.8% | 65.8% / 67.5% / 72.2% / 67.8% / 70.5% / 67.0% |
| blocks: countries with a protector at the end | 19.5% / 16.7% / 20.8% / 20.0% / 24.4% / 24.4% | 75.3% / 78.1% / 78.9% / 72.6% / 76.3% / 75.0% | 68.0% / 70.3% / 70.0% / 68.8% / 67.0% / 67.3% |
| blocks: vassalages begun | 18 / 16 / 19 / 18 / 16 / 18 | 117 / 120 / 132 / 116 / 123 / 130 | 111 / 120 / 118 / 113 / 117 / 109 |
| blocks: years of all vassalages | 975 / 962 / 1150 / 1070 / 1029 / 1084 | 7036 / 7524 / 7433 / 7470 / 7209 / 7244 | 7074 / 7551 / 7483 / 7345 / 7374 / 7273 |
| blocks: ended because of the fee | 4 / 2 / 2 / 2 / 1 / 3 | 21 / 19 / 23 / 20 / 20 / 30 | 21 / 24 / 21 / 18 / 24 / 19 |
| blocks: most vassals of one country | 4 / 4 / 4 / 4 / 4 / 4 | 11 / 11 / 11 / 13 / 11 / 15 | 10 / 10 / 10 / 9 / 10 / 10 |
| blocks: largest country with its vassals, share of GDP | 23.3% / 26.1% / 23.8% / 26.4% / 27.6% / 23.9% | 25.2% / 25.0% / 27.0% / 24.2% / 26.2% / 29.4% | 26.3% / 23.9% / 23.9% / 23.0% / 23.6% / 22.4% |
| blocks: years of small countries with a protector | 16.0% / 20.9% / 26.9% / 22.5% / 16.8% / 14.4% | 82.3% / 86.8% / 87.1% / 81.7% / 84.7% / 83.9% | 81.6% / 80.0% / 83.2% / 79.2% / 83.1% / 81.9% |
| blocks: attacks in 100 years, small, with a protector | 1.3 / 2.2 / 3.8 / 3.7 / 2.2 / 3.0 | 2.1 / 1.6 / 1.9 / 1.9 / 2.2 / 2.4 | 2.3 / 1.5 / 1.7 / 1.8 / 2.4 / 2.0 |
| blocks: small and protected: conquered | 100.0% / 37.5% / 29.4% / 20.0% / 42.9% / 50.0% | 19.4% / 17.2% / 16.7% / 18.2% / 16.0% / 11.0% | 18.5% / 25.9% / 20.6% / 22.6% / 12.0% / 17.1% |
| blocks: conquered in 100 years, small, with a protector | 1.29 / 0.81 / 1.05 / 0.74 / 0.96 / 1.51 | 0.40 / 0.27 / 0.31 / 0.34 / 0.34 / 0.25 | 0.42 / 0.39 / 0.35 / 0.40 / 0.29 / 0.34 |
| blocks: attacks of a protector with a vassal | 2 / 3 / 1 / 1 / 0 / 0 | 39 / 28 / 29 / 29 / 22 / 32 | 8 / 18 / 14 / 19 / 14 / 17 |
| blocks: fees, billion | 2785.1 / 2315.3 / 3023.9 / 2524.7 / 2289.3 / 2381.7 | 18036.8 / 18558.8 / 16715.8 / 16305.7 / 14108.0 / 14549.6 | 16950.1 / 16964.2 / 15357.6 / 14621.5 / 13589.1 / 12552.3 |
| blocks: questions to an ally answered | 51 / 57 / 47 / 47 / 37 / 53 | 52 / 39 / 47 / 35 / 46 / 49 | 197 / 170 / 160 / 153 / 167 / 178 |
| blocks: of them with no | 18 / 12 / 10 / 12 / 7 / 17 | 0 / 0 / 4 / 2 / 2 / 1 | 38 / 56 / 77 / 43 / 50 / 68 |
| blocks: attacks of two allies | 20 / 27 / 20 / 19 / 16 / 21 | 48 / 29 / 36 / 31 / 37 / 41 | 123 / 86 / 67 / 89 / 88 / 88 |
| blocks: of them conquered the country | 2 / 6 / 4 / 2 / 7 / 6 | 10 / 5 / 5 / 4 / 4 / 4 | 23 / 19 / 17 / 22 / 14 / 14 |
| blocks: attacks of two allies on a small country | 6 / 12 / 13 / 5 / 7 / 11 | 25 / 16 / 19 / 21 / 24 / 23 | 76 / 51 / 49 / 57 / 66 / 58 |
| blocks: of them conquered it | 2 / 3 / 3 / 2 / 4 / 4 | 5 / 2 / 1 / 3 / 4 / 2 | 13 / 11 / 8 / 13 / 6 / 9 |
| blocks: small countries left at half | 15 / 21 / 16 / 16 / 17 / 19 | 50 / 46 / 50 / 47 / 46 / 46 | 48 / 49 / 49 / 50 / 50 / 46 |
| blocks: small countries left (of 70) | 7 / 10 / 11 / 11 / 13 / 9 | 36 / 43 / 41 / 41 / 39 / 42 | 40 / 41 / 42 / 38 / 45 / 41 |
| blocks: years of a war, average | 2.0 / 1.9 / 2.1 / 2.1 / 2.0 / 2.0 | 2.3 / 2.4 / 2.5 / 2.5 / 2.4 / 2.5 | 2.5 / 2.7 / 2.9 / 2.7 / 2.5 / 2.5 |
| blocks: longest war | 6 / 7 / 7 / 6 / 6 / 6 | 9 / 7 / 10 / 7 / 7 / 7 | 9 / 8 / 9 / 8 / 11 / 6 |
| blocks: countries at war, average | 26.8% / 25.8% / 25.5% / 25.4% / 26.1% / 25.7% | 13.1% / 10.3% / 10.9% / 10.6% / 11.6% / 12.2% | 12.8% / 11.8% / 10.5% / 11.5% / 11.9% / 11.1% |
| blocks: most countries in connected wars | 6 / 5 / 7 / 6 / 5 / 8 | 8 / 9 / 9 / 9 / 9 / 10 | 9 / 8 / 15 / 11 / 9 / 9 |
| blocks: most wars of one country | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 |
| blocks: largest country with its ally, share of GDP | 22.9% / 24.3% / 23.8% / 24.3% / 27.1% / 23.5% | 19.5% / 18.7% / 21.2% / 17.7% / 18.4% / 20.5% | 23.0% / 35.6% / 34.1% / 37.1% / 35.1% / 34.3% |
| blocks: wars declared | 599 / 590 / 544 / 547 / 572 / 587 | 289 / 216 / 243 / 228 / 249 / 258 | 213 / 186 / 164 / 189 / 206 / 197 |
| blocks: conquered | 99 / 98 / 92 / 95 / 99 / 95 | 55 / 44 / 50 / 45 / 47 / 44 | 43 / 39 / 40 / 44 / 37 / 36 |
| blocks: peace with tribute | 257 / 289 / 263 / 275 / 277 / 279 | 163 / 113 / 115 / 124 / 148 / 156 | 125 / 112 / 96 / 106 / 141 / 128 |
| blocks: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: absorbed | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: debts taken over, billion | 135.4 / 28.4 / 41.3 / 39.2 / 45.4 / 48.0 | 25.4 / 14.6 / 25.4 / 17.7 / 2.3 / 10.0 | 38.1 / 41.9 / 8.9 / 19.5 / 6.4 / 19.8 |
| blocks: countries left after a quarter | 81 / 83 / 79 / 86 / 81 / 82 | 119 / 114 / 122 / 119 / 115 / 116 | 121 / 124 / 126 / 124 / 123 / 123 |
| blocks: after half | 62 / 66 / 60 / 64 / 53 / 65 | 113 / 106 / 111 / 106 / 106 / 107 | 111 / 117 / 115 / 115 / 112 / 112 |
| blocks: after three quarters | 48 / 50 / 54 / 54 / 49 / 52 | 94 / 101 / 96 / 101 / 97 / 101 | 104 / 113 / 106 / 106 / 108 / 108 |
| blocks: at the end | 41 / 42 / 48 / 45 / 41 / 45 | 85 / 96 / 90 / 95 / 93 / 96 | 97 / 101 / 100 / 96 / 103 / 104 |
| blocks: largest country, share of GDP | 22.9% / 24.3% / 23.8% / 24.3% / 27.1% / 23.5% | 19.5% / 18.7% / 21.2% / 17.7% / 18.0% / 20.5% | 19.3% / 18.3% / 17.6% / 20.4% / 17.7% / 17.5% |
| blocks: largest country, share of people | 24.4% / 24.4% / 28.6% / 25.4% / 28.5% / 25.9% | 20.3% / 19.3% / 20.5% / 19.1% / 19.2% / 20.2% | 20.0% / 19.4% / 19.1% / 21.6% / 19.0% / 19.1% |
| blocks: most regions of one country | 15 / 23 / 16 / 15 / 21 / 13 | 11 / 10 / 12 / 8 / 8 / 11 | 10 / 6 / 8 / 5 / 6 / 4 |
| blocks: conquerors at the end | 24 / 17 / 24 / 24 / 17 / 21 | 17 / 15 / 14 / 21 / 16 / 20 | 16 / 16 / 17 / 23 / 17 / 21 |
| blocks: happiness of conquerors at the end | -6.8 / -16.1 / -6.9 / -6.0 / -13.2 / -8.4 | -3.9 / 2.7 / -1.3 / 2.5 / -3.2 / 1.5 | 1.2 / 5.1 / 5.7 / -0.7 / 2.2 / 6.6 |
| blocks: revolts | 69 / 63 / 61 / 47 / 58 / 56 | 38 / 33 / 39 / 22 / 37 / 26 | 27 / 19 / 22 / 34 / 27 / 17 |
| blocks: revolts of conquerors | 63 / 47 / 49 / 38 / 43 / 50 | 27 / 19 / 28 / 21 / 32 / 19 | 25 / 11 / 18 / 20 / 15 / 11 |
| blocks: empty years | 5.3% / 5.6% / 4.4% / 5.5% / 4.7% / 5.0% | 4.6% / 5.5% / 5.4% / 5.2% / 5.3% / 5.2% | 4.8% / 7.7% / 5.9% / 6.6% / 4.9% / 7.1% |
| blocks: lead changes | 75 / 23 / 44 / 7 / 23 / 39 | 35 / 23 / 15 / 21 / 6 / 7 | 42 / 5 / 21 / 14 / 17 / 11 |
| blocks: different leaders | 27 / 9 / 16 / 6 / 8 / 18 | 17 / 10 / 8 / 10 / 7 / 7 | 18 / 3 / 3 / 5 / 5 / 5 |
| blocks: small countries in the top 10 | 2 / 4 / 5 / 4 / 5 / 3 | 6 / 5 / 4 / 6 / 5 / 6 | 3 / 4 / 2 / 4 / 4 / 4 |
| blocks: link population and place | 0.26 / -0.00 / -0.07 / -0.02 / -0.12 / 0.22 | -0.04 / 0.04 / -0.03 / -0.13 / -0.02 / 0.02 | -0.05 / -0.01 / 0.05 / 0.04 / -0.04 / -0.06 |
| blocks: world GDP, billion | 12970 / 14364 / 13280 / 13496 / 13215 / 13040 | 14012 / 15342 / 15320 / 15490 / 14221 / 15215 | 14089 / 15974 / 15247 / 14238 / 15765 / 15085 |
| blocks: population, million | 10304 / 11084 / 10743 / 10933 / 10587 / 10644 | 10920 / 11919 / 11755 / 11804 / 11548 / 11682 | 11394 / 12148 / 12085 / 11945 / 11869 / 11951 |
| blocks: lost by the attacker | 333 / 350 / 312 / 319 / 336 / 343 | 219 / 159 / 177 / 170 / 200 / 206 | 236 / 184 / 150 / 183 / 213 / 203 |
| blocks: attacked countries that learned | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: armies that gave up | 263 / 308 / 276 / 289 / 286 / 294 | 181 / 137 / 142 / 136 / 174 / 180 | 146 / 126 / 113 / 129 / 150 / 138 |
| blocks: ended after more than 5 years | 28 / 27 / 31 / 37 / 38 / 33 | 24 / 22 / 26 / 25 / 24 / 29 | 23 / 22 / 29 / 22 / 23 / 18 |
