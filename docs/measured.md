# Measured numbers of the current rules

The "before" numbers for the next rule change (section 4b of `CLAUDE.md`). Replace them after every change of a game rule.
The first lines of `scripts/measure.ts` explain every number.

State: after Phase 12 step 12 (31 December 2026): uprisings. The usual games without wars are the same as before; all tables are with the values the owner chose (start below −40, 20 fighters a unit).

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
| wars: slowest turn, ms | 2385 / 2287 |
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
| wars: uprisings | 0 / 0 |
| wars: of them won (a free country again) | 0 / 0 |
| wars: of them lost | 0 / 0 |
| wars: years of all uprisings | 0 / 0 |
| wars: share of the regions that fight, average | 0.0% / 0.0% |
| wars: most uprisings in one country at once | 0 / 0 |
| wars: killed in uprisings, million | 0.0 / 0.0 |

## Constant wars: `node scripts/measure.ts now --only=rounds --turns=100 --runs=6`

| 100 turns, every run | now |
|---|---|
| rounds: wars declared | 760 / 787 / 802 / 811 / 784 / 821 |
| rounds: conquered | 213 / 199 / 210 / 233 / 203 / 191 |
| rounds: peace with tribute | 432 / 476 / 482 / 487 / 482 / 517 |
| rounds: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: absorbed | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: debts taken over, billion | 90.9 / 52.5 / 77.4 / 90.2 / 65.4 / 42.7 |
| rounds: countries left after a quarter | 96 / 102 / 104 / 106 / 105 / 102 |
| rounds: after half | 78 / 89 / 89 / 87 / 82 / 91 |
| rounds: after three quarters | 77 / 75 / 74 / 80 / 81 / 76 |
| rounds: at the end | 66 / 69 / 74 / 64 / 64 / 78 |
| rounds: largest country, share of GDP | 19.9% / 20.5% / 21.9% / 25.3% / 23.5% / 17.7% |
| rounds: largest country, share of people | 21.0% / 23.3% / 21.5% / 23.6% / 22.3% / 18.7% |
| rounds: most regions of one country | 11 / 8 / 10 / 10 / 12 / 6 |
| rounds: conquerors at the end | 22 / 28 / 26 / 28 / 27 / 27 |
| rounds: happiness of conquerors at the end | -5.9 / -3.8 / -6.1 / -4.9 / -0.4 / -1.9 |
| rounds: revolts | 120 / 121 / 115 / 117 / 96 / 105 |
| rounds: revolts of conquerors | 79 / 83 / 73 / 82 / 62 / 59 |
| rounds: empty years | 4.1% / 4.0% / 3.6% / 3.7% / 3.7% / 3.6% |
| rounds: lead changes | 62 / 38 / 69 / 39 / 55 / 46 |
| rounds: different leaders | 32 / 20 / 27 / 16 / 19 / 17 |
| rounds: small countries in the top 10 | 4 / 7 / 6 / 2 / 4 / 8 |
| rounds: link population and place | -0.05 / -0.27 / -0.30 / -0.13 / -0.10 / -0.44 |
| rounds: world GDP, billion | 13556 / 14615 / 14713 / 15270 / 15368 / 14851 |
| rounds: population, million | 10458 / 11283 / 11295 / 11416 / 11487 / 11335 |
| rounds: lost by the attacker | 499 / 531 / 542 / 521 / 536 / 570 |
| rounds: attacked countries that learned | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: armies that gave up | 450 / 489 / 499 / 497 / 507 / 540 |
| rounds: ended after more than 5 years | 75 / 74 / 81 / 76 / 74 / 84 |
| rounds: uprisings | 244 / 209 / 237 / 230 / 200 / 203 |
| rounds: of them won (a free country again) | 139 / 128 / 144 / 157 / 127 / 129 |
| rounds: of them lost | 94 / 73 / 90 / 54 / 64 / 65 |
| rounds: years of all uprisings | 322 / 292 / 325 / 294 / 239 / 245 |
| rounds: share of the regions that fight, average | 5.4% / 5.2% / 6.3% / 6.0% / 4.7% / 5.1% |
| rounds: most uprisings in one country at once | 7 / 7 / 7 / 10 / 9 / 7 |
| rounds: killed in uprisings, million | 285.3 / 279.0 / 315.6 / 167.5 / 155.0 / 136.9 |

