# Working rules for this repository (set by the owner)

Read this file at the start of every session. It is kept short on purpose.

## 1. Targets

- **Zero cost.** Like KAJ, the project spends no money: free tools, free hosting, public data, public repository. Never propose a paid service, plan or API.
- **Save as many tokens as possible.** The owner has a limited number of tokens on a Claude Pro plan. Every proposal for a step must include **token-saving suggestions**, for example:
  - which effort level to use (medium by default, high only for risky logic) and when to switch back;
  - whether to start a new session for the step;
  - which master-concept sections to read (see section 5), never the whole file;
  - generate data with scripts and report short summaries, never paste large data or logs into the chat;
  - small, focused tasks, one task per session where possible.

## 2. One step at a time

- When the owner has to do something (run a command, click in GitHub, open a page), give exactly **one step**, with the exact command or action and what the owner should expect to see.
- Stop after that step. Continue only when the owner says **done**. Check the output before the next step.
- If the owner asks about a step, answer only about that step.
- Never give generic commands or placeholders. If a detail is missing, ask for it first.

## 3. No decision without the owner's approval

- Never take an action or decision without the owner's explicit approval: code, data, sources, configuration, branches, files.
- First explain the problem, the evidence, the proposal, its cost and risk; act only after approval and only within it.
- No code until the owner approves the plan for that step.
- If something was done without approval, say so plainly and offer to undo it.

## 4. Verify, never guess

- Verify in the code, the project documents or what the owner pasted. If something cannot be verified, say so plainly.
- Missing data values are listed for the owner, never guessed.
- Keep answers short, concrete and in plain language. Make technical recommendations yourself, then ask for approval.

## 5. Project documents

- `docs/master-concept.md`: the master concept. Since 17 December 2026 this repository file is the only master; the old online doc is no longer used. About 94 KB: **open only the sections a step needs** (search for the heading).
- Sections by topic: data and map = 2, 4, 4.2, 53; roadmap = Part XIII; open gaps = Part XIV; decisions = Part XV.
- The KAJ repository (`albmarketsautopilot-lab/kaj-game`) is read-only reference. Never change anything in it. Its map files: `src/maps/map100.ts`, `docs/map100.md`, `scripts/map-shapes.ts`.

## 6. Phase 1 — World data (approved plan)

Sources: World Bank WDI (CC BY 4.0), Natural Earth (public domain), EIA (public domain), USGS Mineral Commodity Summaries 2026 (public domain); year 2024. Uranium: owner-supplied 33-country table, limit = cumulative production ÷ 50 (section 4.2). Kosovo: population from the World Bank, farmland 189,131 ha, coal 8.07 million tonnes, forest 4,810 km². Timber factor: 100 m³ per km² of forest per year (`src/game/settings.ts`). Licence questions are closed by the owner.

