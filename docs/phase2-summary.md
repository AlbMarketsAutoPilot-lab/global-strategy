# Phase 2 — Simulation foundation: summary (step 7)

Phase 2 builds the engine that every later phase uses. It covers the game record, seeded random numbers,
accounting, the calculation log, the turn engine and the yearly report. The 9 turn stages are still empty: Phase 3
and later phases fill them in. Checked by `npm test` (108 tests, all passing on 17 December 2026; 56 of them are Phase 2).

## Acceptance test (Part XIII)

The Part XIII test is "Turns advance with no unexplained changes". It is checked in `tests/phase2.test.ts`:

| Check | Result |
| --- | --- |
| 20 turns played twice with one seed (12345), real stages | identical states; turn 21; no moves and no calculations |
| 20 turns played twice with one seed, sample test stages (loans, production, extraction, trade, new workers) | identical states, byte for byte; a different seed gives a different game |
| Every change logged | every move has a calculation; values and balances match the log over all 20 turns |
| Totals balance | the total of each kind (money, debt, workers, 13 resources) is the same on turn 1 and turn 21, outside accounts included |
| Yearly report | for every country and turn, each change is explained by logged calculations that add up to it |
| Unlogged change | changing money or GDP directly, or a move outside a calculation, stops the turn; the turn does not advance |

The sample stages exist only in the test, to exercise the engine. They are not game rules.

## Files

| File | What it does | Step |
| --- | --- | --- |
| `src/game/state.ts` | game state: seed, turn, countries, alliances (none at start), ledger, calculation log; `newGame(seed)` | 1 |
| `src/game/random.ts` | seeded generator (xoshiro128**), one stream per purpose, saved with the game | 2 |
| `src/game/ledger.ts` | every money, debt, resource and worker change is a recorded move; rounding; `checkLedger` | 3 |
| `src/game/calclog.ts` | every change comes from a logged calculation (rule, section, inputs, result); `checkCalcLog` | 4 |
| `src/game/turn.ts` | `nextTurn` runs the 9 stages of section 41, checks the turn, then advances it | 5 |
| `src/game/report.ts` | yearly report per country: start, end, change and the calculations behind it | 6 |

## Open settings (`src/game/settings.ts`, waiting for the owner)

| Setting | Now | Section |
| --- | --- | --- |
| `startSeed`: how the start seed is chosen | not chosen; `newGame(seed)` needs a seed | 39, 53.1 |
| `turnStageOrder`: final stage order | the order of section 41 | 41 |
| `significantChange`: report threshold | 0 (every change shown) | 41, 42.5 |
| `productionConstantA`, `ageSplit`, `workforceShare` | provisional values, "to test" | 7, 8 |

Fixed by the owner: rounding unit 1 for money and resources (section 42 rule 3). Workers are always whole people.

## Next

Phase 3: population and workforce. Its Part XIII test: no country allocates more people than it has.
