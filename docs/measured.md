# Measured numbers of the current rules

The "before" numbers for the next rule change (section 4b of `CLAUDE.md`). Replace them after every change of a game rule.
The first lines of `scripts/measure.ts` explain every number.

State: after Phase 12 step 9 (25 December 2026).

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
| wars: empty years | 5.8% / 6.8% |
| wars: lead changes | 18 / 6 |
| wars: different leaders | 10 / 5 |
| wars: small countries in the top 10 | 6 / 6 |
| wars: link population and place | -0.24 / -0.12 |
| wars: largest country, share of GDP | 18.2% / 17.8% |
| wars: most regions of one country | 1 / 1 |
| wars: happiness of conquerors at the end | 3.3 / 3.5 |
| wars: revolts | 0 / 1 |
| wars: revolts of conquerors | 0 / 1 |
| wars: declared | 25 / 25 |
| wars: ended by a capital | 8 / 5 |
| wars: with tribute | 7 / 10 |
| wars: ended | 25 / 25 |
| wars: still fighting | 0 / 0 |
| wars: years, all together | 126 / 143 |
| wars: GDP share of those that fought | 22.6% / 48.2% |
| wars: world GDP, billion | 10451 / 10894 |

## Constant wars: `node scripts/measure.ts now --only=rounds --turns=100 --runs=6`

| 100 turns, every run | now |
|---|---|
| rounds: wars declared | 710 / 785 / 827 / 835 / 862 / 901 |
| rounds: conquered | 104 / 100 / 99 / 96 / 93 / 98 |
| rounds: peace with tribute | 108 / 132 / 121 / 118 / 134 / 140 |
| rounds: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: absorbed | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: debts taken over, billion | 90.0 / 61.2 / 48.8 / 56.1 / 42.1 / 84.2 |
| rounds: countries left after a quarter | 75 / 81 / 87 / 87 / 90 / 83 |
| rounds: after half | 57 / 60 / 62 / 62 / 62 / 69 |
| rounds: after three quarters | 44 / 48 / 49 / 50 / 51 / 56 |
| rounds: at the end | 36 / 40 / 41 / 44 / 47 / 42 |
| rounds: largest country, share of GDP | 26.4% / 19.8% / 24.0% / 23.3% / 22.0% / 23.8% |
| rounds: largest country, share of people | 27.0% / 22.3% / 27.4% / 24.5% / 20.8% / 25.1% |
| rounds: most regions of one country | 19 / 16 / 21 / 14 / 12 / 15 |
| rounds: conquerors at the end | 24 / 25 / 27 / 28 / 27 / 25 |
| rounds: happiness of conquerors at the end | -6.9 / -5.9 / -0.2 / -8.4 / -5.3 / -6.2 |
| rounds: revolts | 56 / 73 / 64 / 75 / 56 / 59 |
| rounds: revolts of conquerors | 48 / 60 / 47 / 59 / 49 / 49 |
| rounds: empty years | 4.3% / 4.9% / 4.8% / 5.0% / 4.6% / 4.4% |
| rounds: lead changes | 61 / 37 / 49 / 65 / 48 / 72 |
| rounds: different leaders | 26 / 18 / 25 / 24 / 21 / 22 |
| rounds: small countries in the top 10 | 0 / 2 / 2 / 2 / 3 / 5 |
| rounds: link population and place | 0.15 / -0.00 / -0.04 / -0.12 / -0.13 / -0.23 |
| rounds: world GDP, billion | 11740 / 13788 / 14283 / 14101 / 15176 / 14132 |
| rounds: population, million | 9896 / 11000 / 11085 / 11195 / 11500 / 10900 |

## Constant wars with Military alliances: `node scripts/measure.ts now none:alliances.startRelation=100 --only=blocks --turns=100 --runs=6`

