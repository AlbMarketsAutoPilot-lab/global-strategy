# Measured numbers of the current rules

The "before" numbers for the next rule change (section 4b of `CLAUDE.md`). Replace them after every change of a game rule.
The first lines of `scripts/measure.ts` explain every number.

State: after Phase 12 step 12 (31 December 2026): uprisings. The usual games without wars are the same as before; all tables were played again.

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
| wars: empty years | 6.4% / 6.6% |
| wars: lead changes | 21 / 6 |
| wars: different leaders | 11 / 5 |
| wars: small countries in the top 10 | 8 / 6 |
| wars: link population and place | -0.30 / -0.15 |
| wars: largest country, share of GDP | 18.3% / 17.8% |
| wars: most regions of one country | 1 / 1 |
| wars: happiness of conquerors at the end | 3.1 / 3.7 |
| wars: revolts | 0 / 1 |
| wars: revolts of conquerors | 0 / 1 |
| wars: slowest turn, ms | 2255 / 2052 |
| wars: declared | 25 / 25 |
| wars: ended by a capital | 8 / 5 |
| wars: with tribute | 16 / 19 |
| wars: ended | 25 / 25 |
| wars: still fighting | 0 / 0 |
| wars: years, all together | 135 / 149 |
| wars: GDP share of those that fought | 22.7% / 48.9% |
| wars: world GDP, billion | 10436 / 10874 |
| wars: lost by the attacker | 9 / 12 |
| wars: attacked countries that learned | 0 / 0 |
| wars: armies that gave up | 8 / 9 |
| wars: ended after more than 5 years | 13 / 16 |
| wars: uprisings | 2 / 2 |
| wars: of them won (a free country again) | 0 / 0 |
| wars: of them lost | 2 / 2 |
| wars: years of all uprisings | 6 / 6 |
| wars: share of the regions that fight, average | 1.9% / 3.0% |
| wars: most uprisings in one country at once | 1 / 1 |
| wars: killed in uprisings, million | 3.2 / 3.0 |

## Constant wars: `node scripts/measure.ts now --only=rounds --turns=100 --runs=6`

| 100 turns, every run | now |
|---|---|
| rounds: wars declared | 652 / 725 / 711 / 732 / 722 / 726 |
| rounds: conquered | 155 / 148 / 166 / 150 / 160 / 176 |
| rounds: peace with tribute | 384 / 457 / 421 / 468 / 430 / 440 |
| rounds: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: absorbed | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: debts taken over, billion | 71.3 / 35.2 / 56.4 / 52.9 / 76.9 / 76.4 |
| rounds: countries left after a quarter | 87 / 95 / 99 / 101 / 101 / 96 |
| rounds: after half | 69 / 70 / 81 / 82 / 75 / 74 |
| rounds: after three quarters | 55 / 61 / 63 / 64 / 65 / 65 |
| rounds: at the end | 52 / 49 / 58 / 62 / 56 / 53 |
| rounds: largest country, share of GDP | 28.1% / 28.1% / 22.5% / 23.2% / 22.1% / 19.4% |
| rounds: largest country, share of people | 30.9% / 25.2% / 26.1% / 21.8% / 26.6% / 22.0% |
| rounds: most regions of one country | 15 / 14 / 11 / 11 / 12 / 11 |
| rounds: conquerors at the end | 21 / 24 / 20 / 26 / 28 / 26 |
| rounds: happiness of conquerors at the end | -10.6 / -8.6 / -13.6 / -4.2 / -2.8 / -4.7 |
| rounds: revolts | 80 / 90 / 96 / 75 / 92 / 91 |
| rounds: revolts of conquerors | 57 / 51 / 68 / 55 / 70 / 70 |
| rounds: empty years | 4.1% / 4.0% / 3.7% / 4.1% / 4.1% / 4.2% |
| rounds: lead changes | 62 / 44 / 47 / 43 / 62 / 60 |
| rounds: different leaders | 27 / 16 / 19 / 20 / 19 / 23 |
| rounds: small countries in the top 10 | 6 / 4 / 6 / 5 / 5 / 2 |
| rounds: link population and place | -0.41 / -0.04 / -0.38 / -0.31 / -0.13 / -0.38 |
| rounds: world GDP, billion | 11444 / 14189 / 13906 / 14810 / 14212 / 13825 |
| rounds: population, million | 9567 / 10519 / 10620 / 11218 / 11076 / 10875 |
| rounds: lost by the attacker | 466 / 520 / 487 / 532 / 508 / 507 |
| rounds: attacked countries that learned | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: armies that gave up | 416 / 495 / 447 / 494 / 459 / 471 |
| rounds: ended after more than 5 years | 48 / 55 / 68 / 59 / 54 / 57 |
| rounds: uprisings | 524 / 520 / 502 / 446 / 453 / 498 |
| rounds: of them won (a free country again) | 67 / 57 / 84 / 72 / 76 / 89 |
| rounds: of them lost | 439 / 445 / 410 / 362 / 365 / 400 |
| rounds: years of all uprisings | 695 / 662 / 642 / 592 / 586 / 632 |
| rounds: share of the regions that fight, average | 10.5% / 10.6% / 11.0% / 10.4% / 10.5% / 10.5% |
| rounds: most uprisings in one country at once | 7 / 8 / 8 / 5 / 7 / 7 |
| rounds: killed in uprisings, million | 418.2 / 382.1 / 361.2 / 231.4 / 268.9 / 288.6 |

