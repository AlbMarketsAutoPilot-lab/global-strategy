// Production (Phase 5, sections 6, 7 and 53): what every economic sector makes in stage 4, with the formula of
// formula.ts. Services always have jobs and run at supply 1. Farming needs farmland and water; its output becomes food
// (step 4). The other sectors need capital for jobs, resources from the country's stocks, and energy. Workers in the military,
// administration, health, research and teaching, students and unassigned workers produce nothing. Science levels act through
// effects.ts. Output is what a sector made; GDP (gdp.ts, stage 9) counts of mining and farming only what was used or sold.
//
// How needs are known before output (owner, 22 December 2026, Phase 5 step 3):
// 1. fuel mines run on their own fuel, lithium mines too in a country with Renewable energy;
// 2. each sector's possible output = what its workers, capital and materials allow, with the other mines running in
//    full; the energy need is calculated from that;
// 3. the energy sector makes only what is needed (energy is not stored or traded) and burns no lithium that research and
//    manufacturing need this turn;
// 4. energy share = energy made ÷ energy needed, the same for every sector;
// 5. other mines, the metals of research (metals.ts), the new power of the forces (forces.ts), industry, manufacturing (industry products of the same country and turn), then tourism, trade, finance.
// In a revolt a strike closes the same share of every sector (revolts.ts): output, energy and materials fall by it. So does every wave lost in a war (Phase 12 step 4).
// The materials a sector gets are always enough for the energy it gets, so nothing is used for goods that are not made.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { allianceTradeBonus } from './alliance-terms.ts';
import { calculate } from './calclog.ts';
import { economicSectorKeys, roundDown, unitOf, type EconomicSectorKey } from './ledger.ts';
import { extract, extractionStage, minedKeys, type CapacityOrdersOf, type CapacityResult } from './extraction.ts';
import { effective, formulaOutput, jobsFromCapital, sectorWorkers } from './formula.ts';
import { demandLimits, isLimited, type DemandLimits } from './demand.ts';
import { countUnemployed, employedIn, possibleOutput, powerWorkersNeeded, withPlace } from './jobs.ts';
import { PER, planEnergy, stockNeeds } from './energy.ts';
import { eatAtHome } from './food.ts';
import { capitalSectors, fuelMinesOf, isFuelMine, mineCapital, minersNeeded, mineValue, staffShare, type CapitalSector } from './mining.ts';
import { buildForces } from './forces.ts';
import { buildSatellites } from './satellites.ts';
import { researchClaim, useMetals } from './metals.ts';
import { basePrices, type Prices } from './prices.ts';
import { fightingShare } from './uprising-terms.ts';
import { atWork, occupiedShare, strikeShare } from './revolts.ts';
import { productivity } from './systems.ts';
import { boostsOf, foodPerHectare, lithiumPerFuel, materialsPerOutput, roboticsIn } from './effects.ts';
import { takeSupplies } from './supplies.ts';
import { roundUp, useResources, type Needs } from './use.ts';

/** Uses the farmland and water that this much agriculture output needs and grows its food (section 6). Returns the
 *  share that land and water allow; farmers beyond that have no job, so it is below 1 only by rounding. */
function farm(state: GameState, c: CountryState, can: number): number {
  if (can === 0) return 1;
  const s = state.settings;
  const id = c.data.id;
  const normal = can / c.harvest; // after atomic bombs the same land, water and work give less food
  const land = normal / (s.food.outputPerUnit * foodPerHectare(c, s) * s.resourceUnits.farmlandHa);
  const share = useResources(state, id, { ...stockNeeds(s.sectorNeeds.agriculture, normal), farmlandHa: land }, 'agriculture').share;
  const output = roundDown(can * share, unitOf(state, 'money'));
  const food = roundDown(output / s.food.outputPerUnit, unitOf(state, 'food'));
  if (food > 0) {
    calculate(state, { rule: 'foodGrown', section: '6', subject: id, inputs: { agricultureOutput: output, outputPerUnit: s.food.outputPerUnit },
      result: { food }, moves: [{ from: 'outside.nature.food', to: `${id}.stocks.food`, amount: food, reason: 'food grown' }] });
  }
  return share;
}

