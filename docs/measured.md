# Measured numbers of the current rules

The "before" numbers for the next rule change (section 4b of `CLAUDE.md`). Replace them after every change of a game rule.
The first lines of `scripts/measure.ts` explain every number.

Baseline after Phase 12 step 13, remeasured before Phase 12b step 2. The measurement code changed. The simulation rules did not. The previous tables are available in commit b9dd5cb.

- Wars declared counts accepted orders. Declaration orders include refusals. Rounded averages need not add up exactly. War lengths use elapsed turns, including the closing interval and simultaneous closures. Longest includes active wars.
- A distinct loss is the first end-of-turn conquest or absorption of a starting country. Liberation never erases it. Turn 49 measures losses before turn 50. Counts on turn 50 include that turn. Countries left measures current independence.
- Small means the 70 least populous starts. Protection exposure uses status before the turn, including the year of loss. Outcomes are grouped by protection when attacked, regardless of help actually sent. A zero rate with no exposure provides no evidence.
- Strong relations count from 50 in all trial rankings. Population correlation and government placement cover survivors. Relative place runs from 0% to 100%. A group with no survivor has no average rank. Empty years and lead changes are ranking indicators only.
- Runs share the engine seed. Tax and scenario choices vary. The aggressive scripts give a stress baseline for first losses, not a forecast of ordinary human play.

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
| wars: slowest turn, ms | 2309 / 2109 |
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
| wars: declaration orders | 25 / 25 |
| wars: declarations refused | 0 / 0 |
| wars: distinct countries ever conquered | 8 / 5 |
| wars: of them small | 3 / 3 |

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
| rounds: declaration orders | 760 / 787 / 802 / 811 / 784 / 821 |
| rounds: declarations refused | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: distinct countries ever conquered | 103 / 93 / 92 / 91 / 87 / 86 |
| rounds: of them small | 68 / 64 / 59 / 58 / 57 / 56 |
| rounds: distinct losses through turn 49 | 81 / 73 / 77 / 73 / 71 / 73 |
| rounds: small losses through turn 49 | 57 / 51 / 53 / 51 / 49 / 52 |
| rounds: distinct losses through turn 50 | 81 / 73 / 77 / 73 / 72 / 74 |
| rounds: small losses through turn 50 | 57 / 51 / 53 / 51 / 49 / 52 |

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
| blocks: years of small countries with an ally | 3.3% / 4.6% / 2.4% / 3.1% / 2.3% / 1.8% | 1.1% / 1.7% / 1.0% / 0.3% / 1.3% / 0.2% | 9.7% / 8.9% / 7.6% / 8.9% / 7.5% / 11.3% |
| blocks: attacks in 100 years, small, no ally | 17.0 / 17.1 / 17.0 / 16.6 / 16.7 / 16.5 | 10.2 / 10.5 / 8.6 / 8.6 / 6.7 / 8.5 | 9.9 / 11.1 / 8.2 / 7.8 / 8.0 / 9.5 |
| blocks: the same, with an ally | 6.9 / 5.8 / 3.0 / 0.0 / 1.4 / 3.6 | 0.0 / 4.8 / 0.0 / 6.3 / 13.2 / 10.0 | 1.1 / 4.8 / 2.9 / 1.5 / 2.0 / 3.2 |
| blocks: small with no protection at start: conquered | 24.1% / 28.4% / 30.9% / 27.9% / 28.3% / 23.6% | 32.5% / 39.4% / 33.3% / 29.7% / 42.6% / 40.3% | 31.7% / 32.8% / 36.8% / 34.0% / 54.1% / 29.8% |
| blocks: small with ally at start: conquered | 14.3% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 0.0% / 26.3% / 9.1% / 16.7% / 14.3% / 0.0% |
| blocks: conquered in 100 years, small, no ally | 4.03 / 4.83 / 5.16 / 4.55 / 4.67 / 3.83 | 3.24 / 4.03 / 2.72 / 2.52 / 2.82 / 3.41 | 2.92 / 3.63 / 2.96 / 2.64 / 3.91 / 2.82 |
| blocks: the same, with an ally | 0.99 / 0.00 / 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 1.14 / 0.26 / 0.25 / 0.29 / 0.00 |
| blocks: countries with a protector at half | 15.7% / 16.1% / 18.3% / 15.0% / 16.7% / 16.3% | 71.4% / 70.8% / 75.0% / 73.4% / 72.7% / 66.1% | 68.3% / 68.4% / 67.5% / 70.9% / 70.5% / 65.8% |
| blocks: countries with a protector at the end | 15.8% / 18.2% / 17.8% / 23.4% / 20.5% / 20.8% | 72.4% / 71.2% / 68.4% / 76.4% / 70.8% / 77.2% | 62.6% / 71.1% / 68.4% / 68.9% / 62.5% / 62.4% |
| blocks: vassalages begun | 21 / 19 / 21 / 22 / 21 / 24 | 127 / 133 / 134 / 128 / 124 / 123 | 119 / 124 / 121 / 123 / 123 / 127 |
| blocks: years of all vassalages | 1258 / 1242 / 1282 / 1305 / 1355 / 1304 | 7446 / 7822 / 7899 / 7768 / 7885 / 7394 | 7531 / 7574 / 7727 / 7504 / 7365 / 7291 |
| blocks: ended because of the fee | 3 / 3 / 2 / 4 / 4 / 4 | 23 / 27 / 27 / 16 / 19 / 20 | 16 / 24 / 25 / 25 / 22 / 31 |
| blocks: most vassals of one country | 4 / 4 / 4 / 4 / 4 / 4 | 11 / 13 / 13 / 17 / 15 / 11 | 11 / 11 / 10 / 9 / 9 / 11 |
| blocks: largest country with its vassals, share of GDP | 22.0% / 21.2% / 24.4% / 23.1% / 23.5% / 22.5% | 24.7% / 24.2% / 23.2% / 27.9% / 29.2% / 26.3% | 25.9% / 23.3% / 22.0% / 21.6% / 28.1% / 24.2% |
| blocks: years of small countries with a protector | 13.0% / 18.8% / 15.4% / 14.9% / 16.3% / 16.5% | 81.3% / 84.1% / 79.0% / 83.8% / 80.5% / 80.3% | 75.6% / 78.8% / 78.4% / 77.8% / 81.6% / 76.7% |
| blocks: attacks in 100 years, small, with a protector | 0.8 / 2.3 / 2.1 / 2.1 / 2.5 / 2.5 | 2.5 / 2.3 / 2.1 / 2.5 / 2.3 / 2.8 | 2.0 / 1.5 / 1.1 / 2.0 / 2.2 / 2.4 |
| blocks: small with protector at start: conquered | 100.0% / 15.4% / 44.4% / 11.1% / 7.7% / 30.8% | 13.3% / 13.2% / 12.0% / 12.2% / 11.8% / 12.6% | 25.7% / 19.0% / 28.2% / 24.6% / 21.4% / 13.0% |
| blocks: conquered in 100 years, small, with a protector | 0.76 / 0.35 / 0.92 / 0.23 / 0.19 / 0.76 | 0.32 / 0.29 / 0.25 / 0.30 / 0.27 / 0.35 | 0.51 / 0.28 / 0.28 / 0.48 / 0.47 / 0.31 |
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
| blocks: longest war | 8 / 7 / 8 / 8 / 8 / 7 | 11 / 9 / 10 / 8 / 8 / 10 | 11 / 9 / 10 / 10 / 7 / 9 |
| blocks: countries at war, average | 29.6% / 30.2% / 29.7% / 27.5% / 29.1% / 29.4% | 13.0% / 12.3% / 12.7% / 12.1% / 12.3% / 12.8% | 11.7% / 10.7% / 9.4% / 10.1% / 12.0% / 14.0% |
| blocks: most countries in connected wars | 6 / 5 / 6 / 5 / 5 / 8 | 7 / 9 / 9 / 9 / 9 / 8 | 9 / 9 / 15 / 8 / 10 / 11 |
| blocks: most wars of one country | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 / 2 / 2 |
| blocks: largest country with its ally, share of GDP | 21.8% / 18.8% / 20.7% / 20.2% / 21.0% / 20.3% | 17.4% / 20.7% / 20.2% / 19.3% / 18.4% / 20.4% | 21.0% / 34.5% / 33.1% / 31.5% / 23.1% / 21.6% |
| blocks: wars declared | 664 / 673 / 634 / 637 / 631 / 648 | 269 / 284 / 247 / 248 / 245 / 266 | 198 / 182 / 154 / 159 / 194 / 225 |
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
| blocks: empty years | 4.0% / 4.6% / 4.6% / 4.3% / 4.2% / 4.4% | 4.1% / 4.7% / 5.5% / 4.8% / 4.2% / 5.2% | 6.2% / 7.6% / 6.9% / 7.9% / 4.5% / 5.8% |
| blocks: lead changes | 75 / 24 / 15 / 25 / 18 / 21 | 64 / 9 / 13 / 16 / 25 / 18 | 40 / 4 / 16 / 22 / 24 / 19 |
| blocks: different leaders | 29 / 10 / 6 / 10 / 8 / 10 | 25 / 7 / 6 / 7 / 10 / 9 | 17 / 5 / 6 / 7 / 12 / 7 |
| blocks: small countries in the top 10 | 9 / 6 / 6 / 5 / 6 / 6 | 4 / 5 / 4 / 7 / 3 / 3 | 7 / 8 / 4 / 7 / 7 / 6 |
| blocks: link population and place | -0.06 / 0.01 / -0.04 / 0.08 / -0.09 / -0.17 | -0.09 / 0.03 / 0.05 / -0.22 / -0.09 / -0.09 | -0.18 / -0.20 / -0.15 / -0.24 / 0.06 / -0.04 |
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
| blocks: declaration orders | 863 / 891 / 843 / 826 / 837 / 855 | 297 / 322 / 283 / 274 / 270 / 296 | 222 / 193 / 166 / 170 / 207 / 243 |
| blocks: declarations refused | 199 / 218 / 209 / 189 / 206 / 207 | 28 / 38 / 36 / 26 / 25 / 30 | 24 / 11 / 12 / 11 / 13 / 18 |
| blocks: distinct countries ever conquered | 88 / 84 / 94 / 91 / 80 / 86 | 49 / 42 / 41 / 42 / 38 / 52 | 41 / 37 / 34 / 39 / 49 / 43 |
| blocks: of them small | 54 / 54 / 60 / 57 / 51 / 53 | 32 / 25 / 26 / 25 / 24 / 30 | 31 / 27 / 23 / 30 / 30 / 25 |
| blocks: distinct losses through turn 49 | 70 / 66 / 74 / 68 / 70 / 69 | 32 / 30 / 33 / 34 / 29 / 33 | 24 / 29 / 24 / 27 / 33 / 21 |
| blocks: small losses through turn 49 | 49 / 46 / 51 / 45 / 47 / 47 | 22 / 21 / 22 / 22 / 20 / 21 | 20 / 21 / 20 / 22 / 23 / 15 |
| blocks: distinct losses through turn 50 | 70 / 66 / 74 / 68 / 71 / 70 | 32 / 30 / 33 / 34 / 29 / 34 | 25 / 30 / 24 / 27 / 35 / 21 |
| blocks: small losses through turn 50 | 49 / 46 / 51 / 45 / 47 / 47 | 22 / 21 / 22 / 22 / 20 / 21 | 21 / 22 / 20 / 22 / 24 / 15 |

