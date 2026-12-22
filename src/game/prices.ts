// World prices (Phase 4 step 5, section 53). Base price = K ÷ world yearly limit; price = base × world demand ÷ world
// supply, between 0.5× and 3× base. Owner, 22 December 2026: prices are calculated at the end of stage 9 for the next
// turn, so they are known before decisions; turn 1 starts at base prices. Farmland and water have no price. Food uses the
// same formula (Phase 5 step 4); its base price is fixed: the agriculture output that gives one food unit.
import type { GameState } from './state.ts';
import { resourceKeys, type GoodKey, type ResourceKey, type WorldState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import { yearlyLimit } from './resources.ts';
import { fuelKeys } from './use.ts';

/** Money units per game unit, only for the resources that have a price, and food. */
export type Prices = Partial<Record<GoodKey, number>>;
export type Amounts = Record<ResourceKey, number>;

const zeros = (): Amounts => Object.fromEntries(resourceKeys.map((k) => [k, 0])) as Amounts;

/** The resources that have a world price, in the fixed resource order. */
export function pricedKeys(s: Settings): ResourceKey[] {
  return resourceKeys.filter((r) => s.pricedResources[r]);
}

/** Everything with a world price: the priced resources and food. */
export function pricedGoods(s: Settings): GoodKey[] {
  return [...pricedKeys(s), 'food'];
}

/** World yearly limit of each resource: the sum over all countries, in game units. */
export function worldLimits(w: WorldState): Amounts {
  const out = zeros();
  for (const c of w.countries) for (const r of resourceKeys) out[r] += yearlyLimit(c, r, w.settings);
  return out;
}

function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('pricedResources must name at least one resource');
  const v = [...values].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 === 1 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** Base prices, not rounded: K ÷ world limit, with K = typicalPrice × A × the median world limit of the priced
 *  resources, so the typical (median) resource costs typicalPrice × A. Food is not one of them: its base price is
 *  food.outputPerUnit (section 6: 250). */
export function basePrices(w: WorldState, limits: Amounts = worldLimits(w)): Prices {
  const s = w.settings;
  const typical: number = s.typicalPrice;
  if (!(Number.isFinite(typical) && typical > 0)) throw new Error(`typicalPrice must be above 0: ${typical}`);
  const keys = pricedKeys(s);
  const k = typical * s.productionConstantA * median(keys.map((r) => limits[r]));
  const out: Prices = {};
  for (const r of keys) {
    if (!(limits[r] > 0)) throw new Error(`${r} has no world yearly limit, so it cannot have a price`);
    out[r] = k / limits[r];
  }
  out.food = s.food.outputPerUnit;
  return out;
}

function startRatio(s: Settings): number {
  const n: number = s.firstTurnDemandSupply;
  if (!(Number.isFinite(n) && n >= 0)) throw new Error(`firstTurnDemandSupply must be a number, 0 or more: ${n}`);
  return n;
}

/** Demand ÷ supply kept between the price limits. Both 0 = firstTurnDemandSupply; only supply 0 = the highest. */
export function priceRatio(demand: number, supply: number, s: Settings): number {
  const lowest: number = s.priceLimits.lowest;
  const highest: number = s.priceLimits.highest;
  if (!(lowest > 0 && highest >= lowest && Number.isFinite(highest))) throw new Error(`Bad priceLimits: ${lowest} to ${highest}`);
  let ratio = startRatio(s);
  if (supply > 0) ratio = demand / supply;
  else if (demand > 0) ratio = highest;
  return Math.min(highest, Math.max(lowest, ratio));
}

/** To the nearest whole money unit, and never below one unit: nothing priced is free. */
function roundPrice(amount: number, s: Settings): number {
  const unit: number = s.roundingUnit.money;
  return Math.max(unit, Math.round(amount / unit) * unit);
}

/** Turn-1 prices: no demand or supply is known yet. */
export function startPrices(w: WorldState): Prices {
  const base = basePrices(w);
  const out: Prices = {};
  for (const r of pricedGoods(w.settings)) out[r] = roundPrice((base[r] as number) * priceRatio(0, 0, w.settings), w.settings);
  return out;
}

/**
 * World demand and supply of the current turn, read from the calculation log.
 * Demand = everything needed ("resourceUse"), shortfalls included; refused orders and purchases do not count. Fuel that
 * was burned counts for the resource burned; fuel needed but not burned is split over the fuels the country can use by
 * their world yearly limits, in fuel units.
 * Supply = what was extracted ("extraction"), before anything goes back to nature.
 * Food: demand = all the food people needed ("homeFood"); supply = the food grown ("foodGrown") and the fish caught. Fish:
 * demand = the fish eaten.
 */
export function demandAndSupply(state: GameState, limits: Amounts = worldLimits(state)): { demand: Record<GoodKey, number>; supply: Record<GoodKey, number> } {
  if (state.settings.unburnedFuelSplit !== 'worldLimits') throw new Error(`Unknown unburnedFuelSplit: ${String(state.settings.unburnedFuelSplit)}`);
  const demand: Record<GoodKey, number> = { ...zeros(), food: 0 };
  const supply: Record<GoodKey, number> = { ...zeros(), food: 0 };
  const foodPerFish = state.settings.resourceUnits.fishT * state.settings.food.perFishTonne;
  const perFuel = state.settings.fuelAmounts;
  const entries = state.calcLog.entries;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule === 'extraction') for (const r of resourceKeys) supply[r] += e.result[r] ?? 0;
    if (e.rule === 'foodGrown') supply.food += e.result.food;
    if (e.rule === 'homeFood') {
      demand.food += e.result.needed;
      demand.fishT += e.result.fishT;
    }
    if (e.rule !== 'resourceUse' || e.result.refused === 1) continue;
    for (const r of resourceKeys) demand[r] += e.inputs[`${r}Need`] ?? 0;
    // How much lithium gives a unit of fuel depends on the country's level.
    const per = (f: (typeof fuelKeys)[number]): number => (f === 'lithiumT' ? e.inputs.lithiumPerFuel ?? perFuel[f] : perFuel[f]);
    let left = e.inputs.fuelNeed ?? 0;
    if (left === 0) continue;
    for (const f of fuelKeys) {
      const burned = e.result[`${f}AsFuel`] ?? 0;
      demand[f] += burned;
      left -= burned / per(f);
    }
    if (left <= 0) continue; // whole units are rounded up, so slightly more than the need may be burned
    const usable = fuelKeys.filter((f) => f !== 'lithiumT' || e.inputs.renewableEnergy === 1);
    let world = 0;
    for (const f of usable) world += limits[f] / per(f);
    // The fuel units of f are left × (limit ÷ per) ÷ world; times per gives units of the resource.
    if (world > 0) for (const f of usable) demand[f] += (left * limits[f]) / world;
  }
  supply.food += supply.fishT * foodPerFish;
  return { demand, supply };
}

/**
 * The end of stage 9: next turn's world prices from this turn's demand and supply. One logged calculation for the world
 * ("resourcePrices") with demand, supply, base price and ratio of each priced resource.
 */
export function priceStage(state: GameState): void {
  const s = state.settings;
  const limits = worldLimits(state);
  const base = basePrices(state, limits);
  const { demand, supply } = demandAndSupply(state, limits);
  const inputs: Record<string, number> = {};
  const result: Record<string, number> = {};
  const sets: { address: string; value: number }[] = [];
  for (const r of pricedGoods(s)) {
    const b = base[r] as number;
    const ratio = priceRatio(demand[r], supply[r], s);
    const price = roundPrice(b * ratio, s);
    inputs[`${r}Demand`] = demand[r];
    inputs[`${r}Supply`] = supply[r];
    inputs[`${r}Base`] = b;
    result[`${r}Ratio`] = ratio;
    result[r] = price;
    sets.push({ address: `world.prices.${r}`, value: price });
  }
  calculate(state, { rule: 'resourcePrices', section: '53', subject: 'world', inputs, result, note: `prices for turn ${state.turn + 1}`, sets });
}
