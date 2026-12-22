# Phase 5 — Economy: summary (step 9)

Phase 5 lets a country grow from GDP 0:
- 9 sectors with workers, capital, resources and energy; jobs and unemployment;
- food: farming, fish, a world food market and shortages;
- GDP without double counting, taxes and a national budget;
- public investment by order, private investment by rule, 5% wear;
- demand limits for tourism, trade, finance and the part of services made by capital.

Orders come only from tests until players and the AI exist. Checked by `npm test`: 298 tests, all passing on 22 December
2026; 73 of them are in the Phase 5 test files. `npm run typecheck` is clean.

## Acceptance test (Part XIII)

The Part XIII test is "A country starting at GDP 0 develops by valid rules". It is checked in `tests/phase5.test.ts`: 20 turns
with seed 12345, the real stages and settings, and one development plan for all 140 countries.

| Check | Result |
| --- | --- |
| 20 turns played twice with one seed | identical |
| Growth from GDP 0 | all 140 countries have a higher GDP on turn 20 than on turn 1 |
| Output | never without workers and inputs; never above the section 6 formula, mine capacity or a demand limit |
| Investment | never above the money available, public or private; capital grows by exactly what was paid |
| GDP | mining and farming count only what was used or sold; resold goods add nothing; resource sales are not taxed again |
| Orders | 45,685 orders of the plan accepted; 301 impossible orders of 16 kinds refused, each with a logged reason and no change |
| Money, stocks, workers | never below 0, checked after each of 245,975 moves |
| Totals and log | the total of each kind is unchanged; every move comes from one of 146,610 logged calculations |

The checks can fail: ten rules broken on purpose in a temporary copy were all caught.

## The development plan (`tests/dev-plan.ts`, not a game rule)

Each turn: (1) at most 25% of the budget for mines to sell, only with enough miners and energy; (2) tourism, trade and finance up
to their limits; (3) factories, 60% industry and 40% manufacturing; (4) the rest for services, farm machines and more mines. Steps 2
and 3 are bought as a package with the power plants (need + 5%), own mines and purchases they need, and never with more new jobs
than people who can move. A country without fuel or metals buys them one turn ahead, and builds no more factories of a kind after a
turn in which less than 60% of an order was filled.

Billions, without orders → with the plan:

| | Turn 1 | Turn 5 | Turn 10 | Turn 20 |
| --- | --- | --- | --- | --- |
| World GDP | 4,127 → 4,127 | 5,250 → 7,196 | 5,502 → 7,885 | 5,704 → 8,294 |
| World capital, without mines | 444 → 1,056 | 1,101 → 5,235 | 1,363 → 6,831 | 2,033 → 10,197 |
| World budget reserve | 825 → 14 | 4,620 → 1,081 | 9,991 → 7,907 | 21,206 → 23,412 |
| World unemployment | 0% → 0% | 0% → 1.7% | 0% → 0.01% | 0% → 0.01% |

| Turn 20 | GDP on turn 1 | GDP | Capital | Budget reserve | Unemployment |
| --- | --- | --- | --- | --- | --- |
| Brazil | 108 | 157 → 222 | 44 → 327 | 547 → 726 | 0% → 0.03% |
| Japan | 63 | 65 → 97 | 3 → 75 | 266 → 235 | 0% → 0% |
| Egypt | 59 | 57 → 96 | 0.3 → 46 | 235 → 210 | 0% → 0% |
| Australia | 14 | 31 → 36 | 42 → 48 | 104 → 79 | 0% → 0% |

World results move by about 2% when a single country acts differently, so smaller differences mean little.

## What the runs show

- **Who grows.** Without orders 136 countries grow, 10 of them by less than 5%; Egypt, Gulf States, Jordan and Oman do not. They have
  little water, so little goods output, so tiny demand limits, while their workforce falls 1%. With the plan every country grows by 50%
  or more, because factories raise those limits.
- **Unemployment** is always 0 without orders, because services take everyone. With the plan it peaks at 3.5% on turn 4 (Tunisia 12%),
  while machines replace farmers.
- **Idle power plant workers.** With the plan about 86 million (2.3% of the workforce) are not needed on turn 20, but count as employed.
  Changed in Phase 6 step 1: they now count as unemployed. With the plan, turn 20 then has 1.1% unemployment and a world GDP of 8,362 billion.
  Since Phase 6 step 2 government staff make no GDP: turn 20 has 5,555 billion without orders and 8,008 with the plan.
- **Private money.** 74% is unused over 20 turns without orders, 32% with the plan.
- **Hunger.** With the plan 23 countries miss 1 to 2% of their food on turn 20; the cause is not established.

## Files

| File in `src/game/` | What it does | Step |
| --- | --- | --- |
| `formula.ts`, `production.ts` | the section 6 formula; what every sector makes in stage 4 | 1–3 |
| `mining.ts`, `jobs.ts` | miners and mine output; jobs and unemployment | 3 |
| `farming.ts`, `food.ts`, `foodmarket.ts` | farm limits and farmers; meals and shortage; food trade | 1, 4 |
| `gdp.ts`, `budget.ts` | GDP in stage 9; taxes in stage 2 | 5, 6 |
| `investment.ts` | capital wear, public and private investment | 7 |
| `demand.ts`, `tourism.ts` | demand limits; tourist fees and infrastructure | 8 |

## Open settings (`src/game/settings.ts`, start values approved by the owner, to test)

| Setting | Now | Section |
| --- | --- | --- |
| `productionConstantA`, `skillProductivity` | 1,000; ×1, ×2, ×3 | 6, 7 |
| `capitalBoostMax`, `scienceLevelsToDouble`, `roboticsLevelsToDouble` | 2; 10; 10 | 6 |
| `startAllocation`, `unassignedWorkers`, `placementOrder` | `feedThenServices`; `autoPlace`; farming, sectors with free jobs, services | 8 |
| `sectorNeeds` | the section 53 table, services no energy, 0.3 industry products for manufacturing | 53 |
| `food` | 1 per person; 250 output per unit; 10 per hectare; 1 per tonne of fish; farming for export | 6, 53 |
| `typicalPrice`, `capacityPayer` (changed in Phase 5) | 0.1; `country` | 53, 7 |
| `taxRate` | 20% | 12 |
| `capitalWear`, `infrastructureWear` | 5%; 5% | 6, 11 |
| `privateInvestment` | 15%; margin 1%; energy reserve 10% | 6 |
| `demandLimits` | trade 20%, finance 10%, tourism 10%, services from capital 50% of goods output | 6 |
| `cultureFactor`, `tourism` | 0.5 to 3; fees 5% to the budget, 5% to infrastructure | 6, 11 |

Values that look wrong (proposals only, nothing changed):
- **Iron, rare earths and lithium** are too scarce: on turn 20 the world needs 136%, 136% and 117% of their yearly limits. Doubling the
  three limits gives a world GDP of 8,874 instead of 8,294 billion.
- **`fuelChoiceOrder`**: coal need is 95% of its limit, oil and uranium 54%. Taking the cheapest fuel first may be better; not tested.

## What Phase 6 must decide

- What the budget pays for: the reserve reaches almost 3 years of world GDP, because only investment costs money. Judge `taxRate` after that.
- Whether power plant workers beyond the energy needed count as unemployed (recommended: yes, as in tourism, trade and finance).
- Whether services need a limit once unemployment lowers happiness (recommended: not before; on turn 1, 27 countries have more than
  60% of their workers in services).
- Who gives orders in a real game before the AI exists; without them most private money stays unused.
- The scarce metals and the fuel order above.
- Education costs, services per person, budget efficiency and the infrastructure budget, left out of Phase 5.