## Constant wars with Military alliances and vassals: `node scripts/measure.ts now easy:vassals.startRelation=20,vassals.lowestRelation=20 both:vassals.startRelation=20,vassals.lowestRelation=20,alliances.startRelation=20,alliances.endRelation=10 --only=blocks --turns=100 --runs=6`

easy = vassals from a relation of 20 on; both = Military alliances from 20 on too, ended below 10. Without vassals (`none:vassals.startRelation=100`) the games are those of step 9c;
the averages before step 10 are in `CLAUDE.md`, section 6l.

| 100 turns, every run | now | easy | both |
|---|---|---|---|
| blocks: attacks on a country that another one attacks | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: conquered by one that holds no land | 3 / 8 / 4 / 4 / 3 / 3 | 0 / 2 / 1 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: countries with a Military alliance at half | 2.7% / 2.7% / 10.8% / 2.4% / 2.4% / 7.1% | 1.7% / 1.6% / 0.0% / 1.7% / 3.4% / 1.7% | 20.5% / 16.8% / 20.0% / 21.7% / 25.6% / 18.2% |
| blocks: at the end | 0.0% / 3.1% / 0.0% / 0.0% / 0.0% / 0.0% | 3.6% / 1.8% / 1.7% / 5.3% / 3.7% / 3.7% | 21.4% / 18.3% / 19.1% / 10.5% / 30.9% / 17.5% |
| blocks: wars that a helper joined | 16 / 30 / 23 / 16 / 7 / 21 | 112 / 135 / 97 / 109 / 127 / 127 | 114 / 95 / 102 / 109 / 151 / 142 |
| blocks: years of small countries with an ally | 1.8% / 2.8% / 4.5% / 1.8% / 2.1% / 3.4% | 1.1% / 1.2% / 0.2% / 1.2% / 1.3% / 1.1% | 9.0% / 4.1% / 9.3% / 7.4% / 8.9% / 7.6% |
| blocks: attacks in 100 years, small, no ally | 18.1 / 17.5 / 18.8 / 18.8 / 16.4 / 16.8 | 10.5 / 11.9 / 9.8 / 8.8 / 10.2 / 10.6 | 11.3 / 8.6 / 8.5 / 9.2 / 9.2 / 9.7 |
| blocks: the same, with an ally | 0.0 / 1.3 / 3.8 / 0.0 / 0.0 / 2.2 | 0.0 / 3.3 / 0.0 / 8.3 / 0.0 / 1.9 | 3.6 / 2.8 / 4.5 / 3.2 / 5.3 / 5.0 |
| blocks: small and attacked alone: conquered | 27.3% / 29.5% / 29.3% / 28.6% / 26.4% / 25.1% | 36.2% / 28.8% / 28.6% / 32.0% / 34.9% / 31.7% | 32.5% / 37.5% / 39.1% / 42.9% / 36.5% / 22.9% |
| blocks: small and helped: conquered | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 50.0% | 0.0% / 0.0% / 0.0% / 20.0% / 0.0% / 0.0% | 13.3% / 66.7% / 5.3% / 41.7% / 13.0% / 16.7% |
| blocks: conquered in 100 years, small, no ally | 4.86 / 5.17 / 5.43 / 5.35 / 4.26 / 4.14 | 3.67 / 3.39 / 2.81 / 2.77 / 3.56 / 3.35 | 3.62 / 3.16 / 3.29 / 3.86 / 3.26 / 2.16 |
| blocks: the same, with an ally | 0.00 / 0.00 / 0.00 / 0.00 / 0.00 / 1.08 | 0.00 / 0.00 / 0.00 / 1.67 / 0.00 / 0.00 | 0.45 / 1.89 / 0.22 / 1.33 / 0.69 / 0.76 |
| blocks: countries with a protector at half | 14.7% / 21.9% / 18.9% / 17.6% / 18.3% / 17.6% | 67.2% / 72.0% / 71.7% / 75.0% / 71.2% / 71.9% | 65.0% / 69.7% / 67.5% / 70.0% / 64.1% / 64.5% |
| blocks: countries with a protector at the end | 16.9% / 29.2% / 19.6% / 23.7% / 23.6% / 23.3% | 68.5% / 78.9% / 73.9% / 73.7% / 75.7% / 73.1% | 66.1% / 70.8% / 70.4% / 71.9% / 61.8% / 63.2% |
| blocks: vassalages begun | 19 / 24 / 20 / 18 / 19 / 21 | 131 / 154 / 138 / 136 / 138 / 136 | 120 / 116 / 117 / 124 / 130 / 123 |
| blocks: years of all vassalages | 1058 / 1420 / 1211 / 1318 / 1390 / 1311 | 7620 / 8066 / 8011 / 8152 / 7898 / 7894 | 7483 / 7976 / 7651 / 7990 / 7106 / 7453 |
| blocks: ended because of the fee | 2 / 1 / 3 / 1 / 1 / 3 | 27 / 32 / 23 / 28 / 26 / 29 | 23 / 17 / 13 / 20 / 31 / 25 |
| blocks: most vassals of one country | 4 / 5 / 4 / 4 / 4 / 4 | 12 / 17 / 13 / 12 / 13 / 13 | 10 / 11 / 12 / 10 / 10 / 9 |
| blocks: largest country with its vassals, share of GDP | 24.6% / 24.4% / 23.4% / 24.2% / 24.6% / 27.3% | 22.5% / 27.6% / 25.5% / 22.6% / 25.5% / 22.9% | 26.4% / 22.2% / 23.5% / 22.3% / 23.3% / 21.3% |
| blocks: years of small countries with a protector | 11.9% / 24.2% / 15.2% / 16.9% / 16.1% / 16.0% | 78.7% / 80.7% / 80.1% / 81.7% / 81.3% / 79.5% | 76.9% / 81.1% / 75.4% / 80.5% / 76.6% / 75.6% |
| blocks: attacks in 100 years, small, with a protector | 1.6 / 3.3 / 2.0 / 1.3 / 0.7 / 3.0 | 2.0 / 2.3 / 1.6 / 1.8 / 2.3 / 2.1 | 1.6 / 1.5 / 1.5 / 1.8 / 2.2 / 2.1 |
| blocks: small and protected: conquered | 60.0% / 4.8% / 57.1% / 16.7% / 33.3% / 23.1% | 13.0% / 12.2% / 18.8% / 15.3% / 16.9% / 17.5% | 26.2% / 13.1% / 26.4% / 13.9% / 21.0% / 16.9% |
| blocks: conquered in 100 years, small, with a protector | 0.96 / 0.15 / 1.14 / 0.22 / 0.22 / 0.69 | 0.25 / 0.29 / 0.30 / 0.27 / 0.38 / 0.36 | 0.42 / 0.19 / 0.37 / 0.24 / 0.46 / 0.35 |
| blocks: attacks of a protector with a vassal | 3 / 4 / 1 / 0 / 1 / 1 | 30 / 29 / 20 / 29 / 27 / 29 | 3 / 6 / 2 / 7 / 6 / 10 |
| blocks: fees, billion | 2689.3 / 3822.5 / 2783.7 / 3435.0 / 3450.7 / 2807.2 | 19018.8 / 18103.9 / 16972.7 / 16686.5 / 15888.2 / 14982.1 | 17729.5 / 16639.3 / 15211.6 / 14027.1 / 12592.8 / 12219.0 |
| blocks: fees, share of the national income of the vassals | 24.8% / 24.6% / 24.7% / 24.8% / 24.6% / 24.7% | 24.8% / 24.7% / 24.8% / 24.8% / 24.8% / 24.8% | 24.8% / 24.8% / 24.8% / 24.8% / 24.7% / 24.8% |
| blocks: surplus bought by protectors, at the world price, billion | 1080.8 / 1302.1 / 1587.6 / 1678.6 / 1534.4 / 1608.1 | 1848.1 / 2220.2 / 2183.2 / 2297.0 / 2154.7 / 2448.2 | 1851.6 / 2549.8 / 2646.9 / 2820.5 / 1897.8 / 1923.5 |
| blocks: half price: cost of the vassals, share of their national income | 5.0% / 4.2% / 7.0% / 6.1% / 5.5% / 7.1% | 1.2% / 1.5% / 1.6% / 1.7% / 1.7% / 2.0% | 1.3% / 1.9% / 2.2% / 2.5% / 1.9% / 2.0% |
| blocks: the same, share of the national income of the protectors | 0.6% / 0.5% / 0.7% / 0.8% / 0.7% / 0.8% | 0.7% / 0.7% / 0.7% / 0.8% / 0.8% / 0.9% | 0.6% / 0.8% / 0.8% / 0.9% / 0.7% / 0.8% |
| blocks: half price for food: share of the GDP of the vassals | 3.9% / 1.5% / 3.5% / 2.5% / 1.5% / 2.2% | 0.8% / 0.7% / 0.6% / 0.8% / 0.8% / 0.8% | 0.9% / 1.1% / 1.2% / 1.2% / 0.9% / 1.2% |
| blocks: questions to an ally answered | 59 / 79 / 103 / 66 / 64 / 67 | 44 / 53 / 27 / 60 / 65 / 47 | 151 / 174 / 177 / 172 / 204 / 189 |
| blocks: of them with no | 15 / 25 / 37 / 23 / 11 / 13 | 0 / 4 / 0 / 0 / 0 / 0 | 28 / 73 / 101 / 74 / 31 / 60 |
| blocks: attacks of two allies | 31 / 31 / 37 / 24 / 32 / 28 | 40 / 39 / 21 / 52 / 60 / 43 | 94 / 71 / 58 / 75 / 130 / 97 |
| blocks: of them conquered the country | 10 / 5 / 10 / 9 / 5 / 6 | 4 / 4 / 5 / 4 / 10 / 8 | 19 / 17 / 19 / 22 / 30 / 27 |
| blocks: attacks of two allies on a small country | 18 / 15 / 15 / 13 / 9 / 17 | 23 / 26 / 13 / 25 / 28 / 24 | 56 / 55 / 45 / 56 / 82 / 76 |
| blocks: of them conquered it | 7 / 2 / 5 / 5 / 1 / 4 | 1 / 3 / 2 / 1 / 6 / 4 | 12 / 12 / 11 / 12 / 17 / 19 |
| blocks: small countries left at half | 26 / 24 / 23 / 30 / 31 / 30 | 50 / 57 / 56 / 54 / 52 / 54 | 50 / 53 / 52 / 56 / 51 / 57 |
| blocks: small countries left (of 70) | 19 / 23 / 15 / 16 / 29 / 18 | 47 / 55 / 52 / 55 / 48 / 45 | 50 / 55 / 50 / 50 / 49 / 52 |
| blocks: years of a war, average | 1.9 / 2.0 / 2.0 / 2.0 / 2.0 / 2.0 | 2.5 / 2.2 / 2.4 / 2.5 / 2.3 / 2.4 | 2.6 / 3.0 / 2.9 / 2.6 / 2.6 / 2.7 |
| blocks: longest war | 6 / 9 / 8 / 8 / 7 / 8 | 10 / 9 / 8 / 7 / 7 / 9 | 10 / 8 / 9 / 6 / 6 / 8 |
| blocks: countries at war, average | 28.6% / 26.5% / 27.3% / 27.8% / 27.4% / 27.3% | 12.9% / 12.7% / 11.2% / 11.9% / 12.1% / 13.4% | 12.6% / 11.0% / 11.2% / 10.7% / 14.5% / 14.0% |
| blocks: most countries in connected wars | 6 / 5 / 6 / 5 / 4 / 8 | 7 / 9 / 9 / 9 / 9 / 8 | 8 / 7 / 15 / 7 / 10 / 9 |
| blocks: most wars of one country | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 |
| blocks: largest country with its ally, share of GDP | 24.4% / 22.5% / 21.4% / 22.2% / 22.5% / 25.5% | 17.6% / 21.3% / 18.9% / 19.3% / 19.8% / 17.3% | 22.8% / 34.6% / 34.2% / 34.4% / 20.9% / 34.5% |
| blocks: wars declared | 840 / 745 / 709 / 845 / 769 / 766 | 292 / 334 / 287 / 273 / 287 / 315 | 234 / 176 / 191 / 199 / 248 / 273 |
| blocks: conquered | 170 / 157 / 152 / 161 / 152 / 149 | 58 / 63 / 62 / 61 / 67 / 69 | 54 / 42 / 50 / 54 / 60 / 51 |
| blocks: peace with tribute | 371 / 337 / 311 / 371 / 332 / 344 | 172 / 189 / 148 / 152 / 163 / 187 | 130 / 104 / 100 / 111 / 149 / 166 |
| blocks: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: absorbed | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: debts taken over, billion | 59.8 / 99.9 / 38.8 / 59.8 / 50.0 / 36.1 | 11.6 / 22.2 / 12.7 / 16.2 / 23.5 / 44.3 | 9.8 / 8.6 / 6.3 / 40.8 / 29.1 / 32.1 |
| blocks: countries left after a quarter | 99 / 96 / 92 / 102 / 100 / 97 | 127 / 127 / 126 / 123 / 127 / 126 | 128 / 131 / 128 / 127 / 127 / 129 |
| blocks: after half | 75 / 73 / 74 / 85 / 82 / 85 | 116 / 125 / 120 / 120 / 118 / 121 | 117 / 119 / 120 / 120 / 117 / 121 |
| blocks: after three quarters | 76 / 79 / 62 / 77 / 68 / 73 | 112 / 120 / 117 / 120 / 114 / 117 | 117 / 120 / 117 / 124 / 113 / 121 |
| blocks: at the end | 59 / 65 / 56 / 59 / 72 / 60 | 111 / 114 / 115 / 114 / 107 / 108 | 112 / 120 / 115 / 114 / 110 / 114 |
| blocks: largest country, share of GDP | 24.4% / 22.5% / 21.4% / 22.2% / 22.5% / 25.5% | 16.6% / 19.0% / 18.9% / 18.6% / 19.8% / 16.9% | 19.6% / 18.5% / 18.1% / 17.5% / 19.9% / 17.5% |
| blocks: largest country, share of people | 26.5% / 23.9% / 24.3% / 22.5% / 21.9% / 25.8% | 18.1% / 19.3% / 19.5% / 19.2% / 20.3% / 18.9% | 21.6% / 19.0% / 19.1% / 19.0% / 19.0% / 19.0% |
| blocks: most regions of one country | 9 / 8 / 16 / 10 / 8 / 10 | 4 / 5 / 9 / 4 / 5 / 4 | 4 / 3 / 6 / 4 / 6 / 3 |
| blocks: conquerors at the end | 20 / 23 / 19 / 28 / 22 / 25 | 17 / 17 / 11 / 13 / 17 / 16 | 14 / 12 / 12 / 17 / 18 / 17 |
| blocks: happiness of conquerors at the end | -11.7 / -4.2 / -6.9 / -6.4 / -3.5 / -1.5 | 3.9 / 2.3 / 3.5 / 2.7 / 2.2 / 3.0 | 2.2 / 7.2 / 6.5 / 2.7 / 2.8 / 4.9 |
| blocks: revolts | 101 / 106 / 98 / 102 / 90 / 96 | 35 / 27 / 20 / 20 / 24 / 29 | 22 / 19 / 13 / 39 / 43 / 23 |
| blocks: revolts of conquerors | 69 / 73 / 73 / 72 / 54 / 61 | 17 / 12 / 10 / 12 / 11 / 16 | 11 / 6 / 9 / 13 / 20 / 11 |
| blocks: empty years | 4.2% / 5.0% / 5.4% / 4.6% / 4.8% / 4.7% | 4.5% / 4.4% / 5.1% / 4.7% / 4.6% / 5.0% | 4.0% / 6.4% / 6.8% / 6.8% / 4.2% / 5.9% |
| blocks: lead changes | 75 / 13 / 28 / 9 / 30 / 14 | 56 / 11 / 8 / 20 / 28 / 14 | 73 / 16 / 16 / 15 / 46 / 21 |
| blocks: different leaders | 27 / 10 / 9 / 7 / 9 / 9 | 19 / 7 / 6 / 8 / 12 / 9 | 24 / 7 / 4 / 4 / 17 / 5 |
| blocks: small countries in the top 10 | 6 / 7 / 6 / 3 / 4 / 8 | 5 / 6 / 3 / 6 / 5 / 4 | 2 / 6 / 4 / 5 / 1 / 6 |
| blocks: link population and place | -0.10 / -0.13 / -0.19 / -0.04 / -0.20 / -0.02 | -0.04 / -0.11 / -0.14 / -0.09 / 0.07 / -0.07 | 0.05 / -0.09 / -0.11 / -0.05 / 0.20 / -0.14 |
| blocks: world GDP, billion | 12563 / 14494 / 14439 / 14434 / 14382 / 14640 | 15645 / 15429 / 15763 / 15220 / 15034 / 14409 | 14055 / 15631 / 15834 / 14725 / 15104 / 14730 |
| blocks: population, million | 10004 / 11115 / 11123 / 11060 / 11094 / 10852 | 11467 / 11723 / 11723 / 11649 / 11568 / 11541 | 11056 / 11847 / 12075 / 11968 / 11390 / 11810 |
| blocks: lost by the attacker | 437 / 414 / 381 / 440 / 424 / 424 | 211 / 256 / 187 / 219 / 231 / 230 | 213 / 162 / 144 / 179 / 246 / 243 |
| blocks: attacked countries that learned | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: armies that gave up | 371 / 352 / 323 / 380 / 356 / 358 | 186 / 228 / 168 / 182 / 187 / 211 | 142 / 115 / 118 / 135 / 169 / 187 |
| blocks: ended after more than 5 years | 40 / 52 / 41 / 48 / 48 / 51 | 32 / 29 / 30 / 33 / 30 / 32 | 29 / 30 / 33 / 27 / 32 / 31 |
| blocks: uprisings | 454 / 457 / 498 / 400 / 413 / 409 | 124 / 129 / 142 / 124 / 143 / 115 | 107 / 66 / 65 / 81 / 117 / 84 |
| blocks: of them won (a free country again) | 89 / 82 / 68 / 80 / 84 / 69 | 29 / 37 / 37 / 35 / 34 / 37 | 26 / 22 / 25 / 28 / 30 / 25 |
| blocks: of them lost | 347 / 360 / 415 / 305 / 314 / 326 | 93 / 92 / 102 / 83 / 103 / 78 | 78 / 44 / 40 / 50 / 83 / 54 |
| blocks: years of all uprisings | 550 / 610 / 632 / 500 / 568 / 548 | 139 / 155 / 169 / 135 / 159 / 145 | 119 / 80 / 81 / 94 / 152 / 107 |
| blocks: share of the regions that fight, average | 9.7% / 11.1% / 10.3% / 9.6% / 10.5% / 10.3% | 7.1% / 9.2% / 8.9% / 7.6% / 8.1% / 7.7% | 7.0% / 6.1% / 5.9% / 6.5% / 7.9% / 6.8% |
| blocks: most uprisings in one country at once | 6 / 7 / 10 / 7 / 7 / 4 | 4 / 5 / 3 / 3 / 3 / 4 | 4 / 2 / 3 / 5 / 5 / 6 |
| blocks: killed in uprisings, million | 315.2 / 271.8 / 306.2 / 261.5 / 263.5 / 303.7 | 72.8 / 69.6 / 101.4 / 66.2 / 104.1 / 60.9 | 31.1 / 21.5 / 17.7 / 21.6 / 99.3 / 21.7 |