## Constant wars with Military alliances and vassals: `node scripts/measure.ts now easy:vassals.startRelation=20,vassals.lowestRelation=20 both:vassals.startRelation=20,vassals.lowestRelation=20,alliances.startRelation=20,alliances.endRelation=10 --only=blocks --turns=100 --runs=6`

easy = vassals from a relation of 20 on; both = Military alliances from 20 on too, ended below 10. Without vassals (`none:vassals.startRelation=100`) the games are those of step 9c;
the averages before step 10 are in `CLAUDE.md`, section 6l.

| 100 turns, every run | now | easy | both |
|---|---|---|---|
| blocks: attacks on a country that another one attacks | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: conquered by one that holds no land | 6 / 3 / 2 / 1 / 8 / 4 | 1 / 0 / 1 / 1 / 1 / 5 | 0 / 0 / 1 / 0 / 0 / 0 |
| blocks: countries with a Military alliance at half | 7.2% / 4.6% / 4.9% / 2.0% / 4.4% / 4.7% | 1.8% / 3.3% / 0.0% / 1.8% / 6.6% / 0.0% | 21.7% / 19.3% / 17.9% / 17.1% / 21.4% / 23.3% |
| blocks: at the end | 0.0% / 0.0% / 2.7% / 0.0% / 5.5% / 2.6% | 0.0% / 5.4% / 5.1% / 0.0% / 5.3% / 0.0% | 22.6% / 19.3% / 19.3% / 21.4% / 19.2% / 25.7% |
| blocks: wars that a helper joined | 17 / 27 / 20 / 17 / 19 / 15 | 119 / 140 / 115 / 120 / 136 / 124 | 103 / 105 / 82 / 97 / 127 / 142 |
| blocks: years of small countries with an ally | 3.3% / 4.6% / 2.4% / 3.2% / 2.3% / 1.7% | 1.1% / 1.7% / 1.0% / 0.3% / 1.3% / 0.2% | 9.7% / 8.8% / 7.6% / 8.9% / 7.5% / 11.4% |
| blocks: attacks in 100 years, small, no ally | 17.3 / 17.4 / 17.3 / 17.0 / 17.0 / 16.8 | 11.5 / 11.2 / 8.9 / 9.7 / 6.9 / 9.4 | 10.9 / 11.5 / 8.5 / 8.6 / 9.3 / 10.5 |
| blocks: the same, with an ally | 7.0 / 5.8 / 3.0 / 0.0 / 1.4 / 3.7 | 0.0 / 4.8 / 0.0 / 6.3 / 13.2 / 10.0 | 1.1 / 4.8 / 2.9 / 1.5 / 2.0 / 3.2 |
| blocks: small and attacked alone: conquered | 24.1% / 28.4% / 30.9% / 27.8% / 28.3% / 23.8% | 30.7% / 37.3% / 32.5% / 29.6% / 41.9% / 39.3% | 34.8% / 33.3% / 39.0% / 37.3% / 53.5% / 27.0% |
| blocks: small and helped: conquered | 14.3% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 0.0% / 26.3% / 9.1% / 16.7% / 14.3% / 0.0% |
| blocks: conquered in 100 years, small, no ally | 4.09 / 4.93 / 5.25 / 4.65 / 4.76 / 3.93 | 3.44 / 4.07 / 2.75 / 2.83 / 2.84 / 3.71 | 3.53 / 3.82 / 3.27 / 3.20 / 4.56 / 2.84 |
| blocks: the same, with an ally | 1.00 / 0.00 / 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 1.15 / 0.26 / 0.25 / 0.29 / 0.00 |
| blocks: countries with a protector at half | 15.7% / 16.1% / 18.3% / 15.0% / 16.7% / 16.3% | 71.4% / 70.8% / 75.0% / 73.4% / 72.7% / 66.1% | 68.3% / 68.4% / 67.5% / 70.9% / 70.5% / 65.8% |
| blocks: countries with a protector at the end | 15.8% / 18.2% / 17.8% / 23.4% / 20.5% / 20.8% | 72.4% / 71.2% / 68.4% / 76.4% / 70.8% / 77.2% | 62.6% / 71.1% / 68.4% / 68.9% / 62.5% / 62.4% |
| blocks: vassalages begun | 21 / 19 / 21 / 22 / 21 / 24 | 127 / 133 / 134 / 128 / 124 / 123 | 119 / 124 / 121 / 123 / 123 / 127 |
| blocks: years of all vassalages | 1258 / 1242 / 1282 / 1305 / 1355 / 1304 | 7446 / 7822 / 7899 / 7768 / 7885 / 7394 | 7531 / 7574 / 7727 / 7504 / 7365 / 7291 |
| blocks: ended because of the fee | 3 / 3 / 2 / 4 / 4 / 4 | 23 / 27 / 27 / 16 / 19 / 20 | 16 / 24 / 25 / 25 / 22 / 31 |
| blocks: most vassals of one country | 4 / 4 / 4 / 4 / 4 / 4 | 11 / 13 / 13 / 17 / 15 / 11 | 11 / 11 / 10 / 9 / 9 / 11 |
| blocks: largest country with its vassals, share of GDP | 22.0% / 21.2% / 24.4% / 23.1% / 23.5% / 22.5% | 24.7% / 24.2% / 23.2% / 27.9% / 29.2% / 26.3% | 25.9% / 23.3% / 22.0% / 21.6% / 28.1% / 24.2% |
| blocks: years of small countries with a protector | 13.1% / 19.1% / 15.5% / 15.1% / 16.5% / 16.7% | 81.6% / 84.2% / 79.1% / 83.9% / 80.6% / 80.5% | 75.6% / 78.9% / 78.5% / 78.0% / 81.7% / 76.7% |
| blocks: attacks in 100 years, small, with a protector | 0.8 / 2.3 / 2.1 / 1.8 / 2.5 / 2.3 | 2.3 / 2.2 / 2.1 / 2.3 / 2.3 / 2.6 | 1.9 / 1.5 / 1.0 / 1.9 / 2.1 / 2.3 |
| blocks: small and protected: conquered | 100.0% / 15.4% / 44.4% / 12.5% / 7.7% / 25.0% | 13.4% / 13.8% / 12.3% / 11.0% / 12.0% / 11.5% | 21.9% / 17.9% / 24.3% / 21.5% / 19.2% / 14.0% |
| blocks: conquered in 100 years, small, with a protector | 0.77 / 0.35 / 0.93 / 0.23 / 0.19 / 0.57 | 0.30 / 0.29 / 0.26 / 0.25 / 0.27 / 0.30 | 0.40 / 0.26 / 0.23 / 0.40 / 0.40 / 0.31 |
| blocks: attacks of a protector with a vassal | 1 / 4 / 1 / 2 / 4 / 1 | 35 / 22 / 26 / 36 / 28 / 25 | 7 / 12 / 7 / 4 / 7 / 6 |
| blocks: fees, billion | 3388.4 / 3619.8 / 4844.6 / 4550.3 / 4158.5 / 2572.9 | 19415.3 / 17928.2 / 18260.4 / 16798.8 / 15826.7 / 13518.9 | 18939.4 / 16246.7 / 14699.2 / 14557.2 / 14321.3 / 11807.2 |
| blocks: fees, share of the national income of the vassals | 24.8% / 24.7% / 24.8% / 24.7% / 24.7% / 24.7% | 24.8% / 24.8% / 24.8% / 24.8% / 24.7% / 24.8% | 24.8% / 24.8% / 24.8% / 24.8% / 24.8% / 24.8% |
| blocks: surplus bought by protectors, at the world price, billion | 1170.0 / 1408.5 / 1535.8 / 1539.9 / 1656.8 / 1848.1 | 1729.3 / 2618.8 / 2707.6 / 2872.4 / 2824.7 / 2122.3 | 2022.7 / 2304.3 / 2878.5 / 2389.1 / 2648.3 / 2044.8 |
| blocks: half price: cost of the vassals, share of their national income | 4.3% / 4.8% / 3.9% / 4.2% / 4.9% / 8.9% | 1.1% / 1.8% / 1.8% / 2.1% / 2.2% / 1.9% | 1.3% / 1.8% / 2.4% / 2.0% / 2.3% / 2.1% |
| blocks: the same, share of the national income of the protectors | 0.6% / 0.7% / 0.7% / 0.8% / 0.8% / 1.0% | 0.5% / 0.8% / 0.9% / 1.0% / 1.0% / 0.8% | 0.7% / 0.7% / 0.9% / 0.8% / 1.0% / 0.8% |
| blocks: half price for food: share of the GDP of the vassals | 3.9% / 3.1% / 2.0% / 2.4% / 1.6% / 2.7% | 0.9% / 0.7% / 0.9% / 0.7% / 0.8% / 0.8% | 0.9% / 1.1% / 1.2% / 1.1% / 0.9% / 1.0% |
| blocks: questions to an ally answered | 66 / 63 / 68 / 82 / 65 / 81 | 45 / 48 / 50 / 44 / 56 / 27 | 146 / 171 / 196 / 181 / 141 / 206 |
| blocks: of them with no | 26 / 21 / 14 / 32 / 30 / 23 | 0 / 1 / 6 / 0 / 0 / 1 | 44 / 62 / 130 / 84 / 19 / 54 |
| blocks: attacks of two allies | 20 / 23 / 29 / 30 / 23 / 29 | 41 / 40 / 39 / 39 / 53 / 26 | 79 / 80 / 51 / 77 / 95 / 111 |
| blocks: of them conquered the country | 5 / 3 / 7 / 5 / 3 / 8 | 5 / 5 / 4 / 4 / 9 / 4 | 18 / 23 / 13 / 20 / 25 / 26 |
| blocks: attacks of two allies on a small country | 8 / 7 / 10 / 7 / 11 / 12 | 22 / 26 / 20 / 29 / 28 / 19 | 42 / 65 / 29 / 56 / 58 / 76 |
| blocks: of them conquered it | 2 / 0 / 4 / 1 / 2 / 3 | 1 / 1 / 1 / 1 / 5 / 2 | 11 / 15 / 6 / 11 / 13 / 14 |
| blocks: small countries left at half | 30 / 35 / 26 / 44 / 36 / 33 | 49 / 55 / 55 / 49 / 56 / 54 | 51 / 51 / 56 / 50 / 51 / 56 |
| blocks: small countries left (of 70) | 30 / 21 / 24 / 19 / 24 / 28 | 41 / 52 / 52 / 49 / 52 / 41 | 49 / 52 / 53 / 41 / 46 / 53 |
| blocks: years of a war, average | 2.0 / 2.0 / 2.1 / 2.0 / 2.2 / 2.1 | 2.3 / 2.2 / 2.6 / 2.4 / 2.4 / 2.4 | 2.6 / 2.6 / 2.9 / 2.6 / 2.5 / 2.7 |
| blocks: longest war | 7 / 6 / 7 / 7 / 7 / 6 | 10 / 8 / 9 / 7 / 7 / 9 | 10 / 8 / 9 / 9 / 6 / 8 |
| blocks: countries at war, average | 29.6% / 30.2% / 29.7% / 27.5% / 29.1% / 29.4% | 13.0% / 12.3% / 12.7% / 12.1% / 12.3% / 12.8% | 11.7% / 10.7% / 9.4% / 10.1% / 12.0% / 14.0% |
| blocks: most countries in connected wars | 6 / 5 / 6 / 5 / 5 / 8 | 7 / 9 / 9 / 9 / 9 / 8 | 9 / 9 / 15 / 8 / 10 / 11 |
| blocks: most wars of one country | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 |
| blocks: largest country with its ally, share of GDP | 21.8% / 18.8% / 20.7% / 20.2% / 21.0% / 20.3% | 17.4% / 20.7% / 20.2% / 19.3% / 18.4% / 20.4% | 21.0% / 34.5% / 33.1% / 31.5% / 23.1% / 21.6% |
| blocks: wars declared | 863 / 891 / 843 / 826 / 837 / 855 | 297 / 322 / 283 / 274 / 270 / 296 | 222 / 193 / 166 / 170 / 207 / 243 |
| blocks: conquered | 175 / 173 / 186 / 177 / 192 / 169 | 58 / 66 / 60 / 55 / 56 / 74 | 50 / 49 / 44 / 46 / 59 / 48 |
| blocks: peace with tribute | 375 / 409 / 338 / 350 / 348 / 377 | 171 / 158 / 155 / 162 / 151 / 157 | 117 / 116 / 92 / 100 / 105 / 150 |
| blocks: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: absorbed | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: debts taken over, billion | 68.9 / 90.3 / 103.1 / 184.2 / 58.2 / 52.2 | 10.3 / 32.3 / 8.9 / 29.2 / 11.6 / 37.3 | 3.3 / 11.7 / 9.5 / 12.3 / 35.3 / 14.9 |
| blocks: countries left after a quarter | 94 / 91 / 87 / 89 / 94 / 84 | 123 / 124 / 127 / 124 / 124 / 123 | 127 / 131 / 130 / 124 / 129 / 129 |
| blocks: after half | 83 / 87 / 82 / 100 / 90 / 86 | 112 / 120 / 116 / 109 / 121 / 115 | 120 / 114 / 123 / 117 / 112 / 120 |
| blocks: after three quarters | 77 / 78 / 77 / 70 / 77 / 93 | 110 / 111 / 112 / 111 / 118 / 102 | 112 / 116 / 116 / 110 / 101 / 110 |
| blocks: at the end | 76 / 66 / 73 / 64 / 73 / 77 | 98 / 111 / 117 / 110 / 113 / 92 | 115 / 114 / 114 / 103 / 104 / 109 |
| blocks: largest country, share of GDP | 21.8% / 18.8% / 20.7% / 20.2% / 21.0% / 20.3% | 17.4% / 17.9% / 17.0% / 19.3% / 16.3% / 20.4% | 18.4% / 17.6% / 17.0% / 17.2% / 22.0% / 19.8% |
| blocks: largest country, share of people | 24.1% / 21.2% / 21.4% / 21.8% / 21.9% / 22.5% | 18.8% / 18.0% / 18.8% / 18.9% / 16.7% / 19.5% | 18.7% / 19.2% / 19.2% / 18.9% / 21.0% / 21.4% |
| blocks: most regions of one country | 7 / 8 / 11 / 15 / 8 / 10 | 8 / 6 / 4 / 6 / 5 / 12 | 5 / 4 / 9 / 7 / 10 / 5 |
| blocks: conquerors at the end | 25 / 28 / 21 / 18 / 26 / 20 | 20 / 13 / 13 / 16 / 19 / 16 | 15 / 16 / 12 / 16 / 14 / 20 |
| blocks: happiness of conquerors at the end | -4.4 / -5.6 / -3.2 / -4.8 / -2.9 / -7.6 | 3.7 / -0.6 / 2.5 / 5.2 / 2.2 / -1.8 | 2.9 / 2.5 / 5.4 / 0.6 / -0.3 / 2.2 |
| blocks: revolts | 109 / 99 / 87 / 109 / 103 / 98 | 28 / 45 / 42 / 29 / 22 / 41 | 24 / 23 / 26 / 22 / 43 / 30 |
| blocks: revolts of conquerors | 69 / 56 / 57 / 70 / 70 / 65 | 20 / 27 / 27 / 15 / 14 / 28 | 13 / 16 / 14 / 14 / 21 / 12 |
| blocks: empty years | 4.0% / 4.6% / 4.6% / 4.3% / 4.2% / 4.4% | 4.1% / 4.7% / 5.5% / 4.8% / 4.2% / 5.2% | 5.8% / 7.1% / 7.2% / 7.0% / 4.8% / 5.6% |
| blocks: lead changes | 75 / 24 / 15 / 25 / 18 / 21 | 64 / 9 / 13 / 16 / 25 / 18 | 52 / 3 / 10 / 26 / 25 / 27 |
| blocks: different leaders | 29 / 10 / 6 / 10 / 8 / 10 | 25 / 7 / 6 / 7 / 10 / 9 | 18 / 3 / 4 / 4 / 8 / 6 |
| blocks: small countries in the top 10 | 9 / 6 / 6 / 5 / 6 / 6 | 4 / 5 / 4 / 7 / 3 / 3 | 6 / 7 / 4 / 5 / 5 / 6 |
| blocks: link population and place | -0.06 / 0.01 / -0.04 / 0.08 / -0.09 / -0.17 | -0.09 / 0.03 / 0.05 / -0.22 / -0.09 / -0.09 | -0.03 / -0.09 / -0.11 / -0.15 / 0.12 / 0.08 |
| blocks: world GDP, billion | 13229 / 14992 / 15970 / 15132 / 15013 / 15452 | 14396 / 14887 / 15390 / 15645 / 15827 / 14836 | 15286 / 15700 / 14956 / 14610 / 15181 / 14722 |
| blocks: population, million | 10425 / 11259 / 11479 / 11543 / 11513 / 11323 | 11007 / 11656 / 11668 / 11694 / 11588 / 11596 | 11301 / 12163 / 12129 / 12027 / 11600 / 11516 |
| blocks: lost by the attacker | 456 / 475 / 428 / 436 / 433 / 462 | 224 / 235 / 203 / 211 / 212 / 197 | 186 / 175 / 133 / 159 / 182 / 234 |
| blocks: attacked countries that learned | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: armies that gave up | 388 / 415 / 344 / 358 / 359 / 386 | 184 / 200 / 163 / 183 / 178 / 178 | 139 / 134 / 101 / 109 / 136 / 170 |
| blocks: ended after more than 5 years | 55 / 61 / 66 / 57 / 78 / 70 | 28 / 28 / 35 / 30 / 30 / 28 | 24 / 26 / 23 / 19 / 20 / 28 |
| blocks: uprisings | 172 / 168 / 163 / 150 / 183 / 157 | 42 / 50 / 41 / 32 / 37 / 45 | 31 / 26 / 18 / 11 / 31 / 21 |
| blocks: of them won (a free country again) | 111 / 99 / 119 / 101 / 125 / 106 | 16 / 37 / 37 / 25 / 29 / 26 | 25 / 23 / 18 / 9 / 23 / 17 |
| blocks: of them lost | 54 / 64 / 37 / 41 / 40 / 41 | 26 / 13 / 4 / 7 / 8 / 10 | 6 / 3 / 0 / 2 / 8 / 4 |
| blocks: years of all uprisings | 243 / 255 / 216 / 184 / 236 / 220 | 52 / 65 / 57 / 36 / 48 / 65 | 32 / 32 / 18 / 16 / 41 / 25 |
| blocks: share of the regions that fight, average | 4.4% / 4.9% / 4.0% / 3.7% / 4.8% / 4.3% | 2.1% / 3.1% / 2.7% / 1.4% / 2.4% / 2.8% | 1.5% / 1.6% / 1.2% / 0.7% / 1.6% / 1.0% |
| blocks: most uprisings in one country at once | 11 / 6 / 8 / 6 / 12 / 8 | 5 / 4 / 5 / 10 / 9 / 8 | 5 / 4 / 5 / 2 / 8 / 8 |
| blocks: killed in uprisings, million | 296.8 / 243.6 / 175.5 / 144.8 / 170.6 / 172.0 | 60.7 / 51.7 / 70.3 / 30.1 / 69.8 / 69.9 | 17.6 / 10.4 / 4.6 / 5.7 / 27.0 / 8.4 |
