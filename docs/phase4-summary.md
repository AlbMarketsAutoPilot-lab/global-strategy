# Phase 4 — Resources: summary (step 7)

> **Changed on 23 December 2026:** the old alliances were removed, so the test has no allies any more; the trades between allies below are
> history.

Phase 4 gives the 13 resources of section 53 their rules:
- game units and a yearly limit per country;
- extraction capacity, which starts at 0 and is raised only by an order;
- use from stocks, with a supply share when something is short;
- return of unsold surplus to nature at the end of the turn;
- world prices from demand and supply;
- trade between countries, with transport costs and alliance priority.

Orders come only from tests until players and the AI exist, and countries have no money until Phase 5. A real game
therefore extracts only farmland and water and trades nothing yet. Checked by `npm test`: 224 tests, all passing on
22 December 2026; 65 of them are in the Phase 4 test files. `npm run typecheck` is clean.

## Acceptance test (Part XIII)

The Part XIII test is "No extracting, using or selling what a country does not have". It is checked in
`tests/phase4.test.ts`: 20 turns with seed 12345, the real stages and settings, and inputs that exist only in the test:
- **Capacity:** the 5 largest holders of each of the 11 resources that need capacity build up to their limit.
- **Use:** 39 countries, some with needs above what they hold, some with Renewable energy.
- **Trade:** 20 buyers, 6 of them landlocked; every fifth asks for twice the world's yearly limit.
- **Alliance and money:** Australia, Japan, Germany and Portugal are allies. Buyers get test money through the ledger every 5 turns; one gets too little, one gets none.

| Check | Result |
| --- | --- |
| 20 turns played twice with one seed | identical states, byte for byte |
| Stock or money below 0 | never, checked after each of 42,682 moves |
| Extraction | 6,645 extractions, none above capacity or the yearly limit |
| Use | 780 uses (260 of them short), none above holdings |
| Trade | 2,557 trades (148 between allies, without transport); none above the surplus left after home use, no buyer paid more than it had at the start of stage 8 |
| Orders not fully filled | 51 cut for lack of money, 878 not fully available |
| Impossible orders | 1,326 refused, of 10 kinds, each with a logged reason and no change |
| Prices | always between 0.5× and 3× base, both limits reached; purchases do not count as demand or supply. Prices are whole money units, so one can pass a limit by up to half a unit |
| Totals and log | the total of each kind is unchanged; every move comes from one of 24,553 logged calculations |

The checks can fail: with extraction, use, sale or payment broken on purpose in a temporary copy, the test caught each.
Not in this run: "not enough money for capacity", because `capacityPayer` is `nobody` (covered in `tests/extraction.test.ts`).

## Files

| File in `src/game/` | What it does | Step |
| --- | --- | --- |
| `resources.ts` | yearly limits in game units | 1 |
| `extraction.ts` | stage 4: capacity orders, building, extraction, wear | 2 |
| `use.ts` | use from stocks, fuel choice, supply share (called by Phase 5) | 3 |
| `carryover.ts` | start of stage 9: unsold surplus goes back to nature | 4 |
| `prices.ts` | end of stage 9: next turn's world prices | 5 |
| `trade.ts` | stage 8: orders, equal shares, transport, money | 6 |

## Open settings (`src/game/settings.ts`, start values approved by the owner, to test)

| Setting | Now | Section |
| --- | --- | --- |
| `resourceUnits` (real units per game unit) | farmland 1 ha; water 0.000001 km³ (1,000 m³ since Phase 5 step 1; 0.00001 before); fish 1 t; timber 10 m³; oil 0.0002 kb/d; gas 0.00001 bcm; coal 0.02 kt; iron ore 0.005 kt; copper 0.0001 kt; bauxite 0.002 kt; rare earths 0.01 t; lithium 0.005 t; uranium 0.01 t | 4.2, 53 |
| `capacityCostYears`, `capacityPayer` | 3 years of output at base price; `nobody` | 6, 7 |
| `capacityBuildTurns`, `capacityWear` | 1 turn; 5% a turn | 6, 7 |
| `extractionNeedsCapacity` | all except farmland and water | 53 |
| `stockCarryOver` | 0 years for all 13; goods bought are kept until the end of the next turn | 17 |
| `fuelAmounts` (units per unit of fuel) | coal, gas, oil 1; uranium 0.1; lithium 0.2 | 53 |
| `fuelChoiceOrder` | coal, gas, uranium, oil, lithium | 53 |
| `pricedResources` | all except farmland and water | 53 |
| `typicalPrice` | 1 × A for the median resource | 53 |
| `priceLimits` | 0.5 and 3 | 53 |
| `firstTurnDemandSupply` | 1 | 53 |
| `unburnedFuelSplit` | `worldLimits` | 53 |
| `transportCost` | 2% + 0.001% per km; neighbours 2%; landlocked +5% | 2 |
| `landlockedPays`, `transportMoneyTo` | `buyer`; `economy` | 2, 53 |
| `tradeMatching`, `shortOfMoney` | `equalShareNearest`; `cutAllEqually` | 50, 53 |
| `resaleAllowed`, `salesIncomeUsable` | true; `nextTurn` | 17 |

## What Phase 5 must decide

- Which sector gets resources and energy first when there is not enough for all.
- `typicalPrice`: at 1, the resources for 1,000 industry output cost about 1,660, more than the output itself.
- Who pays for extraction capacity, without charging a mine twice (capacity cost and section 6 mining capital).
- Early prices: a resource that is needed but not yet extracted costs 3× base until capacity exists.
- Farmland and fish units, against the food formula. Done in Phase 5 step 4: 1 ha and 1 t kept; food is now a 14th good.
- Where countries' first money comes from (section 7: taxes on turn-1 output), so that trade can start.
- How sales count in sector output and GDP without counting anything twice.

Left for later phases: offers at an own price, standing orders, sanctions, and research that lowers transport cost.
