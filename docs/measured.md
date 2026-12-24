# Measured numbers of the current rules

The "before" numbers for the next rule change (section 4b of `CLAUDE.md`). Replace them after every change of a game rule.
The first lines of `scripts/measure.ts` explain every number.

State: after Phase 12 step 8 (24 December 2026).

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
| rounds: wars declared | 705 / 785 / 827 / 835 / 931 / 901 |
| rounds: conquered | 108 / 100 / 99 / 96 / 90 / 98 |
| rounds: peace with tribute | 82 / 132 / 121 / 118 / 135 / 140 |
| rounds: missed instalments | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: absorbed | 0 / 0 / 0 / 0 / 0 / 0 |
| rounds: debts taken over, billion | 45.8 / 61.2 / 48.8 / 56.1 / 41.3 / 84.2 |
| rounds: countries left after a quarter | 75 / 81 / 87 / 87 / 90 / 83 |
| rounds: after half | 53 / 60 / 62 / 62 / 67 / 69 |
| rounds: after three quarters | 42 / 48 / 49 / 50 / 57 / 56 |
| rounds: at the end | 32 / 40 / 41 / 44 / 50 / 42 |
| rounds: largest country, share of GDP | 25.7% / 19.8% / 24.0% / 23.3% / 23.1% / 23.8% |
| rounds: largest country, share of people | 27.0% / 22.3% / 27.4% / 24.5% / 27.6% / 25.1% |
| rounds: most regions of one country | 14 / 16 / 21 / 14 / 14 / 15 |
| rounds: conquerors at the end | 22 / 25 / 27 / 28 / 26 / 25 |
| rounds: happiness of conquerors at the end | -10.7 / -5.9 / -0.2 / -8.4 / -5.7 / -6.2 |
| rounds: revolts | 58 / 73 / 64 / 75 / 59 / 59 |
| rounds: revolts of conquerors | 51 / 60 / 47 / 59 / 50 / 49 |
| rounds: empty years | 4.0% / 4.9% / 4.8% / 5.0% / 4.2% / 4.4% |
| rounds: lead changes | 82 / 37 / 49 / 65 / 45 / 72 |
| rounds: different leaders | 26 / 18 / 25 / 24 / 16 / 22 |
| rounds: small countries in the top 10 | 0 / 2 / 2 / 2 / 3 / 5 |
| rounds: link population and place | 0.10 / -0.00 / -0.04 / -0.12 / -0.24 / -0.23 |
| rounds: world GDP, billion | 12015 / 13788 / 14283 / 14101 / 13666 / 14132 |
| rounds: population, million | 10006 / 11000 / 11085 / 11195 / 11035 / 10900 |