| Step | Task | Doc sections | Status |
|---|---|---|---|
| 1 | New repository and starting files | 4.1, Part XIII | Done |
| 2 | Map rebuild to 140 countries; land neighbours from shared borders, checked by the owner | 4, 4.2 | Done |
| 3 | Country-code table for the 178 real countries | 4.2 | Done |
| 4 | Download sources, recorded in `data/sources.json` | 4.2 | Done |
| 5 | Per-country table in real units; missing values listed for the owner | 4.2, 53 | Done |
| 6 | Merge to 140 countries (sums, coastal if any member is, population-weighted centres) | 4.2 | Done |
| 7 | Distances and sea neighbours (coastal, nearest coasts within 800 km, owner's added and dropped pairs) | 2, 44 | Done |
| 8 | Final checks and a one-page summary (`docs/phase1-summary.md`) | Part XIII | Done |
| 9 | Turn-1 world state from the data file and the fixed starting values; open values as clearly marked settings (added by the owner, 17 December 2026) | 2, 7, 8, Part XIII | Done |

Update this table when a step is done.

## 6b. Phase 2 — Simulation foundation (approved plan, 17 December 2026)

Acceptance test (Part XIII): turns advance with no unexplained changes. Open values become clearly marked settings, never guessed.

| Step | Task | Doc sections | Open values (settings) | Status |
|---|---|---|---|---|
| 1 | Game state: game record (seed, turn), country state (money, stocks, debt), alliance record (empty at start); `src/game/state.ts` | 2, 20, 24, 25, 41 | — | Done |
| 2 | Seeded random numbers: fixed generator, seed stored in the state, one stream per purpose; same seed gives the same game | 39, 42.6, 53.1 | how the start seed is chosen (`settings.startSeed`, OPEN) | Done |
| 3 | Accounting and rounding: every change of money, resource, worker or debt is a recorded move (from, to, amount, reason); totals must balance; `src/game/ledger.ts` | 42.3 | rounding unit for money and resources: 1 (owner, 17 December 2026) | Done |
| 4 | Calculation log: each change records rule, inputs and result; `src/game/calclog.ts` | 41 (item 9), 42.5 | — | Done |
| 5 | Turn engine: `nextTurn(state)` runs the 9 stages of section 41 in order (stages empty until Phase 3+); `src/game/turn.ts` | 41 | final stage order (`settings.turnStageOrder`, OPEN) | Done |
| 6 | Yearly report per country, built from the log, explaining every significant change; `src/game/report.ts` | 41 (items 1, 9), 42.5 | "significant change" threshold (`settings.significantChange`, OPEN; 0 = every change shown) | Done |
| 7 | Acceptance check: 20 turns twice with one seed are identical; every change logged; totals balance; `docs/phase2-summary.md` | Part XIII | — | Done |

Update this table when a step is done.

## 6c. Phase 3 — Population and workforce (approved plan, 17 December 2026)

Acceptance test (Part XIII): no country allocates more people than it has. Open values become clearly marked settings, never guessed. Fixed by the owner (17 December 2026): new workers join as unskilled; people are rounded to the nearest whole person (as in the section 8 example). Inputs from later phases stay neutral until then: happiness H = 0 (Phase 6), food factor = 1 (Phase 4), health level = 0 (Phase 7). Employment (Phase 5) and education spending (Phase 6) are left out.

| Step | Task | Doc sections | Open values (settings) | Status |
|---|---|---|---|---|
| 1 | Births, deaths, ageing in `src/game/population.ts` (stage 4), all from start-of-turn values, every change logged; test reproduces the section 8 example table | 8, 41, 42 | `birthRate` 2.6%, `deathRates` 0.5/0.3/6%, `ageingShares` 1/15 and 1/45 (OPEN, to test) | Done |
| 2 | Workforce follows working age (× `workforceShare`); new workers join as unskilled; deaths and retirement taken from each skill level in proportion; ledger moves via `outside.population` | 8, 42.3 | `workforceShare` (OPEN) | | Done |
| 3 | Migration and brain drain: emigration at H < 0 (skilled twice their share); world emigrants split in whole people to countries with H > +20 by (H − 20) × population; nobody created or lost | 8, 42.3 | `emigrationDivisor` 2,000 (OPEN); `emigrantsWithNoDestination` when no country has H > +20 (OPEN, not in the concept; owner, 17 December 2026: `stayHome` until decided); brain drain: skilled and expert ×2 (owner); workers in transit pass through `outside.migration.workers` (owner) | Done |
| 4 | Workforce allocation in `src/game/workforce.ts` (stage 3): each skill level to industry, agriculture, services, military, administration, research, teaching; only allowed jobs per level; never more than a level has; at most 20% of a sector moves per turn; over-allocation refused with a reason | 8, 41 | `startAllocation` (OPEN; owner: `allUnassigned` until decided); `sectorMoveLimit` 0.20 (OPEN, to test); `moveLimitAppliesToUnassigned` (OPEN; owner: false until decided, so unassigned workers are placed freely). Worker accounts are `<country>.workers.<level>.<place>`; leavers leave every place in proportion, joiners arrive unassigned (owner) | Done |
| 5 | Education: skilled course (4 turns) and expert course (6 turns), 1 teacher per 20 students; students and teachers leave the workforce; graduates tracked by year group | 8 | `courses` skilled 4 turns, expert 6 turns, 20 students per teacher (OPEN, to test); enrolment 0 until a player or AI chooses; students who die, retire or emigrate leave in proportion and their year groups shrink (owner, option 1a); `expertsTeachSkilledCourse` false (OPEN; owner); cost charged from Phase 6. Students have their own place `<country>.workers.<level>.students` (owner); year groups `<country>.education.<course>.<turn enrolled>`; stage 3 runs graduation, then allocation, then enrolment, sharing the 20% limit | Done |
| 6 | Acceptance check: 20 turns twice with one seed identical; no country, level or sector over-allocated; over-allocation refused; population change = births − deaths ± migration; world migration nets to 0; `docs/phase3-summary.md` | Part XIII | — | Done |

Update this table when a step is done.

## 6d. Phase 4 — Resources (approved plan, 17 December 2026)

Acceptance test (Part XIII): no extracting, using or selling what a country does not have. Open values become clearly marked settings, never guessed. The data file is still in real units (`docs/phase1-summary.md`); game units are set in step 1. Energy as a sector output, food production and trade, sector needs and sales in GDP wait for Phase 5; until then needs come from test orders.

| Step | Task | Doc sections | Open values (settings) | Status |
|---|---|---|---|---|
| 1 | Game units and yearly limits: one conversion per resource from real units to game units; each country's yearly limit per resource = its real data in game units (timber = `timberM3`, uranium as in the data file, fish only if coastal); nothing extracted yet | 4.2, 53 | `resourceUnits`: real units per game unit for each of the 13 (OPEN, not in the concept; owner, 22 December 2026: start values approved, to test; farmland and fish to be checked against the food formula in Phase 5). Limits are calculated when needed by `yearlyLimits` in `src/game/resources.ts`, not stored | Done |
| 2 | Extraction capacity: raised only by an order (player, AI or test), never above the yearly limit; each turn (stage 4) extraction = smaller of capacity and limit, moved `nature` → country stock, every move logged; orders over the limit refused with a reason | 6, 7, 53 | All OPEN, not in the concept; owner, 22 December 2026: start values approved, to test. capacity cost: replaced in step 5 by `capacityCostYears`; `capacityPayer` `nobody` until Phase 5 (cost only logged; `country` = budget → `outside.economy`); `capacityBuildTurns` 1; `capacityWear` 5% a turn; `extractionNeedsCapacity` false for farmland and water, true for the other 11. In `src/game/extraction.ts`, stage 4 before population: finish builds, extract, wear, new orders. Capacity being built is `<country>.capacityBuilds.<resource>.<turn ready>`. Farmland and water pile up in stocks until step 4 decides; Phase 5 must not charge a mine twice (section 6 mining capital) | Done |
| 3 | Use: `useResources(state, country, needs, reason)` in `src/game/use.ts` takes from stocks only what is there; returns the supply share (production formula "Supply") and logs every use and any shortfall; energy fuel = oil, gas or coal, or uranium ×0.1, or lithium ×0.2 with Renewable energy | 6, 53 | `fuelChoiceOrder` coal, gas, uranium, oil, lithium (OPEN, not in the concept; owner, 22 December 2026: start value approved, to test); `fuelAmounts` (OPEN, to test). Owner, 22 December 2026: used resources go to `outside.use`; fractions round up once per resource per call; share = the lowest of all needs, and all uses are scaled to it; an order may give its own fuel order; the caller says whether the country has Renewable energy (default no). Direct needs come before fuel. Not run by `nextTurn` until Phase 5, which must decide which sector is served first | Done |
| 4 | Stocks at the end of a turn: what was not used or sold goes back to `outside.nature` (section 17: "Unsold surplus is not stored"); goods bought this turn are kept until the end of the next turn; every loss logged; `src/game/carryover.ts`, start of stage 9 | 17, 53 | `stockCarryOver` per resource, in years of the yearly limit: 0 for all 13, `null` = no cap (OPEN, to test; owner, 22 December 2026: section 17 wins over "reserves" in Part XIII). Kept = bought this turn + the cap, rounded down. Farmland and water should stay 0. Step 5: price supply must count extraction before these returns, or prices could hardly fall below base. Step 6: trade must run after use and before stage 9 | Done |
| 5 | Prices: base price = K ÷ world yearly limit; price = base × last turn's world demand ÷ supply, between 0.5× and 3× base; known before decisions; `src/game/prices.ts`, end of stage 9, for the next turn, kept in `state.prices` (turn 1 = base prices) | 53 | All OPEN, to test; owner, 22 December 2026: start values approved. `pricedResources` all except farmland and water; `typicalPrice` 1 × A at the median world limit of the priced resources (bauxite), which sets K; `priceLimits` 0.5 and 3; `firstTurnDemandSupply` 1, also when demand and supply are both 0 (only supply 0 = 3×, only demand 0 = 0.5×); `unburnedFuelSplit` `worldLimits`; `capacityCostYears` 3 × base price per unit of capacity (replaces the flat 1,000). Demand = all needs in the log, shortfalls included, no refused orders or purchases; supply = extraction before returns to nature. Phase 5 must review `typicalPrice`: at 1, the inputs of 1,000 industry output cost about 1,660; and early prices sit at 3× until capacity exists | Done |
| 6 | Trade: only surplus after home use is sold; buyer pays price + transport and cannot pay more than it has; alliance members pay no transport; when demand exceeds supply every buyer gets the same share; resources and money move country to country through the ledger; `src/game/trade.ts`, stage 8 | 2, 17, 50, 53 | Owner, 22 December 2026: start values approved, to test. `transportCost` from section 2 (2% + 0.001% per km, neighbours 2%, landlocked +5%; replaces `transportCostPerKm`); `landlockedPays` `buyer`; `tradeMatching` `equalShareNearest` (allies first, then equal shares on the world market, then lowest transport cost first); `transportMoneyTo` `economy`; `resaleAllowed` true; `shortOfMoney` `cutAllEqually`; `salesIncomeUsable` `nextTurn` (all OPEN). All stock left after use is on offer; orders are at world price and only from tests until players and the AI exist. Purchases count as neither demand nor supply. Countries have no money until Phase 5, so real games have no trade before then. Left for later: offers at an own price, standing orders, sanctions, research that lowers transport cost | Done |
| 7 | Acceptance check: 20 turns twice with one seed identical; no stock below 0; no extraction above capacity or limit, no use above holdings, no sale above surplus; impossible orders refused with a logged reason; totals balance; `docs/phase4-summary.md` | Part XIII | — (all OPEN values stay as set in steps 1–6; what Phase 5 must decide is listed in the summary) | Done |

Update this table when a step is done.

## 6e. Phase 5 — Economy (approved plan, 22 December 2026)

Acceptance test (Part XIII): a country starting at GDP 0 develops by valid rules. Open values become clearly marked settings, never guessed. All start values below are approved by the owner (22 December 2026) as OPEN, to test; ★ = not in the concept.

Where the concept contradicts itself, the owner approved: services need no energy (section 6 wins over section 53; tourism, trade and finance need 0.2); skilled ×2 and expert ×3 count in every sector (the section 6 example wins over section 8 "wasted"); the production formula's output is the value added, so inputs are not subtracted; turn 1 is taxed on labour-only GDP and turn 2 on turn-1 GDP (section 11); resource sales go to the national budget and count in GDP, but are not taxed again.

Left for Phase 6: choosing the tax rate, departments, budget efficiency (100% until then), education costs, services per person, happiness, infrastructure budget. No orders exist in a real game until players and the AI, so new sectors are built only by test orders.

| Step | Task | Doc sections | Open values (settings) | Status |
|---|---|---|---|---|
| 1 | Sectors and turn-1 output: capital per sector; output from labour only; test reproduces the section 6 turn-1 example (5.11 billion) | 6, 7, 8 (workforce) | ★ 13 workplaces instead of 7: the 9 sectors + military, administration, research, teaching. ★ Unskilled may work in all sectors except manufacturing and finance (and in the military). ★ `startAllocation`: enough farmers to feed the people, up to the land, water and labour limits; the rest in services (`feedThenServices`; farmers are all unskilled; `src/game/farming.ts`). ★ `unassignedWorkers` `autoPlace`: after the stage 3 orders, unassigned workers go to farming up to the farmers wanted, then services (owner, 22 December 2026). Mining has no capital number (its capital is the extraction capacity). Output in `src/game/production.ts`, stage 4 before population, kept in `country.output`; GDP stays 0 until step 5 | Done |
| 2 | Production formula: A × workers × capital boost × science boost × supply; test reproduces the section 6 industry example (1.32 billion) | 6 | Science boost ×1 until Phase 7. ★ Jobs count people, not effective workers. ★ If jobs are short, the highest skill works first. `formulaOutput`, `jobsFromCapital` and `employed` in `src/game/production.ts`; `capitalBoostMax` 2, `scienceLevelsToDouble` 10, `roboticsLevelsToDouble` 10 (OPEN, to test). The stage runs the formula for agriculture and services only (supply 1); step 3 connects the other sectors, their jobs and supply | Done |
| 3 | Sector needs through `useResources`, energy as a sector output, mining, jobs limited by capital, unemployment. Order: fuel mines, energy, other mines, industry, manufacturing, the rest | 6, 7, 53 | Owner, 22 December 2026: approved, to test. Files: `formula.ts`, `mining.ts`, `jobs.ts`, `production.ts` (`economyStage` runs extraction and production together, before population). `sectorNeeds` from section 53. Each sector's possible output comes first (workers, capital, materials; other mines in full), then the energy need, then one energy share for every sector; full needs still count as demand. ★ Mine output = units extracted × base price; mine capital = capacity × `capacityCostYears` × base price, not stored (one cost, one 5% wear). ★ Mine jobs = only the workers needed to run in full (about 0.36 per 1,000 of output), not section 6's capital ÷ A. ★ Too few miners: all mines run at the same share. ★ Fuel mines burn their own fuel. ★ Energy is not stored or traded, and only what is needed is made. ★ Manufacturing needs 0.3 industry products per 1,000 output, from the same country and turn; not stored or traded. ★ Fish and timber are mines like the others (miners, capacity, energy). ★ `typicalPrice` 0.1 (moved here from step 5). ★ Unemployed = unassigned + workers beyond their sector's jobs; rate = share of the workforce without students (`unemployed`, `unemploymentRate`; happiness uses it in Phase 6). ★ No limit on services workers (section 6 stands; a 60% limit would leave 29 countries with unemployment on turn 1). ★ `placementOrder`: new workers go to farming up to the farmers wanted, then free jobs in mining, energy, industry, manufacturing, tourism, trade, finance (highest skill first), then services; the player's own list waits for player orders | Done |
| 4 | Food: production from farmland, water, fish and workers; need 1 per person; shortage; price and trade | 6, 8, 53 | Owner, 22 December 2026: approved, to test. Files: `farming.ts`, `food.ts`, `foodmarket.ts`. 10 food per hectare; 1 food per tonne of fish; water unit 1,000 m³; base price 250. ★ Farm output = the smallest of farmers, land and water; farmers beyond land or water are unemployed. ★ Fish is eaten first and stays mining output only; no fish is caught without capacity orders. ★ Farmers wanted counts farm capital and last turn's eaten fish, not imports. ★ Countries with spare land and water also farm for export (`food.farmForExport`); new workers go there after free jobs in other sectors, before services. ★ Food is its own stock (`goodKeys` = 13 resources + food), never kept to the next turn. ★ The people buy missing food automatically in stage 8, never the budget; the money goes to the seller's farmers, not its budget, so it is only logged (`foodTrade`: paid, transport). ★ Until steps 5 and 6 they can spend this turn's total output (`peopleMoney` in `foodmarket.ts`). ★ A shortage affects births and deaths next turn; turn 1 neutral. Known: without orders, 1 to 2% of the world's food is missing from about turn 5 (at most about 10% in one country), because only new workers are placed automatically | Done |
| 5 | GDP as the sum of value added, calculated in stage 9 after trade; nothing counted twice | 6, 53 | Owner, 22 December 2026: approved. In `src/game/gdp.ts`, right after unsold goods go back to nature and before new prices. The 7 other sectors count their output in full. Mining and food: counted = units made − units returned to nature; units sold at the price paid without transport, the rest at base price (the log rule `gdp` shows each sector). Fish counts only in mining. ★ Fuel that mines burn themselves is home use. ★ Bought goods are used and sold before the country's own. ★ Resold goods add nothing to GDP. The part from own resource sales is kept in `country.resourceSales` | Done |
| 6 | Taxes and national budget: tax rate × last turn's GDP, reserve, first money on turn 1 | 7, 11, 12 | Owner, 22 December 2026: approved. In `src/game/budget.ts`, stage 2. `taxRate` 20% (OPEN, to test). ★ Tax = rate × (last turn's GDP − `resourceSales`), because the budget already has those sales. ★ Turn 1: labour-only GDP = A × all effective workers. ★ `country.peopleMoney` = what is left after tax, fixed in stage 2; the people buy imported food with it (a value, not an account; food spending is only in the log, so step 7 must subtract it before private investment). Known: without orders world GDP falls 4.6% in 20 turns (fewer workers) and the reserve only grows (16.2 trillion by turn 20); imported food takes up to 62% of after-tax money (Egypt), so tax above about 50% would leave it short of food | Done |
| 7 | Investment: public by order; private 15% of (GDP − taxes), by sector output; capital wear 5% | 6, 7 | Owner, 22 December 2026: approved, to test. In `src/game/investment.ts`; 1 money = 1 capital, working from the next turn. Stage 4 after production: wear, capacity orders, then public orders (`capacityPayer` `country`); mines only take capacity orders and keep their own wear. Stage 9 after GDP: private = 15% × `peopleMoney`, less if imported food leaves less, split by value added. ★ A sector gets only what it can use (`privateInvestment`: `margin` 1%, `energyReserve` 10%): farming up to land and water and only if its food is sold; mines only resources mined and sold, up to their limit, with miners and energy; nothing where materials or energy are short. The rest goes to the other sectors; what nobody can use stays with the people and is not saved. Private money never starts a new sector. Without this rule about 13% of the world was unemployed by turn 10. Also fixed: `wholeUnits` in `ledger.ts` rounded amounts above about 500 million to the nearest unit instead of down | Done |
| 8 | Tourism, trade, finance and demand limits | 6 | Owner, 22 December 2026: approved, to test. Files: `demand.ts`, `tourism.ts`. ★ `demandLimits`, as a share of last turn's goods output (agriculture, mining, energy, industry, manufacturing; last turn's, because this turn's depends on the energy these sectors use): trade 20%, finance 10%, tourism 10% × culture factor; services: only the part added by capital is limited, to 50%. ★ Culture factor (0.5 to 3) ×1 while all culture is 0; it changes the limit, not the output. At the limit output stops; only the workers needed have jobs, the others are unemployed until an order moves them; no new workers or private money go there; services workers always keep their jobs. Stage 9 after GDP: tourist fees 5% to the budget (usable next turn, on top of the normal tax, not taxed themselves) and 5% to infrastructure, which wears 5% (Phase 6 adds the budget part). Known, without orders: world GDP 4,127 → 5,704 billion in 20 turns, nobody unemployed or short of food, but about three quarters of private money unused, because only public orders start new sectors; water-poor Egypt does not grow. The energy sector still employs all its workers when less energy is needed, so an order plan that overbuilds power plants lowers GDP | Done |
| 9 | Acceptance check: 20 turns twice with one seed identical; countries grow from GDP 0; no output without workers and inputs; totals balance; `docs/phase5-summary.md` | Part XIII | ★ One simple development plan, the same for all countries, only in the tests. In `tests/dev-plan.ts`. World GDP on turn 20: 5,704 billion without orders, 8,294 with the plan; all 140 countries grow. Unemployment without orders is always 0; proposals (idle power plant workers, scarce metals, fuel order) and what Phase 6 must decide are in the summary | Done |

