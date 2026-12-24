# Measured numbers of the current rules

The "before" numbers for the next rule change (section 4b of `CLAUDE.md`). Replace them after every change of a game rule.
The first lines of `scripts/measure.ts` explain every number.

State: after Phase 12 step 7 (24 December 2026).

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
| single wars won, equal money | 7.7% / 7.3% |
| single wars won, 1.5 times | 67.9% / 66.7% |
| single wars won, twice | 91.1% / 91.1% |
| mixed: migrants, million | 83.7 / 50.9 |
| mixed: found no place, million | 0.0 / 0.0 |
| mixed: most arrivals in a year | 3.0% / 3.0% |
| mixed: revolts | 7 / 5 |
| mixed: countries above +20 | 54 / 57 |
| mixed: empty years | 8.2% / 7.8% |
| mixed: lead changes | 25 / 24 |
| mixed: world GDP, billion | 10270 / 10357 |
| wars: empty years | 7.0% / 7.2% |
| wars: lead changes | 21 / 6 |
| wars: different leaders | 12 / 5 |
| wars: small countries in the top 10 | 6 / 5 |
| wars: link population and place | -0.20 / -0.11 |
| wars: largest country, share of GDP | 18.9% / 17.7% |
| wars: most regions of one country | 1 / 1 |
| wars: happiness of conquerors at the end | 4.6 / 4.1 |
| wars: revolts | 0 / 1 |
| wars: revolts of conquerors | 0 / 1 |
| wars: declared | 25 / 25 |
| wars: ended by a capital | 9 / 6 |
| wars: with tribute | 6 / 10 |
| wars: ended | 25 / 25 |
| wars: still fighting | 0 / 0 |
| wars: years, all together | 124 / 139 |
| wars: GDP share of those that fought | 22.4% / 48.7% |
| wars: world GDP, billion | 10794 / 10967 |

## Constant wars: `node scripts/measure.ts now --only=rounds --turns=100 --runs=6`

| 100 turns, every run | war11 |
|--- |--- |
| rounds: wars declared | 786 / 776 / 833 / 891 / 1040 / 881 |
| rounds: conquered | 99 / 101 / 97 / 88 / 84 / 101 |
| rounds: peace with tribute | 111 / 106 / 149 / 140 / 143 / 129 |
| rounds: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: absorbed | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: debts taken over, billion | 27.1 / 32.0 / 39.5 / 61.1 / 32.1 / 46.2 |
| rounds: countries left after a quarter | 76 / 80 / 88 / 87 / 91 / 82 |
| rounds: after half | 57 / 58 / 63 / 69 / 69 / 66 |
| rounds: after three quarters | 50 / 46 / 49 / 56 / 65 / 48 |
| rounds: at the end | 41 / 39 / 43 / 52 / 56 / 39 |
| rounds: largest country, share of GDP | 33.9% / 21.2% / 23.5% / 22.3% / 21.2% / 23.3% |
| rounds: largest country, share of people | 39.8% / 23.5% / 23.7% / 24.4% / 24.9% / 26.1% |
| rounds: most regions of one country | 12 / 12 / 15 / 14 / 10 / 17 |
| rounds: conquerors at the end | 29 / 24 / 28 / 22 / 28 / 19 |
| rounds: happiness of conquerors at the end | -3.6 / -8.0 / -8.0 / -10.2 / -4.0 / -13.1 |
| rounds: revolts | 60 / 75 / 69 / 75 / 65 / 65 |
| rounds: revolts of conquerors | 50 / 61 / 55 / 58 / 55 / 49 |
| rounds: empty years | 4.7% / 6.0% / 4.3% / 4.3% / 3.9% / 4.3% |
| rounds: lead changes | 62 / 23 / 46 / 64 / 39 / 39 |
| rounds: different leaders | 25 / 15 / 21 / 20 / 15 / 19 |
| rounds: small countries in the top 10 | 2 / 1 / 4 / 7 / 4 / 4 |
| rounds: link population and place | -0.14 / 0.18 / 0.14 / -0.26 / -0.23 / 0.00 |
| rounds: world GDP, billion | 12881 / 13726 / 14008 / 13737 / 14955 / 13351 |
| rounds: population, million | 10244 / 11084 / 10959 / 11281 / 11182 / 10551 |
