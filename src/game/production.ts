// Production (Phase 5, sections 6, 7 and 53): what every economic sector makes in stage 4, with the formula of
// formula.ts. Services always have jobs and run at supply 1. Farming needs farmland and water; its output becomes food
// (step 4). The other sectors need capital for jobs, resources from the country's stocks, and energy. Workers in the military,
// administration, research and teaching, students and unassigned workers produce nothing. Science and robotics levels
// stay 0 until Phase 7. Output is what a sector made; GDP (gdp.ts, stage 9) counts of mining and farming only what was used or sold.
//
// How needs are known before output (owner, 22 December 2026, Phase 5 step 3):
// 1. fuel mines run on their own fuel;
// 2. each sector's possible output = what its workers, capital and materials allow, with the other mines running in
//    full; the energy need is calculated from that;
// 3. the energy sector makes only what is needed (energy is not stored or traded);
// 4. energy share = energy made ÷ energy needed, the same for every sector;
// 5. other mines, industry, manufacturing (industry products of the same country and turn), then tourism, trade, finance.
// The materials a sector gets are always enough for the energy it gets, so nothing is used for goods that are not made.
import type { GameState } from './state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { economicSectorKeys, roundDown, unitOf, type EconomicSectorKey } from './ledger.ts';
import { extract, extractionAmount, extractionStage, minedKeys, type CapacityOrdersOf, type CapacityResult } from './extraction.ts';
import { effective, formulaOutput, jobsFromCapital, sectorWorkers } from './formula.ts';
import { demandLimits, isLimited, type DemandLimits } from './demand.ts';
import { capitalSectors, countUnemployed, employedIn, type CapitalSector } from './jobs.ts';
import { eatAtHome } from './food.ts';
import { fuelMines, isFuelMine, mineCapital, minersNeeded, mineValue, staffShare } from './mining.ts';
import { basePrices, type Prices } from './prices.ts';
import { useResources, type Needs } from './use.ts';

/** Needs are given per this much output (section 53), and one unit of energy or industry products is this much output. */
const PER = 1000;

/** A sector's needs from the stocks for this much output; energy and industry products are not resources. */
function stockNeeds(perOutput: Readonly<Partial<Record<string, number>>>, output: number): Needs {
  const out: Needs = {};
  for (const r of resourceKeys) if (perOutput[r] !== undefined) out[r] = ((perOutput[r] as number) * output) / PER;
  return out;
}

/** Uses the farmland and water that this much agriculture output needs and grows its food (section 6). Returns the
 *  share that land and water allow; farmers beyond that have no job, so it is below 1 only by rounding. */
function farm(state: GameState, c: CountryState, can: number): number {
  if (can === 0) return 1;
  const s = state.settings;
  const id = c.data.id;
  const land = can / (s.food.outputPerUnit * s.food.perHectare * s.resourceUnits.farmlandHa);
  const share = useResources(state, id, { ...stockNeeds(s.sectorNeeds.agriculture, can), farmlandHa: land }, 'agriculture').share;
  const output = roundDown(can * share, unitOf(state, 'money'));
  const food = roundDown(output / s.food.outputPerUnit, unitOf(state, 'food'));
  if (food > 0) {
    calculate(state, { rule: 'foodGrown', section: '6', subject: id, inputs: { agricultureOutput: output, outputPerUnit: s.food.outputPerUnit },
      result: { food }, moves: [{ from: 'outside.nature.food', to: `${id}.stocks.food`, amount: food, reason: 'food grown' }] });
  }
  return share;
}

