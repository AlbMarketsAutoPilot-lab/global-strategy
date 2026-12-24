// Extraction capacity (Phase 4 step 2, sections 6, 7 and 53). Capacity is the number of game units of a resource a
// country can extract per year. It starts at 0 and is raised only by an order (player, AI or test), never above the
// yearly limit (resources.ts). Each order is carried out in full or refused in full with a reason; both are logged.
// How much of the capacity really runs depends on the mine workers and on energy: mining.ts and production.ts (Phase 5
// step 3).
import type { GameState } from './state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';
import { basePrices, type Prices } from './prices.ts';
import { yearlyLimit } from './resources.ts';
import type { Settings } from './settings.ts';
import { roundUp } from './use.ts';
import { wearRate } from './effects.ts';
import { economyMoney } from './satellites.ts';

/** One order: build `amount` more units of yearly capacity for one resource. */
export interface CapacityOrder {
  resource: ResourceKey;
  amount: number;
}

/** What happened to one order. */
export interface CapacityResult {
  order: CapacityOrder;
  done: boolean;
  /** Why it was refused; empty when done. */
  reason: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

function isResource(x: unknown): x is ResourceKey {
  return typeof x === 'string' && (resourceKeys as readonly string[]).includes(x);
}

function needsCapacity(s: Settings, r: ResourceKey): boolean {
  return s.extractionNeedsCapacity[r];
}

/** Capacity ordered but not working yet. */
export function capacityInBuild(c: CountryState, r: ResourceKey): number {
  let n = 0;
  for (const v of Object.values(c.capacityBuilds[r])) n += v;
  return n;
}

/** Capacity that works this turn once finished builds are added, at most the yearly limit. */
export function capacityThisTurn(state: GameState, c: CountryState, r: ResourceKey): number {
  let n = c.extractionCapacity[r];
  for (const t of Object.keys(c.capacityBuilds[r])) if (Number(t) <= state.turn) n += c.capacityBuilds[r][t];
  return Math.min(n, yearlyLimit(c, r, state.settings));
}

/** Money per unit of capacity, not rounded: settings.capacityCostYears × the resource's base price (not the current
 *  price, so the cost does not change from turn to turn). */
export function capacityUnitCost(s: Settings, r: ResourceKey, base: Prices): number {
  const years: number = s.capacityCostYears;
  if (!(Number.isFinite(years) && years >= 0)) throw new Error(`capacityCostYears must be a number, 0 or more: ${years}`);
  const price = base[r];
  if (price === undefined) throw new Error(`${r} needs capacity, so it needs a price (pricedResources)`);
  return years * price;
}

/** Money an order costs, rounded down to the money rounding unit. */
export function capacityOrderCost(state: GameState, r: ResourceKey, amount: number, base: Prices = basePrices(state)): number {
  return roundDown(amount * capacityUnitCost(state.settings, r, base), unitOf(state, 'money'));
}

/** What the economy department pays for an order: the cost ÷ budget efficiency, rounded up. The part above the cost is lost. */
export function capacityOrderPrice(state: GameState, c: CountryState, cost: number): number {
  return cost === 0 ? 0 : roundUp(cost / c.budgetEfficiency, unitOf(state, 'money'));
}

/** Why an order must be refused, or '' if it may be carried out. */
export function capacityRefusal(state: GameState, c: CountryState, o: CapacityOrder, base: Prices = basePrices(state)): string {
  const s = state.settings;
  if (!isResource(o.resource)) return `unknown resource: ${String(o.resource)}`;
  const unit = unitOf(state, o.resource);
  if (!Number.isSafeInteger(o.amount) || o.amount <= 0 || o.amount % unit !== 0) {
    return `amount must be more than 0 and a whole multiple of ${unit}: ${o.amount}`;
  }
  if (!needsCapacity(s, o.resource)) return `${o.resource} needs no extraction capacity`;
  const limit = yearlyLimit(c, o.resource, s);
  if (limit === 0) return `the country has no ${o.resource}`;
  const mayOrder = Math.max(0, limit - c.extractionCapacity[o.resource] - capacityInBuild(c, o.resource));
  if (o.amount > mayOrder) {
    return `over the yearly limit: ${o.amount} asked, at most ${mayOrder} more may be ordered (limit ${limit}, capacity ${c.extractionCapacity[o.resource]}, being built ${capacityInBuild(c, o.resource)})`;
  }
  const price = capacityOrderPrice(state, c, capacityOrderCost(state, o.resource, o.amount, base));
  if (s.capacityPayer === 'country' && price > economyMoney(state, c)) return `not enough money: the order costs ${price}, the economy department has ${economyMoney(state, c)}`;
  return '';
}

/**
 * Carries out one country's capacity orders in the order given. Each is one logged calculation ("capacityOrder"):
 * done = the amount is being built and is ready settings.capacityBuildTurns turns later; refused = no change and the
 * reason in the entry's note. The cost is always logged; it is paid only if settings.capacityPayer is "country",
 * by the economy department, with what budget efficiency loses on top (departments.ts).
 */
export function orderCapacity(state: GameState, countryId: string, orders: readonly CapacityOrder[]): CapacityResult[] {
  let found: CountryState | null = null;
  for (const x of state.countries) if (x.data.id === countryId) found = x;
  if (found === null) throw new Error(`Unknown country: ${countryId}`);
  const c = found;
  const s = state.settings;
  const buildTurns: number = s.capacityBuildTurns;
  if (!Number.isSafeInteger(buildTurns) || buildTurns < 1) throw new Error(`capacityBuildTurns must be a whole number, 1 or more: ${buildTurns}`);
  if (s.capacityPayer !== 'nobody' && s.capacityPayer !== 'country') throw new Error(`Unknown capacityPayer: ${String(s.capacityPayer)}`);
  const base = basePrices(state); // the same for every order
  const out: CapacityResult[] = [];
  for (const o of orders) {
    const reason = capacityRefusal(state, c, o, base);
    const known = isResource(o.resource);
    const inputs = {
      amount: Number.isFinite(o.amount) ? o.amount : 0,
      limit: known ? yearlyLimit(c, o.resource, s) : 0,
      capacity: known ? c.extractionCapacity[o.resource] : 0,
      beingBuilt: known ? capacityInBuild(c, o.resource) : 0,
      costPerUnit: known && needsCapacity(s, o.resource) ? capacityUnitCost(s, o.resource, base) : 0,
      buildTurns,
      ...(s.capacityPayer === 'country' ? { efficiency: c.budgetEfficiency } : {}),
    };
    const what = `${String(o.resource)}, ${o.amount}`;
    if (reason !== '') {
      const e = calculate(state, { rule: 'capacityOrder', section: '7', subject: countryId, inputs,
        result: { ordered: 0, cost: 0, paid: 0, lost: 0, refused: 1 }, note: `refused: ${what}: ${reason}` });
      out.push({ order: o, done: false, reason, calcId: e.id });
      continue;
    }
    const cost = capacityOrderCost(state, o.resource, o.amount, base);
    const paid = s.capacityPayer === 'country' ? capacityOrderPrice(state, c, cost) : 0;
    const lost = paid > cost ? paid - cost : 0;
    const to = 'outside.economy.money';
    const ready = String(state.turn + buildTurns);
    const e = calculate(state, { rule: 'capacityOrder', section: '7', subject: countryId, inputs,
      result: { ordered: o.amount, cost, paid, lost, refused: 0 }, note: `done: ${what}`,
      moves: [
        ...(paid > 0 ? [{ from: `${countryId}.money`, to, amount: paid - lost, reason: 'extraction capacity', department: 'economy' as const }] : []),
        ...(lost > 0 ? [{ from: `${countryId}.money`, to, amount: lost, reason: 'lost to budget efficiency', department: 'economy' as const }] : [])],
      sets: [{ address: `${countryId}.capacityBuilds.${o.resource}.${ready}`, value: (c.capacityBuilds[o.resource][ready] ?? 0) + o.amount }] });
    out.push({ order: o, done: true, reason: '', calcId: e.id });
  }
  return out;
}

/** Adds capacity whose ready turn has come (rule "capacityReady"). If the limit has fallen since the order, capacity
 *  still stops at the limit. */
function finishBuilds(state: GameState, c: CountryState): void {
  const id = c.data.id;
  const inputs: Record<string, number> = {};
  const result: Record<string, number> = {};
  const sets: { address: string; value: number }[] = [];
  for (const r of resourceKeys) {
    let due = 0;
    for (const t of Object.keys(c.capacityBuilds[r])) {
      if (Number(t) > state.turn) continue;
      due += c.capacityBuilds[r][t];
      sets.push({ address: `${id}.capacityBuilds.${r}.${t}`, value: 0 });
    }
    if (due === 0) continue;
    const room = Math.max(0, yearlyLimit(c, r, state.settings) - c.extractionCapacity[r]);
    const added = Math.min(due, room);
    inputs[r] = due;
    result[r] = added;
    if (added > 0) sets.push({ address: `${id}.extractionCapacity.${r}`, value: c.extractionCapacity[r] + added });
  }
  if (sets.length > 0) calculate(state, { rule: 'capacityReady', section: '7', subject: id, inputs, result, sets });
}

/** What a country extracts of one resource this turn: the smaller of capacity and yearly limit; the whole limit if
 *  the resource needs no capacity. Rounded down to the resource rounding unit. */
export function extractionAmount(state: GameState, c: CountryState, r: ResourceKey): number {
  const limit = yearlyLimit(c, r, state.settings);
  const can = needsCapacity(state.settings, r) ? Math.min(c.extractionCapacity[r], limit) : limit;
  return roundDown(can, unitOf(state, r));
}

/** Moves this turn's extraction of the named resources from nature to the country's stocks: `share` (0 to 1) of
 *  extractionAmount, rounded down. One logged calculation, one move per resource. Returns the units extracted. */
export function extract(state: GameState, c: CountryState, keys: readonly ResourceKey[], share: number): Partial<Record<ResourceKey, number>> {
  if (!(share >= 0 && share <= 1)) throw new Error(`Extraction share must be between 0 and 1: ${share}`);
  const id = c.data.id;
  const inputs: Record<string, number> = {};
  const result: Record<string, number> = {};
  const moves: { from: string; to: string; amount: number; reason: string }[] = [];
  for (const r of keys) {
    const amount = roundDown(extractionAmount(state, c, r) * share, unitOf(state, r));
    if (amount === 0) continue;
    inputs[`${r}Limit`] = yearlyLimit(c, r, state.settings);
    if (needsCapacity(state.settings, r)) inputs[`${r}Capacity`] = c.extractionCapacity[r];
    result[r] = amount;
    moves.push({ from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'extraction' });
  }
  if (moves.length > 0) {
    if (share < 1) inputs.share = share;
    calculate(state, { rule: 'extraction', section: '53', subject: id, inputs, result, moves });
  }
  return result;
}

/** The resources that are extracted without capacity or workers (settings.extractionNeedsCapacity false), and those
 *  that need a mine. Fish and timber count as mines (owner, 22 December 2026). */
export function freeKeys(s: Settings): ResourceKey[] {
  return resourceKeys.filter((r) => !needsCapacity(s, r));
}
export function minedKeys(s: Settings): ResourceKey[] {
  return resourceKeys.filter((r) => needsCapacity(s, r));
}

/** Working capacity loses settings.capacityWear, less with Materials science, to the nearest whole unit (rule "capacityWear"). */
function wear(state: GameState, c: CountryState): void {
  const id = c.data.id;
  const full: number = state.settings.capacityWear;
  if (!(full >= 0 && full <= 1)) throw new Error(`capacityWear must be between 0 and 1: ${full}`);
  const rate = wearRate(c, full, state.settings);
  const inputs: Record<string, number> = { wearRate: rate };
  const result: Record<string, number> = {};
  const sets: { address: string; value: number }[] = [];
  for (const r of resourceKeys) {
    const have = c.extractionCapacity[r];
    const lost = Math.round(have * rate);
    if (lost === 0) continue;
    inputs[r] = have;
    result[r] = lost;
    sets.push({ address: `${id}.extractionCapacity.${r}`, value: have - lost });
  }
  if (sets.length > 0) calculate(state, { rule: 'capacityWear', section: '6', subject: id, inputs, result, sets });
}

/** Capacity orders for each country; none until players and the AI exist. */
export type CapacityOrdersOf = (countryId: string) => readonly CapacityOrder[];
const noOrders: CapacityOrdersOf = () => [];

/**
 * The extraction part of stage 4 (section 41), country by country: finished capacity is added, farmland and water are
 * made available, `runMines` extracts the rest (and, in the game, runs the whole economy: production.ts), capacity
 * wears, then new orders are taken. Orders come last so a country can renew the capacity it has just lost and stay at
 * its limit. Returns what happened to each order.
 */
export function extractionStage(state: GameState, runMines: (c: CountryState) => void, ordersOf: CapacityOrdersOf = noOrders): CapacityResult[] {
  const all: CapacityResult[] = [];
  const free = freeKeys(state.settings);
  for (const c of state.countries) {
    finishBuilds(state, c);
    extract(state, c, free, 1);
    runMines(c);
    wear(state, c);
    const orders = ordersOf(c.data.id);
    if (orders.length > 0) for (const r of orderCapacity(state, c.data.id, orders)) all.push(r);
  }
  return all;
}