## Trial 4, everything together: `node scripts/measure.ts now peace:war.firstTurn=1000 bare:alliances.startRelation=100,vassals.startRelation=100,war.uprising.startBelow=-200 --only=all --runs=6 --mean`

Six systems, armies, military science, spies, satellites, loans, alliances, vassals, uprisings. "peace" = without war; "bare" = war without alliances, vassals and uprisings.
Nobody had an atomic bomb within 40 turns. The robots attack whenever they can, so this is close to the worst case. What it means: `docs/phase12-summary.md`.

| 40 turns, average of 6 runs (lowest to highest) | now | peace | bare |
|---|---|---|---|
| all: attacks on a country that another one attacks | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: conquered by one that holds no land | 1 (0 to 2) | 0 (0 to 0) | 1 (0 to 2) |
| all: countries with a Military alliance at half | 13.1% (10.3% to 16.7%) | 1.0% (0.0% to 1.4%) | 0.0% (0.0% to 0.0%) |
| all: at the end | 3.7% (2.4% to 5.1%) | 2.4% (0.0% to 4.3%) | 0.0% (0.0% to 0.0%) |
| all: wars that a helper joined | 8 (4 to 10) | 0 (0 to 0) | 0 (0 to 0) |
| all: years of small countries with an ally | 7.1% (4.5% to 9.0%) | 0.0% (0.0% to 0.0%) | 0.0% (0.0% to 0.0%) |
| all: attacks in 100 years, small, no ally | 16.4 (16.1 to 16.9) | 0.0 (0.0 to 0.0) | 17.9 (16.7 to 18.9) |
| all: the same, with an ally | 3.5 (1.7 to 6.0) | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) |
| all: small with no protection at start: conquered | 36.3% (34.4% to 38.0%) | 0.0% (0.0% to 0.0%) | 34.9% (33.1% to 38.5%) |
| all: small with ally at start: conquered | 9.7% (0.0% to 33.3%) | 0.0% (0.0% to 0.0%) | 0.0% (0.0% to 0.0%) |
| all: conquered in 100 years, small, no ally | 5.70 (5.37 to 6.00) | 0.00 (0.00 to 0.00) | 6.09 (5.69 to 6.71) |
| all: the same, with an ally | 0.43 (0.00 to 1.49) | 0.00 (0.00 to 0.00) | 0.00 (0.00 to 0.00) |
| all: countries with a protector at half | 5.9% (4.2% to 7.4%) | 13.1% (11.4% to 15.0%) | 0.0% (0.0% to 0.0%) |
| all: countries with a protector at the end | 8.3% (6.3% to 9.6%) | 16.0% (14.3% to 17.1%) | 0.0% (0.0% to 0.0%) |
| all: vassalages begun | 9 (7 to 10) | 25 (22 to 26) | 0 (0 to 0) |
| all: years of all vassalages | 194 (160 to 216) | 570 (515 to 614) | 0 (0 to 0) |
| all: ended because of the fee | 0 (0 to 0) | 2 (0 to 4) | 0 (0 to 0) |
| all: most vassals of one country | 2 (2 to 3) | 3 (3 to 4) | 0 (0 to 0) |
| all: largest country with its vassals, share of GDP | 19.6% (16.9% to 22.5%) | 18.8% (17.8% to 20.0%) | 20.3% (17.8% to 23.7%) |
| all: years of small countries with a protector | 0.6% (0.4% to 1.1%) | 0.0% (0.0% to 0.0%) | 0.0% (0.0% to 0.0%) |
| all: attacks in 100 years, small, with a protector | 18.1 (8.3 to 20.0) | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) |
| all: small with protector at start: conquered | 100.0% (100.0% to 100.0%) | 0.0% (0.0% to 0.0%) | 0.0% (0.0% to 0.0%) |
| all: conquered in 100 years, small, with a protector | 18.06 (8.33 to 20.00) | 0.00 (0.00 to 0.00) | 0.00 (0.00 to 0.00) |
| all: attacks of a protector with a vassal | 0 (0 to 1) | 0 (0 to 0) | 0 (0 to 0) |
| all: fees, billion | 527.8 (412.3 to 636.9) | 905.1 (782.6 to 984.5) | 0.0 (0.0 to 0.0) |
| all: fees, share of the national income of the vassals | 24.2% (23.9% to 24.3%) | 24.1% (24.1% to 24.2%) | 0.0% (0.0% to 0.0%) |
| all: surplus bought by protectors, at the world price, billion | 131.0 (75.6 to 164.2) | 167.3 (35.5 to 266.4) | 0.0 (0.0 to 0.0) |
| all: half price: cost of the vassals, share of their national income | 3.0% (1.8% to 4.1%) | 2.2% (0.5% to 3.5%) | 0.0% (0.0% to 0.0%) |
| all: the same, share of the national income of the protectors | 0.4% (0.2% to 0.5%) | 0.4% (0.1% to 0.6%) | 0.0% (0.0% to 0.0%) |
| all: half price for food: share of the GDP of the vassals | 8.5% (7.3% to 9.8%) | 7.2% (6.6% to 7.4%) | 0.0% (0.0% to 0.0%) |
| all: questions to an ally answered | 25 (20 to 33) | 0 (0 to 0) | 0 (0 to 0) |
| all: of them with no | 4 (1 to 8) | 0 (0 to 0) | 0 (0 to 0) |
| all: attacks of two allies | 12 (11 to 14) | 0 (0 to 0) | 0 (0 to 0) |
| all: of them conquered the country | 2 (1 to 5) | 0 (0 to 0) | 0 (0 to 0) |
| all: attacks of two allies on a small country | 7 (6 to 10) | 0 (0 to 0) | 0 (0 to 0) |
| all: of them conquered it | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) |
| all: small countries left at half | 35 (32 to 37) | 70 (70 to 70) | 31 (28 to 33) |
| all: small countries left (of 70) | 25 (21 to 28) | 70 (70 to 70) | 14 (13 to 17) |
| all: years of a war, average | 2.6 (2.5 to 2.7) | 0.0 (0.0 to 0.0) | 2.5 (2.5 to 2.6) |
| all: longest war | 11 (10 to 11) | 0 (0 to 0) | 11 (10 to 11) |
| all: countries at war, average | 32.1% (31.5% to 33.1%) | 0.0% (0.0% to 0.0%) | 33.3% (32.9% to 33.9%) |
| all: most countries in connected wars | 6 (4 to 7) | 0 (0 to 0) | 3 (3 to 4) |
| all: most wars of one country | 2 (2 to 2) | 0 (0 to 0) | 2 (2 to 2) |
| all: largest country with its ally, share of GDP | 18.7% (16.6% to 21.2%) | 19.1% (17.6% to 21.2%) | 20.3% (17.8% to 23.7%) |
| all: wars declared | 247 (237 to 255) | 0 (0 to 0) | 256 (247 to 272) |
| all: conquered | 81 (75 to 85) | 0 (0 to 0) | 80 (77 to 84) |
| all: peace with tribute | 123 (114 to 132) | 0 (0 to 0) | 120 (109 to 129) |
| all: missed instalments | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: absorbed | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: debts taken over, billion | 18.4 (11.7 to 32.4) | 0.0 (0.0 to 0.0) | 23.1 (15.0 to 33.8) |
| all: countries left after a quarter | 140 (140 to 140) | 140 (140 to 140) | 140 (140 to 140) |
| all: after half | 97 (94 to 99) | 140 (140 to 140) | 91 (86 to 96) |
| all: after three quarters | 89 (84 to 94) | 140 (140 to 140) | 72 (68 to 75) |
| all: at the end | 81 (77 to 83) | 140 (140 to 140) | 60 (56 to 63) |
| all: largest country, share of GDP | 18.7% (16.6% to 21.2%) | 18.6% (17.6% to 19.8%) | 20.3% (17.8% to 23.7%) |
| all: largest country, share of people | 19.2% (18.1% to 20.1%) | 17.9% (17.7% to 18.1%) | 20.4% (18.4% to 23.8%) |
| all: most regions of one country | 7 (5 to 9) | 0 (0 to 0) | 8 (7 to 11) |
| all: conquerors at the end | 29 (27 to 32) | 0 (0 to 0) | 29 (24 to 33) |
| all: happiness of conquerors at the end | -1.2 (-3.3 to 1.2) | 0.0 (0.0 to 0.0) | -6.3 (-7.7 to -4.0) |
| all: revolts | 35 (32 to 38) | 0 (0 to 1) | 33 (27 to 41) |
| all: revolts of conquerors | 25 (23 to 27) | 0 (0 to 0) | 27 (22 to 34) |
| all: empty years | 4.0% (3.8% to 4.7%) | 6.8% (6.3% to 7.3%) | 3.9% (3.7% to 4.2%) |
| all: lead changes | 12 (7 to 17) | 9 (7 to 15) | 22 (19 to 27) |
| all: different leaders | 8 (6 to 12) | 5 (3 to 7) | 13 (11 to 14) |
| all: small countries in the top 10 | 5 (4 to 6) | 5 (3 to 6) | 4 (3 to 5) |
| all: link population and place | -0.18 (-0.29 to -0.10) | -0.02 (-0.08 to 0.02) | -0.19 (-0.35 to 0.04) |
| all: world GDP, billion | 10341 (10193 to 10459) | 10555 (10319 to 10890) | 9901 (9771 to 10082) |
| all: population, million | 9362 (9273 to 9410) | 9522 (9463 to 9583) | 9325 (9251 to 9367) |
| all: lost by the attacker | 146 (141 to 153) | 0 (0 to 0) | 141 (125 to 151) |
| all: attacked countries that learned | 29 (22 to 37) | 0 (0 to 0) | 30 (22 to 41) |
| all: armies that gave up | 118 (109 to 128) | 0 (0 to 0) | 117 (112 to 127) |
| all: ended after more than 5 years | 38 (35 to 41) | 0 (0 to 0) | 34 (32 to 36) |
| all: uprisings | 41 (39 to 43) | 0 (0 to 0) | 0 (0 to 0) |
| all: of them won (a free country again) | 21 (17 to 28) | 0 (0 to 0) | 0 (0 to 0) |
| all: of them lost | 16 (13 to 21) | 0 (0 to 0) | 0 (0 to 0) |
| all: years of all uprisings | 56 (44 to 71) | 0 (0 to 0) | 0 (0 to 0) |
| all: share of the regions that fight, average | 3.0% (2.4% to 3.8%) | 0.0% (0.0% to 0.0%) | 0.0% (0.0% to 0.0%) |
| all: most uprisings in one country at once | 5 (3 to 6) | 0 (0 to 0) | 0 (0 to 0) |
| all: killed in uprisings, million | 22.2 (13.4 to 28.7) | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) |
| all: declaration orders | 350 (331 to 365) | 0 (0 to 0) | 373 (358 to 399) |
| all: declarations refused | 104 (90 to 123) | 0 (0 to 0) | 118 (110 to 127) |
| all: distinct countries ever conquered | 68 (66 to 71) | 0 (0 to 0) | 80 (77 to 84) |
| all: of them small | 51 (49 to 53) | 0 (0 to 0) | 56 (53 to 57) |
| all: conquests by war | 81 (75 to 85) | 0 (0 to 0) | 80 (77 to 84) |
| all: of them by a country with at least twice the GDP | 70 (65 to 74) | 0 (0 to 0) | 70 (67 to 74) |
| all: at least five times | 42 (37 to 46) | 0 (0 to 0) | 42 (36 to 45) |
| all: by a country with less GDP | 2 (2 to 3) | 0 (0 to 0) | 3 (1 to 4) |
| all: small countries conquered by one of the 10 largest | 6 (5 to 8) | 0 (0 to 0) | 7 (6 to 10) |
| all: conquered by war in 100 years, larger half | 1.13 (1.01 to 1.24) | 0.00 (0.00 to 0.00) | 1.43 (1.29 to 1.59) |
| all: the same, smaller half | 5.40 (4.95 to 5.70) | 0.00 (0.00 to 0.00) | 6.11 (5.69 to 6.71) |
| all: small countries left (of 70) | 25 (21 to 28) | 70 (70 to 70) | 14 (13 to 17) |
| all: smaller half, share of GDP on turn 10 | 7.6% (7.4% to 7.7%) | 7.6% (7.4% to 7.7%) | 7.5% (7.3% to 7.6%) |
| all: the same at the end | 4.2% (3.7% to 4.6%) | 7.4% (7.2% to 7.6%) | 2.4% (2.2% to 3.1%) |
| all: the 10 largest: left | 10 (9 to 10) | 10 (10 to 10) | 10 (9 to 10) |
| all: their share of GDP on turn 10 | 53.6% (52.3% to 54.9%) | 53.6% (52.3% to 54.9%) | 53.6% (52.3% to 55.0%) |
| all: the same at the end | 56.5% (53.7% to 58.6%) | 54.7% (53.3% to 56.3%) | 60.6% (57.0% to 64.3%) |
| all: European Union: left (of 24) | 14 (11 to 17) | 24 (24 to 24) | 11 (10 to 14) |
| all: part of a country outside it | 3 (1 to 5) | 0 (0 to 0) | 4 (1 to 7) |
| all: its share of GDP on turn 10 | 6.5% (6.4% to 6.6%) | 6.5% (6.4% to 6.6%) | 6.5% (6.4% to 6.6%) |
| all: the same at the end | 5.7% (5.5% to 5.9%) | 5.9% (5.7% to 6.2%) | 5.6% (5.4% to 5.9%) |
| all: levels stolen by spies | 15 (8 to 23) | 11 (6 to 19) | 14 (9 to 17) |
| all: countries with a Research or Trade alliance at the end | 14.7% (11.4% to 16.9%) | 28.5% (25.7% to 31.4%) | 0.0% (0.0% to 0.0%) |
| all: countries with military satellites | 8 (5 to 9) | 7 (5 to 8) | 8 (6 to 10) |
| all: with civil satellites | 24 (15 to 32) | 21 (13 to 27) | 22 (12 to 27) |
| all: strikes as a last stand | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: marketDemocracy: countries left | 73.6% (66.7% to 79.2%) | 100.0% (100.0% to 100.0%) | 66.0% (58.3% to 75.0%) |
| all: marketDemocracy: average place, 0% = first | 47.0% (42.8% to 51.2%) | 37.6% (33.9% to 42.3%) | 41.9% (37.1% to 47.2%) |
| all: socialDemocracy: countries left | 47.9% (41.7% to 54.2%) | 100.0% (100.0% to 100.0%) | 34.7% (20.8% to 41.7%) |
| all: socialDemocracy: average place, 0% = first | 43.2% (34.2% to 53.2%) | 33.0% (29.3% to 35.3%) | 44.3% (33.0% to 55.6%) |
| all: singlePartyState: countries left | 48.6% (39.1% to 56.5%) | 100.0% (100.0% to 100.0%) | 28.3% (21.7% to 39.1%) |
| all: singlePartyState: average place, 0% = first | 58.2% (51.5% to 64.7%) | 66.1% (62.2% to 71.4%) | 64.2% (49.4% to 81.0%) |
| all: militaryRule: countries left | 51.4% (47.8% to 56.5%) | 100.0% (100.0% to 100.0%) | 42.0% (39.1% to 47.8%) |
| all: militaryRule: average place, 0% = first | 57.7% (50.6% to 64.3%) | 64.6% (62.7% to 68.6%) | 57.8% (53.1% to 64.4%) |
| all: autocracy: countries left | 58.7% (52.2% to 60.9%) | 100.0% (100.0% to 100.0%) | 41.3% (39.1% to 43.5%) |
| all: autocracy: average place, 0% = first | 52.7% (42.6% to 58.2%) | 55.0% (51.9% to 57.4%) | 60.9% (56.1% to 66.7%) |
| all: aiTechnocracy: countries left | 64.5% (56.5% to 73.9%) | 100.0% (100.0% to 100.0%) | 43.5% (39.1% to 47.8%) |
| all: aiTechnocracy: average place, 0% = first | 44.6% (39.7% to 50.0%) | 45.1% (42.4% to 48.6%) | 41.6% (31.3% to 56.5%) |
| all: first bomb in turn (0 = never) | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: countries with bombs at half | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: at three quarters | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: at the end | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: countries that ever had one | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: first strikes | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: answers | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: bombs that arrived | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: wars with a strike | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: of them conquered by the first striker | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: killed by bombs, million | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) |
| all: machines destroyed, billion | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) |
| all: worst harvest of the world | 100.0% (100.0% to 100.0%) | 100.0% (100.0% to 100.0%) | 100.0% (100.0% to 100.0%) |
| all: most food missing in the world | 2.36% (1.49% to 3.16%) | 0.17% (0.08% to 0.39%) | 3.62% (2.78% to 4.98%) |