| 100 turns, every run | now | none |
|---|---|---|
| blocks: countries with a Military alliance at half | 7.3% / 0.0% / 4.0% / 3.9% / 4.1% / 4.2% | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% |
| blocks: at the end | 6.1% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% |
| blocks: wars that a helper joined | 33 / 18 / 18 / 20 / 11 / 22 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: years of small countries with an ally | 10.5% / 9.1% / 8.8% / 7.2% / 8.6% / 7.7% | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% |
| blocks: attacks in 100 years, small, no ally | 37.6 / 37.8 / 38.4 / 38.1 / 37.8 / 35.4 | 39.6 / 38.5 / 37.7 / 37.6 / 38.1 / 36.0 |
| blocks: the same, with an ally | 9.7 / 7.9 / 6.3 / 9.2 / 6.0 / 9.5 | 0.0 / 0.0 / 0.0 / 0.0 / 0.0 / 0.0 |
| blocks: small and attacked alone: conquered | 46.9% / 45.4% / 42.3% / 38.9% / 52.6% / 38.7% | 44.7% / 46.2% / 40.8% / 41.7% / 40.4% / 50.6% |
| blocks: small and helped: conquered | 18.2% / 12.5% / 16.7% / 0.0% / 20.0% / 0.0% | 0.0% / 0.0% / 0.0% / 0.0% / 0.0% / 0.0% |
| blocks: conquered in 100 years, small, no ally | 17.59 / 17.16 / 16.18 / 14.70 / 19.73 / 13.57 | 17.59 / 17.70 / 15.27 / 15.54 / 15.33 / 18.17 |
| blocks: the same, with an ally | 1.77 / 0.99 / 1.05 / 0.00 / 1.20 / 0.00 | 0.00 / 0.00 / 0.00 / 0.00 / 0.00 / 0.00 |
| blocks: small countries left (of 70) | 3 / 4 / 5 / 5 / 4 / 8 | 5 / 6 / 7 / 6 / 5 / 4 |
| blocks: years of a war, average | 1.6 / 1.7 / 1.7 / 1.6 / 1.7 / 1.6 | 1.6 / 1.6 / 1.6 / 1.6 / 1.6 / 1.6 |
| blocks: longest war | 5 / 5 / 5 / 5 / 5 / 6 | 5 / 6 / 6 / 5 / 6 / 5 |
| blocks: countries at war, average | 34.9% / 34.6% / 36.2% / 37.2% / 35.0% / 36.1% | 36.2% / 34.6% / 35.7% / 38.8% / 35.4% / 33.4% |
| blocks: most countries in connected wars | 12 / 12 / 12 / 12 / 12 / 12 | 12 / 12 / 12 / 12 / 12 / 12 |
| blocks: most wars of one country | 7 / 7 / 7 / 7 / 7 / 7 | 7 / 7 / 8 / 7 / 7 / 8 |
| blocks: largest country with its ally, share of GDP | 24.0% / 25.9% / 26.4% / 23.9% / 26.6% / 28.6% | 23.9% / 26.7% / 25.9% / 25.8% / 25.3% / 26.8% |
| blocks: wars declared | 855 / 782 / 830 / 888 / 791 / 856 | 902 / 865 / 881 / 912 / 925 / 769 |
| blocks: conquered | 107 / 108 / 110 / 106 / 111 / 110 | 103 / 105 / 102 / 106 / 104 / 111 |
| blocks: peace with tribute | 158 / 142 / 162 / 137 / 127 / 138 | 154 / 157 / 173 / 160 / 168 / 144 |
| blocks: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: absorbed | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| blocks: debts taken over, billion | 42.3 / 156.9 / 74.9 / 51.8 / 47.9 / 52.8 | 43.8 / 78.4 / 93.7 / 91.0 / 52.9 / 101.5 |
| blocks: countries left after a quarter | 76 / 71 / 73 / 72 / 70 / 72 | 71 / 69 / 67 / 69 / 70 / 66 |
| blocks: after half | 55 / 47 / 50 / 51 / 49 / 48 | 49 / 50 / 51 / 52 / 54 / 46 |
| blocks: after three quarters | 41 / 38 / 37 / 39 / 35 / 38 | 42 / 42 / 40 / 42 / 43 / 37 |
| blocks: at the end | 33 / 32 / 30 / 34 / 29 / 30 | 37 / 35 / 38 / 34 / 36 / 29 |
| blocks: largest country, share of GDP | 24.0% / 25.9% / 26.4% / 23.9% / 26.6% / 28.6% | 23.9% / 26.7% / 25.9% / 25.8% / 25.3% / 26.8% |
| blocks: largest country, share of people | 24.5% / 29.2% / 29.5% / 25.9% / 26.3% / 33.5% | 26.8% / 28.1% / 26.0% / 23.4% / 25.7% / 29.3% |
| blocks: most regions of one country | 16 / 22 / 29 / 17 / 18 / 30 | 18 / 19 / 19 / 28 / 15 / 18 |
| blocks: conquerors at the end | 21 / 17 / 17 / 20 / 18 / 17 | 21 / 18 / 21 / 19 / 21 / 20 |
| blocks: happiness of conquerors at the end | -9.5 / -12.6 / -10.0 / -7.7 / -8.2 / -13.3 | -6.0 / -10.4 / -10.8 / -11.6 / -10.9 / -7.6 |
| blocks: revolts | 61 / 60 / 69 / 64 / 47 / 62 | 66 / 82 / 76 / 78 / 69 / 54 |
| blocks: revolts of conquerors | 47 / 49 / 55 / 46 / 36 / 49 | 56 / 72 / 55 / 58 / 53 / 46 |
| blocks: empty years | 4.6% / 4.5% / 5.4% / 4.6% / 5.2% / 4.9% | 5.0% / 5.7% / 4.6% / 4.7% / 4.6% / 4.5% |
| blocks: lead changes | 58 / 40 / 41 / 73 / 68 / 38 | 81 / 90 / 89 / 79 / 81 / 84 |
| blocks: different leaders | 22 / 18 / 20 / 26 / 24 / 20 | 22 / 26 / 27 / 30 / 24 / 24 |
| blocks: small countries in the top 10 | 1 / 1 / 2 / 4 / 2 / 3 | 2 / 0 / 2 / 1 / 1 / 2 |
| blocks: link population and place | 0.18 / 0.22 / 0.19 / -0.23 / 0.04 / 0.09 | -0.01 / 0.09 / 0.14 / 0.12 / 0.08 / 0.08 |
| blocks: world GDP, billion | 12698 / 13757 / 13909 / 14008 / 13668 / 13218 | 11942 / 12778 / 13421 / 14374 / 13461 / 13287 |
| blocks: population, million | 9993 / 10442 / 10852 / 10719 / 10767 / 10488 | 9962 / 10761 / 10637 / 11038 / 10879 / 10637 |