Sessions: A = steps 1 and 2 (medium effort); B = 3 (high); C = 4 (high); D = 5 (high) and 6 (medium); E = 7 and 8 (medium; done); F = 9 (medium; done).

Update this table when a step is done.

## 6f. Phase 6 — Government, taxes, happiness (approved plan, 22 December 2026)

Acceptance test (Part XIII): every unit of spending is accounted for and explained. Open values become clearly marked settings, never guessed. All start values below are approved by the owner (22 December 2026) as OPEN, to test; ★ = not in the concept.

Where the concept contradicts itself or gives no value, the owner approved: the departments are those of section 11, not section 9; science, defence, culture, diplomacy and spying are refused until their phase exists; government staff and students make no GDP (turn-1 GDP falls about 8%); ★ happiness is calculated at the end of stage 9 and acts next turn (section 41 says stage 4, but food and GDP are known later); ★ income per person = GDP per person; ★ world average = world total ÷ world population, and the score is 0 when it is 0; revolt thresholds come from section 46, not "below zero"; the AI Technocracy numbers of section 46 count. Security is +20 and culture 0 for every country until later phases.

| Step | Task | Doc sections | Open values (settings) | Status |
|---|---|---|---|---|
| 1 | Power plant workers beyond the energy needed count as unemployed, as in tourism, trade and finance; no new workers are placed there | 6, 8 | ★ the rule itself. Trial with the test plan: world unemployment on turn 20 goes from 0.01% to 2.4%; nothing changes without orders | |
| 2 | Government staff and budget efficiency: administration, and a 14th workplace `health` ★ | 8, 11 | 1 skilled administrator per 100 people; 1 skilled health or teaching worker per 200; ★ staff placed from turn 1; efficiency 80% + 20% × staff ÷ needed, at most 100% | |
| 3 | Departments: the available money (reserve included) is split by standing shares; every payment names its department and none spends more than its share; what is lost to efficiency is logged | 9, 10, 11 | ★ shares: economy 40%, health 25%, infrastructure 20%, education 15%; the rest, and what is not spent, is reserve. Economy pays sectors, mines and purchases; ★ purchases are not reduced by efficiency. Without orders the economy share is not spent | |
| 4 | Education costs and default enrolment | 8, 11 | 30% (skilled) and 60% (expert) of last turn's GDP per worker, per student and turn; ★ students already enrolled are paid first; ★ at most 2% of the workforce enrols per turn; ★ unpaid students go back to work, newest first | |
| 5 | Services per person (health + education money × efficiency × staffing) and the infrastructure budget ÷ geography cost multiplier | 2, 11 | — | |
| 6 | Systems of government (highest tax rate, productivity, services efficiency, freedom, revolt threshold) and a tax rate per country | 12, 46 | ★ every country starts as `Monarchy` (no economic bonus or penalty) until players and the AI choose; tax stays 20%. The ±2 points rule of section 37 waits for the AI: in the trial it lowered GDP and caused revolts. Rules for research, military and war, and "My own system", wait for later phases | |
| 7 | Happiness: the nine inputs and weights of section 13, calculated and logged, no effects yet | 13 | weights as in section 13; ★ a food shortage caps happiness at 0 only from 1% | |
| 8 | Effects: births, migration, revolts | 8, 13, 46 | ★ revolt damage (half of H) applied once, as workers on strike: output falls, and tax follows. No direct effect on investment. The dark age after a revolt (section 52) waits for a later phase | |
| 9 | Acceptance check: 20 turns twice with one seed identical; income = spending + change in reserve; every payment has a department, a purpose and a log entry; services, infrastructure and happiness match formulas written separately in the test; migration nets to 0; a forced revolt starts, does its damage and ends by the rules; impossible orders refused with a reason; `docs/phase6-summary.md` | Part XIII | Check the iron, rare earth and lithium limits again | |

Also approved: no limit on services workers; the iron, rare earth and lithium limits and `fuelChoiceOrder` stay unchanged (in the trial, doubling the limits gave +1.5% GDP, and gas, oil or uranium first gave less than coal first). Until the AI exists (Phase 13), a game without orders starts no new sectors; `tests/dev-plan.ts` can become the base of the economy minister. Each step updates `tests/dev-plan.ts` where needed (economy money only, costs with efficiency, staff and teachers left in place, idle power workers moved out), so that the Phase 5 test keeps passing. The trial was a simplified throwaway copy with one seed: differences under about 2% mean little.

Sessions: A = steps 1 and 2 (medium effort); B = 3 (high); C = 4 and 5 (medium); D = 6 (medium) and 7 (high); E = 8 (high); F = 9 (medium).

Update this table when a step is done.

## 7. Technical setup

TypeScript run directly by Node 22.18 or newer (no build step), tests with `node --test`, same style as KAJ. Downloaded source files go in `data/raw/` (not committed).