/** Runs one country's economy for the turn and returns the energy units it needed. One logged "production" calculation, after those of the extraction and use it causes. */
export function produce(state: GameState, c: CountryState, base: Prices, limits: DemandLimits = demandLimits(state, c)): number {
  const s = state.settings;
  const id = c.data.id;
  const unit = unitOf(state, 'money');
  const needs = s.sectorNeeds;
  const work = atWork(state, c);
  const inputs: Record<string, number> = { constantA: s.productionConstantA, productivity: productivity(c, s) };
  if (strikeShare(c, s) > 0) inputs.strike = strikeShare(c, s);
  if (occupiedShare(state, c) > 0) inputs.occupied = occupiedShare(state, c);
  if (fightingShare(state, c) > 0) inputs.uprising = fightingShare(state, c);
  if (c.harvest !== 1) inputs.harvest = c.harvest;
  if (c.qualityOfLife !== 1) inputs.qualityOfLife = c.qualityOfLife;
  // Science, in the log only where it counts.
  for (const k of economicSectorKeys) {
    const level = boostsOf(c, s, k).scienceLevel;
    if (level > 0) inputs[`${k}Science`] = level;
  }
  if (roboticsIn(c, 'industry') > 0) inputs.robotics = roboticsIn(c, 'industry');
  if (c.civilBenefit > 0) inputs.civilSatellites = c.civilBenefit;
  if (foodPerHectare(c, s) !== s.food.perHectare) inputs.foodPerHectare = foodPerHectare(c, s);
  for (const k of ['industry', 'manufacturing'] as const) if (materialsPerOutput(c, k, s) !== 1) inputs[`${k}MaterialsPerOutput`] = materialsPerOutput(c, k, s);
  const output = Object.fromEntries(economicSectorKeys.map((k) => [k, 0])) as Record<EconomicSectorKey, number>;

  for (const k of ['agriculture', 'services'] as const) {
    const w = effective(employedIn(state, c, k, base, limits, 0), s);
    const can = work * formulaOutput({ effective: w, capital: c.capital[k], ...boostsOf(c, s, k), supply: 1 }, s);
    inputs[`${k}EffectiveWorkers`] = w;
    inputs[`${k}Capital`] = c.capital[k];
    if (k === 'agriculture') output[k] = roundDown(can * farm(state, c, can), unit);
    else {
      const labour = work * formulaOutput({ effective: w, capital: 0, ...boostsOf(c, s, k), supply: 1 }, s);
      inputs.servicesCapitalLimit = limits.servicesCapital;
      output[k] = roundDown(Math.min(can, labour + work * limits.servicesCapital), unit);
    }
  }

  // What each sector could make with all its supplies.
  const possible = {} as Record<CapitalSector, number>;
  for (const k of capitalSectors) {
    const people = sectorWorkers(c, k);
    const jobs = jobsFromCapital(c.capital[k], roboticsIn(c, k), s);
    const placed = withPlace(state, c, k, people, limits);
    const w = effective(placed, s);
    possible[k] = possibleOutput(state, c, k, placed, limits);
    if (jobs === 0 && people.unskilled + people.skilled + people.expert === 0) continue;
    inputs[`${k}EffectiveWorkers`] = w;
    inputs[`${k}Capital`] = c.capital[k];
    inputs[`${k}Jobs`] = jobs;
    if (isLimited(k)) inputs[`${k}Limit`] = limits[k];
    if (k === 'trade' && allianceTradeBonus(state, id) > 0) inputs.tradeAllianceBonus = allianceTradeBonus(state, id);
  }
  const value = mineValue(state, c, base);
  let staffed = 0;
  if (value > 0) {
    const needed = minersNeeded(value, boostsOf(c, s, 'mining'), s);
    const w = effective(employedIn(state, c, 'mining', base, limits, 0), s);
    staffed = staffShare(value, w, boostsOf(c, s, 'mining'), s);
    inputs.miningEffectiveWorkers = w;
    inputs.miningWorkersNeeded = needed;
    inputs.miningCapital = mineCapital(value, s);
    inputs.miningStaffShare = staffed;
    staffed *= work;
  }

  // 1. Fuel mines, on their own fuel.
  let mined = 0;
  const own: Needs = {};
  if (staffed > 0) {
    const dug = extract(state, c, fuelMinesOf(c), staffed);
    for (const f of fuelMinesOf(c)) {
      const n = dug[f] ?? 0;
      if (n === 0) continue;
      const worth = n * (base[f] as number);
      mined += worth;
      own[f] = Math.min(n, ((needs.mining.energy * worth) / PER) * (f === 'lithiumT' ? lithiumPerFuel(c, s) : s.fuelAmounts[f]));
    }
    if (Object.keys(own).length > 0) useResources(state, id, own, 'fuel mines');
  }

  // 2. The energy needed: other mines in full, and each sector as far as its materials allow.
  const { needed: energyNeeded, industryNeeds, manufacturingNeeds, industryCan, manufacturingCan, productsNeeded, forForces } = planEnergy(state, c, base, possible, staffed, true);
  const otherMines = minedKeys(s).filter((r) => !isFuelMine(r, c));

  // 3 and 4. The energy sector makes at most what is needed; everyone gets the same share.
  let energyShare = 1;
  if (energyNeeded > 0) {
    const planned = Math.min(possible.energy / PER, energyNeeded);
    let made = 0;
    const keepLithium = researchClaim(state, c, 'lithiumT') + roundUp((manufacturingNeeds.lithiumT ?? 0) * manufacturingCan, unitOf(state, 'lithiumT'));
    const keepOil = forForces.oilKbd ?? 0;
    const keepUranium = forForces.uraniumTu ?? 0;
    if (planned > 0) made = planned * useResources(state, id, { fuel: needs.energy.fuel * planned }, 'energy', { keepLithium, ...(keepOil > 0 ? { keepOil } : {}), ...(keepUranium > 0 ? { keepUranium } : {}) }).share;
    output.energy = roundDown(made * PER, unit);
    energyShare = Math.min(1, made / energyNeeded);
    inputs.energyNeeded = energyNeeded;
    inputs.energyShare = energyShare;
    inputs.energyPossible = possible.energy;
    if (c.capital.energy > 0) inputs.energyWorkersNeeded = powerWorkersNeeded(state, c, energyNeeded, s);
  }

  // 5. Other mines, industry, manufacturing, then the rest.
  if (staffed > 0) {
    const dug = extract(state, c, otherMines, staffed * energyShare);
    for (const r of otherMines) mined += (dug[r] ?? 0) * (base[r] as number);
  }
  output.mining = roundDown(mined, unit);
  useMetals(state, c);
  buildSatellites(state, c);
  buildSatellites(state, c, 'civil');
  buildSatellites(state, c, 'atomic');
  buildForces(state, c);
  takeSupplies(state, c);
  if (possible.industry > 0) {
    const supply = useResources(state, id, industryNeeds, 'industry', { atMost: energyShare * industryCan }).share;
    inputs.industrySupply = supply;
    output.industry = roundDown(possible.industry * supply, unit);
  }
  if (possible.manufacturing > 0) {
    let atMost = energyShare * manufacturingCan;
    if (productsNeeded > 0) atMost = Math.min(atMost, output.industry / PER / productsNeeded);
    const supply = useResources(state, id, manufacturingNeeds, 'manufacturing', { atMost }).share;
    inputs.industryProductsNeeded = productsNeeded;
    inputs.manufacturingSupply = supply;
    output.manufacturing = roundDown(possible.manufacturing * supply, unit);
  }
  for (const k of ['tourism', 'trade', 'finance'] as const) output[k] = roundDown(possible[k] * energyShare, unit);

  const result: Record<string, number> = {};
  const sets: { address: string; value: number }[] = [];
  let total = 0;
  for (const k of economicSectorKeys) {
    if (output[k] > 0 || k === 'agriculture' || k === 'services') result[k] = output[k];
    total += output[k];
    if (output[k] !== c.output[k]) sets.push({ address: `${id}.output.${k}`, value: output[k] });
  }
  result.total = total;
  if (1 - work !== c.strike) sets.push({ address: `${id}.strike`, value: 1 - work });
  calculate(state, { rule: 'production', section: '6', subject: id, inputs, result, sets });
  return energyNeeded;
}

/** Stage 4 before population changes, so that the workers of the start of the turn produce: country by country,
 *  finished capacity, extraction and production, the meal at home, the count of the unemployed, capacity wear, then new capacity orders. */
export function economyStage(state: GameState, ordersOf?: CapacityOrdersOf): CapacityResult[] {
  const base = basePrices(state); // the same for every country
  return extractionStage(state, (c) => {
    const limits = demandLimits(state, c); // from last turn's output, before produce replaces it
    const energy = produce(state, c, base, limits);
    eatAtHome(state, c);
    countUnemployed(state, c, base, limits, energy);
  }, ordersOf);
}
