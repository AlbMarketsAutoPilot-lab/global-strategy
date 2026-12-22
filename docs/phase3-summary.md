# Phase 3 — Population and workforce: summary (step 6)

Phase 3 fills stages 3 and 4 of the turn (section 41) with the population rules of section 8:
- births, deaths and ageing;
- a workforce that follows working age;
- migration and brain drain;
- workforce allocation to sectors;
- education.

Inputs from later phases stay neutral until those phases are built: happiness 0 (Phase 6), food factor 1 (Phase 4) and
health level 0 (Phase 7). Since Phase 5 step 4 the game uses last turn's real food shortage; the test here keeps its own
neutral food. Employment (Phase 5) and education costs (Phase 6) are left out. Checked by `npm test`: 159
tests, all passing on 17 December 2026. 51 of them are Phase 3.

## Acceptance test (Part XIII)

The Part XIII test is "No country allocates more people than it has". It is checked in `tests/phase3.test.ts`.

The test plays 20 turns with seed 12345 and the real stages, plus inputs that exist only in the test:
- **Happiness:** −40 and −10 in some countries, so people emigrate; +30 and +60 in others, so they take people in.
- **Turn 7:** no country is above +20, so nobody can take emigrants in.
- **Workforce orders and enrolment:** every turn, in 6 countries.
- **Orders that must be refused:** every turn.

| Check | Result |
| --- | --- |
| 20 turns played twice with one seed | identical states, byte for byte |
| Over-allocation, after stage 3 and at the end of every turn | never: no place below 0; places add up to workers, workers to workforce, year groups to students; workforce ≤ working age |
| Good orders | 714 allocation orders and 228 enrolments, all done |
| Over-allocation and other bad orders | 474 allocation orders and 20 enrolments, all refused with the reason in the log and no change. All 5 kinds: more than the place holds, job not allowed for the level, 20% move limit, into students by an order, too few teachers |
| Population | for every country and turn: change = births − deaths − emigrants + immigrants |
| World migration | emigrants = immigrants every turn; nobody leaves on turn 7 (`stayHome`); the migration account ends at 0 |
| Totals and log | the total of each kind is unchanged over 20 turns; all 26,084 moves come from logged calculations; 168 graduations |

## Files

| File | What it does | Step |
| --- | --- | --- |
| `src/game/population.ts` | stage 4: births, deaths and ageing; workforce follows working age; migration and brain drain | 1, 2, 3 |
| `src/game/workforce.ts` | stage 3: allocation orders, allowed jobs per level, 20% move limit, refusals with a reason | 4 |
| `src/game/education.ts` | stage 3: graduation, enrolment, teacher limit, year groups | 5 |
| `src/game/ledger.ts` | worker accounts `<country>.workers.<level>.<place>` (`students` is a place) | 4, 5 |
| `tests/phase3.test.ts` | the acceptance test above | 6 |

## Open settings (`src/game/settings.ts`, waiting for the owner)

| Setting | Now | Section |
| --- | --- | --- |
| `birthRate`, `deathRates`, `ageingShares` | 2.6%; 0.5% / 0.3% / 6%; 1/15 and 1/45 (to test) | 8 |
| `workforceShare` | 0.70 (to test) | 8 |
| `emigrationDivisor` | 2,000 (to test) | 8 |
| `emigrantsWithNoDestination` | `stayHome` (not in the concept) | 8 |
| `startAllocation` | `allUnassigned` (not in the concept) | 8 |
| `sectorMoveLimit` | 0.20 (to test) | 8 |
| `moveLimitAppliesToUnassigned` | false (not in the concept) | 8 |
| `courses` | skilled course 4 turns, expert course 6 turns, 20 students per teacher (to test) | 8 |
| `expertsTeachSkilledCourse` | false (not in the concept) | 8 |

## Decisions fixed by the owner (17 December 2026)

- New workers join as unskilled. People are rounded to whole people.
- Brain drain: skilled and expert workers emigrate at twice their share.
- Workers in transit pass through `outside.migration.workers`.
- Leavers (deaths, retirement, emigration) leave every place in proportion, joiners arrive unassigned.
- Students have their own place.
- Students who die, retire or emigrate leave in proportion, and their year groups shrink (option 1a).
- Stage 3 runs graduation, then allocation, then enrolment, sharing the 20% limit.
- Enrolment is 0 until a player or the AI chooses. Course costs are charged from Phase 6.

## Next

Phase 4: resources. Its Part XIII test: no extracting, using or selling what a country does not have.
