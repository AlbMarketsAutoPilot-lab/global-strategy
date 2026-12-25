# Measured numbers of the current rules

The "before" numbers for the next rule change (section 4b of `CLAUDE.md`). Replace them after every change of a game rule.
The first lines of `scripts/measure.ts` explain every number.

State: after Phase 12 step 9b (25 December 2026).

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

## Constant wars with Military alliances: `node scripts/measure.ts now none:war.defeat.morale=0 double:war.defeat.morale=0.2 --only=blocks --turns=100 --runs=6`

none = no less morale after a lost war (the robots then also offer peace without tribute); double = 20 points.

| 100 turns, every run | now | none | double |
|---|---|---|---|
| blocks: attacks on a country that another one attacks | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: conquered by one that holds no land | 2 / 1 / 1 / 2 / 1 / 1 | 4 / 2 / 2 / 5 / 3 / 4 | 2 / 0 / 1 / 0 / 1 / 2 |
| blocks: countries with a Military alliance at half | 17.4% / 4.1% / 12.2% / 19.7% / 7.4% / 12.8% | 14.0% / 9.8% / 20.7% / 13.8% / 17.5% / 9.7% | 11.5% / 18.9% / 16.0% / 14.3% / 7.1% / 12.5% |
| blocks: at the end | 7.4% / 0.0% / 0.0% / 6.3% / 0.0% / 0.0% | 0.0% / 0.0% / 12.5% / 0.0% / 0.0% / 0.0% | 0.0% / 0.0% / 0.0% / 12.9% / 6.1% / 6.9% |
| blocks: wars that a helper joined | 21 / 5 / 15 / 18 / 6 / 10 | 21 / 22 / 26 / 22 / 30 / 22 | 8 / 11 / 17 / 14 / 8 / 14 |
| blocks: years of small countries with an ally | 8.5% / 6.6% / 8.8% / 6.3% / 5.1% / 7.2% | 8.3% / 9.7% / 8.3% / 8.1% / 7.4% / 7.7% | 6.4% / 6.4% / 8.3% / 5.9% / 6.0% / 7.1% |
| blocks: attacks in 100 years, small, no ally | 21.4 / 21.0 / 22.8 / 20.2 / 20.0 / 20.8 | 26.9 / 27.3 / 29.1 / 28.0 / 24.9 / 27.6 | 20.1 / 21.2 / 22.7 / 19.7 / 21.7 / 20.4 |
| blocks: the same, with an ally | 5.3 / 2.1 / 3.0 / 5.0 / 3.9 / 5.7 | 6.0 / 5.4 / 6.3 / 10.5 / 6.0 / 6.3 | 1.1 / 3.4 / 3.2 / 8.2 / 3.5 / 4.7 |
| blocks: small and attacked alone: conquered | 30.1% / 23.8% / 28.5% / 19.8% / 23.5% / 28.1% | 15.9% / 15.1% / 13.7% / 19.2% / 20.9% / 17.6% | 24.3% / 23.7% / 29.6% / 23.9% / 22.8% / 28.9% |
| blocks: small and helped: conquered | 0.0% / 0.0% / 0.0% / 20.0% / 0.0% / 20.0% | 0.0% / 0.0% / 11.1% / 0.0% / 16.7% / 0.0% | 0.0% / 0.0% / 0.0% / 14.3% / 0.0% / 25.0% |
| blocks: conquered in 100 years, small, no ally | 6.38 / 4.97 / 6.51 / 3.97 / 4.66 / 5.83 | 4.21 / 4.09 / 3.96 / 5.34 / 5.18 / 4.81 | 4.84 / 5.00 / 6.73 / 4.69 / 4.90 / 5.85 |
| blocks: the same, with an ally | 0.00 / 0.00 / 0.00 / 0.99 / 0.00 / 1.14 | 0.00 / 0.00 / 0.69 / 0.00 / 1.00 / 0.00 | 0.00 / 0.00 / 0.00 / 1.18 / 0.00 / 1.18 |
| blocks: small countries left (of 70) | 4 / 3 / 3 / 9 / 4 / 3 | 7 / 7 / 6 / 6 / 4 / 6 | 6 / 6 / 1 / 4 / 4 / 4 |
| blocks: years of a war, average | 2.1 / 2.0 / 1.9 / 2.0 / 2.0 / 2.1 | 1.8 / 1.9 / 1.8 / 1.9 / 2.0 / 2.0 | 2.0 / 2.0 / 2.0 / 2.0 / 2.0 / 2.1 |
| blocks: longest war | 7 / 6 / 7 / 7 / 6 / 7 | 8 / 8 / 8 / 7 / 6 / 6 | 6 / 6 / 7 / 8 / 6 / 8 |
| blocks: countries at war, average | 32.1% / 30.3% / 29.9% / 30.9% / 28.8% / 28.2% | 38.1% / 40.6% / 41.4% / 38.6% / 37.3% / 40.8% | 30.6% / 29.5% / 29.5% / 30.6% / 30.6% / 29.4% |
| blocks: most countries in connected wars | 4 / 4 / 5 / 6 / 5 / 6 | 7 / 7 / 7 / 7 / 7 / 7 | 5 / 4 / 5 / 6 / 4 / 6 |
| blocks: most wars of one country | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 |
| blocks: largest country with its ally, share of GDP | 28.7% / 26.8% / 27.1% / 20.6% / 24.6% / 27.0% | 18.7% / 26.1% / 28.3% / 23.9% / 24.0% / 26.9% | 25.5% / 27.7% / 27.7% / 26.8% / 27.4% / 32.1% |
| blocks: wars declared | 626 / 678 / 634 / 666 / 672 / 585 | 924 / 1024 / 1133 / 930 / 841 / 972 | 662 / 656 / 603 / 650 / 691 / 578 |
| blocks: conquered | 113 / 113 / 113 / 108 / 105 / 110 | 105 / 101 / 108 / 102 / 106 / 103 | 108 / 105 / 112 / 109 / 107 / 111 |
| blocks: peace with tribute | 259 / 258 / 240 / 318 / 314 / 230 | 114 / 117 / 138 / 107 / 115 / 102 | 281 / 274 / 249 / 294 / 290 / 238 |
| blocks: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: absorbed | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: debts taken over, billion | 66.1 / 67.9 / 64.5 / 30.4 / 49.9 / 215.9 | 65.9 / 57.9 / 65.9 / 95.8 / 92.5 / 117.0 | 32.5 / 66.8 / 44.5 / 154.8 / 47.7 / 27.4 |
| blocks: countries left after a quarter | 76 / 81 / 69 / 77 / 81 / 75 | 83 / 86 / 90 / 80 / 80 / 80 | 75 / 79 / 74 / 81 / 81 / 73 |
| blocks: after half | 46 / 49 / 49 / 61 / 54 / 47 | 57 / 61 / 58 / 58 / 57 / 62 | 52 / 53 / 50 / 56 / 56 / 48 |
| blocks: after three quarters | 34 / 39 / 35 / 42 / 43 / 34 | 43 / 44 / 44 / 47 / 42 / 45 | 40 / 40 / 37 / 41 / 44 / 35 |
| blocks: at the end | 27 / 27 / 27 / 32 / 35 / 30 | 35 / 39 / 32 / 38 / 34 / 37 | 32 / 35 / 28 / 31 / 33 / 29 |
| blocks: largest country, share of GDP | 28.6% / 26.8% / 27.1% / 20.6% / 24.6% / 27.0% | 18.7% / 26.1% / 28.1% / 23.9% / 24.0% / 26.9% | 25.5% / 27.7% / 27.7% / 26.8% / 27.4% / 32.1% |
| blocks: largest country, share of people | 30.6% / 29.4% / 28.4% / 21.3% / 27.2% / 27.6% | 21.4% / 30.5% / 29.3% / 20.9% / 22.0% / 27.3% | 32.4% / 24.2% / 27.4% / 25.4% / 28.4% / 28.8% |
| blocks: most regions of one country | 18 / 21 / 18 / 12 / 14 / 19 | 16 / 20 / 17 / 13 / 19 / 21 | 23 / 15 / 20 / 21 / 20 / 29 |
| blocks: conquerors at the end | 19 / 16 / 18 / 19 / 22 / 19 | 22 / 24 / 17 / 22 / 19 / 20 | 21 / 23 / 19 / 18 / 23 / 19 |
| blocks: happiness of conquerors at the end | -11.4 / -15.7 / -6.1 / -17.8 / -9.2 / -12.2 | -9.7 / -9.5 / -17.6 / -9.4 / -4.6 / -9.1 | -7.6 / -7.8 / -6.6 / -9.6 / -4.8 / -9.1 |
| blocks: revolts | 64 / 61 / 67 / 61 / 62 / 53 | 77 / 78 / 68 / 63 / 58 / 68 | 76 / 55 / 53 / 58 / 64 / 42 |
| blocks: revolts of conquerors | 60 / 51 / 56 / 51 / 50 / 41 | 65 / 66 / 57 / 54 / 51 / 54 | 69 / 46 / 43 / 49 / 54 / 35 |
| blocks: empty years | 5.6% / 5.0% / 5.0% / 4.8% / 5.2% / 5.3% | 4.2% / 4.2% / 4.1% / 4.9% / 5.1% / 4.8% | 5.2% / 5.4% / 6.0% / 4.5% / 5.1% / 5.5% |
| blocks: lead changes | 64 / 50 / 43 / 58 / 63 / 58 | 70 / 49 / 36 / 27 / 30 / 61 | 78 / 52 / 51 / 54 / 40 / 53 |
| blocks: different leaders | 25 / 24 / 18 / 22 / 24 / 20 | 28 / 19 / 18 / 14 / 18 / 21 | 27 / 21 / 16 / 19 / 18 / 17 |
| blocks: small countries in the top 10 | 2 / 2 / 1 / 5 / 1 / 0 | 3 / 2 / 2 / 2 / 1 / 3 | 4 / 3 / 1 / 0 / 2 / 3 |
| blocks: link population and place | -0.11 / -0.24 / 0.04 / -0.10 / -0.10 / -0.07 | -0.14 / -0.02 / -0.21 / 0.05 / 0.12 / -0.04 | -0.05 / -0.15 / -0.04 / 0.10 / -0.14 / -0.21 |
| blocks: world GDP, billion | 12228 / 13324 / 12815 / 14323 / 13314 / 13326 | 12464 / 13580 / 13867 / 14522 / 14675 / 14097 | 13344 / 13293 / 15222 / 14769 / 14451 / 13910 |
| blocks: population, million | 9528 / 10548 / 10638 / 10989 / 10435 / 10550 | 10150 / 10924 / 11112 / 11067 / 11332 / 10828 | 10405 / 10803 / 11147 / 11244 / 11106 / 10928 |
| blocks: lost by the attacker | 305 / 333 / 313 / 363 / 354 / 276 | 581 / 633 / 664 / 567 / 509 / 590 | 339 / 339 / 300 / 347 / 363 / 281 |
| blocks: attacked countries that learned | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: armies that gave up | 278 / 282 / 265 / 344 / 333 / 248 | 96 / 104 / 124 / 101 / 92 / 84 | 302 / 289 / 261 / 301 / 299 / 247 |
| blocks: ended after more than 5 years | 34 / 37 / 28 / 41 / 41 / 35 | 30 / 36 / 33 / 36 / 31 / 35 | 34 / 32 / 32 / 39 / 42 / 36 |