/** Runs one country's economy for the turn. One logged "production" calculation, after those of the extraction and use it causes. */
export function produce(state: GameState, c: CountryState, base: Prices, limits: DemandLimits = demandLimits(state, c)): void {
  const s = state.settings;
  const id = c.data.id;
  const unit = unitOf(state, 'money');
  const needs = s.sectorNeeds;
  const inputs: Record<string, number> = { constantA: s.productionConstantA };
  const output = Object.fromEntries(economicSectorKeys.map((k) => [k, 0])) as Record<EconomicSectorKey, number>;

  for (const k of ['agriculture', 'services'] as const) {
    const w = effective(employedIn(state, c, k, base, limits), s);
    const can = formulaOutput({ effective: w, capital: c.capital[k], scienceLevel: 0, supply: 1 }, s);
    inputs[`${k}EffectiveWorkers`] = w;
    inputs[`${k}Capital`] = c.capital[k];
    if (k === 'agriculture') output[k] = roundDown(can * farm(state, c, can), unit);
    else {
      const labour = formulaOutput({ effective: w, capital: 0, scienceLevel: 0, supply: 1 }, s);
      inputs.servicesCapitalLimit = limits.servicesCapital;
      output[k] = roundDown(Math.min(can, labour + limits.servicesCapital), unit);
    }
  }

  // What each sector could make with all its supplies.
  const possible = {} as Record<CapitalSector, number>;
  for (const k of capitalSectors) {
    const people = sectorWorkers(c, k);
    const jobs = jobsFromCapital(c.capital[k], 0, s);
    const w = effective(employedIn(state, c, k, base, limits), s);
    possible[k] = formulaOutput({ effective: w, capital: c.capital[k], scienceLevel: 0, supply: 1 }, s);
    if (isLimited(k)) possible[k] = Math.min(possible[k], limits[k]);
    if (jobs === 0 && people.unskilled + people.skilled + people.expert === 0) continue;
    inputs[`${k}EffectiveWorkers`] = w;
    inputs[`${k}Capital`] = c.capital[k];
    inputs[`${k}Jobs`] = jobs;
    if (isLimited(k)) inputs[`${k}Limit`] = limits[k];
  }
  const value = mineValue(state, c, base);
  let staffed = 0;
  if (value > 0) {
    const needed = minersNeeded(value, 0, s);
    const w = effective(employedIn(state, c, 'mining', base), s);
    staffed = staffShare(value, w, 0, s);
    inputs.miningEffectiveWorkers = w;
    inputs.miningWorkersNeeded = needed;
    inputs.miningCapital = mineCapital(value, s);
    inputs.miningStaffShare = staffed;
  }

  // 1. Fuel mines, on their own fuel.
  let mined = 0;
  const own: Needs = {};
  if (staffed > 0) {
    const dug = extract(state, c, fuelMines, staffed);
    for (const f of fuelMines) {
      const n = dug[f] ?? 0;
      if (n === 0) continue;
      const worth = n * (base[f] as number);
      mined += worth;
      own[f] = Math.min(n, ((needs.mining.energy * worth) / PER) * s.fuelAmounts[f]);
    }
    if (Object.keys(own).length > 0) useResources(state, id, own, 'fuel mines');
  }

  // 2. The energy needed: other mines in full, and each sector as far as its materials allow.
  const otherMines = minedKeys(s).filter((r) => !isFuelMine(r));
  const coming = {} as Partial<Record<ResourceKey, number>>;
  let otherWorth = 0;
  for (const r of otherMines) {
    const n = roundDown(extractionAmount(state, c, r) * staffed, unitOf(state, r));
    coming[r] = n;
    if (n > 0) otherWorth += n * (base[r] as number);
  }
  const materialShare = (n: Needs): number => {
    let share = 1;
    for (const r of resourceKeys) {
      const need = n[r] ?? 0;
      if (need > 0) share = Math.min(share, (c.stocks[r] + (coming[r] ?? 0)) / need);
    }
    return share;
  };
  const industryNeeds = stockNeeds(needs.industry, possible.industry);
  const manufacturingNeeds = stockNeeds(needs.manufacturing, possible.manufacturing);
  const industryCan = materialShare(industryNeeds);
  const productsNeeded = (needs.manufacturing.industryProducts * possible.manufacturing) / PER;
  let manufacturingCan = materialShare(manufacturingNeeds);
  if (productsNeeded > 0) manufacturingCan = Math.min(manufacturingCan, (possible.industry * industryCan) / PER / productsNeeded);
  let energyNeeded = needs.mining.energy * otherWorth + needs.industry.energy * possible.industry * industryCan
    + needs.manufacturing.energy * possible.manufacturing * manufacturingCan;
  for (const k of ['tourism', 'trade', 'finance'] as const) energyNeeded += needs[k].energy * possible[k];
  energyNeeded /= PER;

  // 3 and 4. The energy sector makes at most what is needed; everyone gets the same share.
  let energyShare = 1;
  if (energyNeeded > 0) {
    const planned = Math.min(possible.energy / PER, energyNeeded);
    let made = 0;
    if (planned > 0) made = planned * useResources(state, id, { fuel: needs.energy.fuel * planned }, 'energy').share;
    output.energy = roundDown(made * PER, unit);
    energyShare = Math.min(1, made / energyNeeded);
    inputs.energyNeeded = energyNeeded;
    inputs.energyShare = energyShare;
    inputs.energyPossible = possible.energy;
  }

  // 5. Other mines, industry, manufacturing, then the rest.
  if (staffed > 0) {
    const dug = extract(state, c, otherMines, staffed * energyShare);
    for (const r of otherMines) mined += (dug[r] ?? 0) * (base[r] as number);
  }
  output.mining = roundDown(mined, unit);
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
  calculate(state, { rule: 'production', section: '6', subject: id, inputs, result, sets });
}

/** Stage 4 before population changes, so that the workers of the start of the turn produce: country by country,
 *  finished capacity, extraction and production, the meal at home, the count of the unemployed, capacity wear, then new capacity orders. */
export function economyStage(state: GameState, ordersOf?: CapacityOrdersOf): CapacityResult[] {
  const base = basePrices(state); // the same for every country
  return extractionStage(state, (c) => {
    const limits = demandLimits(state, c); // from last turn's output, before produce replaces it
    produce(state, c, base, limits);
    eatAtHome(state, c);
    countUnemployed(state, c, base, limits);
  }, ordersOf);
}
