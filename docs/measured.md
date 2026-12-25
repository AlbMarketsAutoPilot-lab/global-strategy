# Measured numbers of the current rules

The "before" numbers for the next rule change (section 4b of `CLAUDE.md`). Replace them after every change of a game rule.
The first lines of `scripts/measure.ts` explain every number.

State: after Phase 12 step 9c (25 December 2026).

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

## Constant wars with Military alliances: `node scripts/measure.ts now easy:alliances.startRelation=20,alliances.endRelation=10 --only=blocks --turns=100 --runs=6`

easy = alliances from a relation of 20 on, ended below 10. The numbers before step 9c are in `CLAUDE.md`, section 6l.

| 100 turns, every run | now | easy |
|---|---|---|
| blocks: attacks on a country that another one attacks | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: conquered by one that holds no land | 1 / 2 / 0 / 0 / 1 / 0 | 1 / 1 / 1 / 2 / 1 / 1 |
| blocks: countries with a Military alliance at half | 16.1% / 13.6% / 12.7% / 16.9% / 13.3% / 16.4% | 69.4% / 77.3% / 67.5% / 66.7% / 65.1% / 75.0% |
| blocks: at the end | 11.4% / 0.0% / 5.6% / 0.0% / 5.4% / 0.0% | 72.0% / 62.7% / 66.7% / 69.8% / 70.8% / 67.9% |
| blocks: wars that a helper joined | 17 / 8 / 9 / 7 / 6 / 15 | 117 / 136 / 106 / 147 / 111 / 125 |
| blocks: years of small countries with an ally | 7.4% / 9.9% / 6.5% / 6.1% / 5.7% / 7.3% | 50.6% / 51.8% / 50.4% / 48.8% / 44.3% / 52.8% |
| blocks: attacks in 100 years, small, no ally | 18.1 / 19.9 / 18.8 / 17.9 / 17.3 / 17.6 | 16.3 / 16.2 / 15.8 / 13.8 / 15.1 / 15.7 |
| blocks: the same, with an ally | 3.0 / 2.6 / 6.3 / 2.9 / 1.9 / 4.0 | 5.8 / 6.4 / 5.8 / 7.5 / 4.8 / 7.6 |
| blocks: small and attacked alone: conquered | 20.5% / 23.3% / 23.8% / 22.7% / 19.4% / 22.1% | 33.1% / 28.7% / 25.4% / 25.7% / 21.7% / 40.9% |
| blocks: small and helped: conquered | 25.0% / 0.0% / 66.7% / 33.3% / 50.0% / 40.0% | 25.5% / 18.3% / 17.9% / 13.2% / 19.6% / 11.3% |
| blocks: conquered in 100 years, small, no ally | 3.68 / 4.59 / 4.44 / 4.05 / 3.35 / 3.84 | 5.38 / 4.62 / 4.01 / 3.48 / 3.28 / 6.42 |
| blocks: the same, with an ally | 0.74 / 0.00 / 4.17 / 0.97 / 0.93 / 1.59 | 1.42 / 1.16 / 1.03 / 0.99 / 0.91 / 0.85 |
| blocks: questions to an ally answered | 171 / 163 / 164 / 166 / 158 / 163 | 491 / 518 / 492 / 552 / 562 / 518 |
| blocks: of them with no | 82 / 83 / 68 / 81 / 68 / 62 | 248 / 254 / 301 / 298 / 324 / 300 |
| blocks: attacks of two allies | 62 / 54 / 67 / 58 / 56 / 63 | 170 / 195 / 138 / 184 / 181 / 152 |
| blocks: of them conquered the country | 14 / 20 / 19 / 15 / 23 / 22 | 37 / 37 / 29 / 40 / 36 / 36 |
| blocks: attacks of two allies on a small country | 29 / 22 / 23 / 20 / 23 / 22 | 80 / 119 / 87 / 122 / 109 / 85 |
| blocks: of them conquered it | 8 / 8 / 8 / 7 / 9 / 9 | 21 / 24 / 15 / 28 / 22 / 21 |
| blocks: small countries left at half | 19 / 13 / 15 / 15 / 19 / 16 | 15 / 20 / 26 / 23 / 26 / 15 |
| blocks: small countries left (of 70) | 7 / 5 / 4 / 5 / 8 / 7 | 9 / 9 / 12 / 14 / 14 / 8 |
| blocks: years of a war, average | 2.1 / 2.1 / 2.1 / 2.0 / 2.1 / 2.2 | 2.6 / 2.4 / 2.7 / 2.6 / 2.6 / 2.8 |
| blocks: longest war | 8 / 6 / 7 / 9 / 6 / 6 | 7 / 7 / 9 / 9 / 7 / 9 |
| blocks: countries at war, average | 30.9% / 30.4% / 30.4% / 29.0% / 28.6% / 29.9% | 28.6% / 28.4% / 25.9% / 27.8% / 25.9% / 27.2% |
| blocks: most countries in connected wars | 6 / 6 / 6 / 6 / 6 / 6 | 7 / 8 / 7 / 8 / 8 / 8 |
| blocks: most wars of one country | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 |
| blocks: largest country with its ally, share of GDP | 19.7% / 27.1% / 21.1% / 21.2% / 29.8% / 20.1% | 25.6% / 31.7% / 32.0% / 31.8% / 31.4% / 32.0% |
| blocks: wars declared | 644 / 588 / 620 / 602 / 582 / 580 | 399 / 424 / 422 / 444 / 422 / 358 |
| blocks: conquered | 105 / 107 / 104 / 104 / 103 / 100 | 90 / 89 / 86 / 77 / 75 / 84 |
| blocks: peace with tribute | 297 / 279 / 266 / 278 / 287 / 277 | 182 / 206 / 186 / 248 / 217 / 174 |
| blocks: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: absorbed | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: debts taken over, billion | 67.3 / 30.1 / 37.8 / 93.9 / 30.5 / 78.2 | 70.1 / 55.9 / 49.7 / 34.4 / 26.0 / 19.0 |
| blocks: countries left after a quarter | 84 / 89 / 82 / 87 / 86 / 87 | 96 / 96 / 94 / 105 / 103 / 96 |
| blocks: after half | 62 / 59 / 63 / 59 / 60 / 61 | 72 / 75 / 80 / 81 / 86 / 72 |
| blocks: after three quarters | 48 / 45 / 47 / 45 / 46 / 51 | 59 / 63 / 66 / 73 / 73 / 66 |
| blocks: at the end | 35 / 33 / 36 / 36 / 37 / 40 | 50 / 51 / 54 / 63 / 65 / 56 |
| blocks: largest country, share of GDP | 19.7% / 27.1% / 21.1% / 21.2% / 29.8% / 20.1% | 18.7% / 16.7% / 17.4% / 15.9% / 16.4% / 16.9% |
| blocks: largest country, share of people | 21.7% / 29.8% / 24.9% / 25.2% / 32.0% / 25.0% | 20.7% / 19.5% / 19.2% / 19.1% / 18.9% / 18.9% |
| blocks: most regions of one country | 14 / 12 / 15 / 14 / 22 / 14 | 27 / 15 / 11 / 12 / 8 / 10 |
| blocks: conquerors at the end | 23 / 22 / 24 / 24 / 23 / 23 | 20 / 22 / 23 / 20 / 28 / 25 |
| blocks: happiness of conquerors at the end | -11.5 / -11.2 / -8.7 / -7.0 / -5.7 / -7.5 | -3.2 / -3.0 / -1.1 / -2.3 / 3.5 / 2.7 |
| blocks: revolts | 61 / 72 / 84 / 61 / 75 / 56 | 73 / 64 / 59 / 69 / 51 / 50 |
| blocks: revolts of conquerors | 43 / 55 / 65 / 45 / 61 / 47 | 56 / 49 / 48 / 56 / 44 / 43 |
| blocks: empty years | 5.0% / 5.2% / 5.3% / 4.8% / 5.2% / 5.5% | 5.6% / 5.1% / 5.1% / 5.1% / 6.3% / 6.3% |
| blocks: lead changes | 69 / 28 / 28 / 47 / 41 / 49 | 14 / 38 / 38 / 24 / 25 / 22 |
| blocks: different leaders | 28 / 11 / 14 / 18 / 14 / 17 | 6 / 11 / 9 / 8 / 5 / 8 |
| blocks: small countries in the top 10 | 4 / 3 / 1 / 2 / 4 / 4 | 0 / 1 / 2 / 4 / 2 / 1 |
| blocks: link population and place | -0.16 / -0.15 / -0.01 / 0.06 / -0.16 / -0.20 | 0.47 / 0.09 / 0.03 / 0.16 / 0.14 / 0.19 |
| blocks: world GDP, billion | 13097 / 13998 / 13873 / 14074 / 13671 / 13979 | 13656 / 14635 / 15424 / 15461 / 15382 / 15352 |
| blocks: population, million | 10525 / 11172 / 11310 / 11094 / 11157 / 11142 | 11076 / 11675 / 11806 / 11869 / 11942 / 11765 |
| blocks: lost by the attacker | 391 / 362 / 388 / 361 / 368 / 354 | 335 / 385 / 326 / 384 / 391 / 299 |
| blocks: attacked countries that learned | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: armies that gave up | 298 / 286 / 280 / 289 / 304 / 287 | 183 / 213 / 183 / 258 / 216 / 176 |
| blocks: ended after more than 5 years | 34 / 36 / 38 / 36 / 35 / 39 | 38 / 39 / 45 / 48 / 44 / 43 |