The same, `now --only=all --turns=100 --runs=2`:

| 100 turns, every run | now |
|---|---|
| all: attacks on a country that another one attacks | 0 / 0 |
| all: conquered by one that holds no land | 1 / 3 |
| all: countries with a Military alliance at half | 8.1% / 0.0% |
| all: at the end | 3.4% / 0.0% |
| all: wars that a helper joined | 5 / 9 |
| all: years of small countries with an ally | 3.0% / 5.2% |
| all: attacks in 100 years, small, no ally | 16.5 / 16.5 |
| all: the same, with an ally | 1.7 / 3.7 |
| all: small with no protection at start: conquered | 23.7% / 25.2% |
| all: small with ally at start: conquered | 0.0% / 0.0% |
| all: conquered in 100 years, small, no ally | 3.83 / 4.11 |
| all: the same, with an ally | 0.00 / 0.00 |
| all: countries with a protector at half | 8.1% / 9.9% |
| all: countries with a protector at the end | 6.9% / 12.0% |
| all: vassalages begun | 8 / 9 |
| all: years of all vassalages | 493 / 628 |
| all: ended because of the fee | 1 / 0 |
| all: most vassals of one country | 2 / 2 |
| all: largest country with its vassals, share of GDP | 21.5% / 22.3% |
| all: years of small countries with a protector | 0.2% / 0.2% |
| all: attacks in 100 years, small, with a protector | 20.0 / 20.0 |
| all: small with protector at start: conquered | 100.0% / 100.0% |
| all: conquered in 100 years, small, with a protector | 20.00 / 20.00 |
| all: attacks of a protector with a vassal | 0 / 1 |
| all: fees, billion | 1571.0 / 2411.9 |
| all: fees, share of the national income of the vassals | 24.8% / 24.8% |
| all: surplus bought by protectors, at the world price, billion | 425.9 / 627.9 |
| all: half price: cost of the vassals, share of their national income | 3.4% / 3.2% |
| all: the same, share of the national income of the protectors | 0.3% / 0.4% |
| all: half price for food: share of the GDP of the vassals | 4.4% / 3.2% |
| all: questions to an ally answered | 31 / 28 |
| all: of them with no | 4 / 2 |
| all: attacks of two allies | 18 / 16 |
| all: of them conquered the country | 2 / 3 |
| all: attacks of two allies on a small country | 7 / 11 |
| all: of them conquered it | 2 / 2 |
| all: small countries left at half | 18 / 19 |
| all: small countries left (of 70) | 15 / 12 |
| all: years of a war, average | 2.2 / 2.2 |
| all: longest war | 11 / 11 |
| all: countries at war, average | 28.0% / 28.9% |
| all: most countries in connected wars | 4 / 6 |
| all: most wars of one country | 2 / 2 |
| all: largest country with its ally, share of GDP | 21.3% / 20.5% |
| all: wars declared | 517 / 518 |
| all: conquered | 114 / 125 |
| all: peace with tribute | 315 / 316 |
| all: missed instalments | 0 / 0 |
| all: absorbed | 0 / 0 |
| all: debts taken over, billion | 110.6 / 38.5 |
| all: countries left after a quarter | 94 / 89 |
| all: after half | 74 / 71 |
| all: after three quarters | 59 / 60 |
| all: at the end | 58 / 50 |
| all: largest country, share of GDP | 21.3% / 20.5% |
| all: largest country, share of people | 24.2% / 21.4% |
| all: most regions of one country | 7 / 14 |
| all: conquerors at the end | 25 / 22 |
| all: happiness of conquerors at the end | -0.6 / -3.5 |
| all: revolts | 80 / 82 |
| all: revolts of conquerors | 56 / 53 |
| all: empty years | 5.0% / 4.8% |
| all: lead changes | 34 / 30 |
| all: different leaders | 11 / 11 |
| all: small countries in the top 10 | 2 / 1 |
| all: link population and place | -0.09 / 0.03 |
| all: world GDP, billion | 14060 / 13699 |
| all: population, million | 10957 / 10790 |
| all: lost by the attacker | 380 / 357 |
| all: attacked countries that learned | 83 / 69 |
| all: armies that gave up | 324 / 323 |
| all: ended after more than 5 years | 50 / 55 |
| all: uprisings | 124 / 126 |
| all: of them won (a free country again) | 32 / 35 |
| all: of them lost | 91 / 88 |
| all: years of all uprisings | 185 / 159 |
| all: share of the regions that fight, average | 2.9% / 2.5% |
| all: most uprisings in one country at once | 8 / 7 |
| all: killed in uprisings, million | 108.7 / 131.4 |
| all: declaration orders | 676 / 648 |
| all: declarations refused | 159 / 130 |
| all: distinct countries ever conquered | 89 / 95 |
| all: of them small | 59 / 61 |
| all: distinct losses through turn 49 | 72 / 73 |
| all: small losses through turn 49 | 55 / 55 |
| all: distinct losses through turn 50 | 72 / 73 |
| all: small losses through turn 50 | 55 / 55 |
| all: conquests by war | 114 / 125 |
| all: of them by a country with at least twice the GDP | 94 / 106 |
| all: at least five times | 57 / 64 |
| all: by a country with less GDP | 6 / 7 |
| all: small countries conquered by one of the 10 largest | 8 / 8 |
| all: conquered by war in 100 years, larger half | 0.78 / 0.92 |
| all: the same, smaller half | 3.81 / 3.93 |
| all: small countries left (of 70) | 15 / 12 |
| all: smaller half, share of GDP on turn 10 | 7.5% / 7.4% |
| all: the same at the end | 2.5% / 2.3% |
| all: the 10 largest: left | 8 / 9 |
| all: their share of GDP on turn 10 | 53.9% / 54.0% |
| all: the same at the end | 61.0% / 67.1% |
| all: European Union: left (of 24) | 9 / 8 |
| all: part of a country outside it | 9 / 6 |
| all: its share of GDP on turn 10 | 6.5% / 6.4% |
| all: the same at the end | 5.2% / 5.0% |
| all: levels stolen by spies | 41 / 38 |
| all: countries with a Research or Trade alliance at the end | 13.8% / 22.0% |
| all: countries with military satellites | 13 / 14 |
| all: with civil satellites | 36 / 32 |
| all: strikes as a last stand | 0 / 0 |
| all: marketDemocracy: countries left | 50.0% / 45.8% |
| all: marketDemocracy: average place, 0% = first | 45.2% / 50.6% |
| all: socialDemocracy: countries left | 37.5% / 29.2% |
| all: socialDemocracy: average place, 0% = first | 53.0% / 66.2% |
| all: singlePartyState: countries left | 30.4% / 21.7% |
| all: singlePartyState: average place, 0% = first | 58.6% / 66.9% |
| all: militaryRule: countries left | 30.4% / 39.1% |
| all: militaryRule: average place, 0% = first | 76.2% / 52.6% |
| all: autocracy: countries left | 47.8% / 43.5% |
| all: autocracy: average place, 0% = first | 43.5% / 33.1% |
| all: aiTechnocracy: countries left | 52.2% / 34.8% |
| all: aiTechnocracy: average place, 0% = first | 38.2% / 42.6% |
| all: first bomb in turn (0 = never) | 63 / 64 |
| all: countries with bombs at half | 0 / 0 |
| all: at three quarters | 3 / 2 |
| all: at the end | 4 / 7 |
| all: countries that ever had one | 4 / 7 |
| all: first strikes | 0 / 0 |
| all: answers | 0 / 0 |
| all: bombs that arrived | 0 / 0 |
| all: wars with a strike | 0 / 0 |
| all: of them conquered by the first striker | 0 / 0 |
| all: killed by bombs, million | 0.0 / 0.0 |
| all: machines destroyed, billion | 0 / 0 |
| all: worst harvest of the world | 100.0% / 100.0% |
| all: most food missing in the world | 5.16% / 4.97% |
