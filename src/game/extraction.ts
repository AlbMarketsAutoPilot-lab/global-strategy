// Extraction capacity (Phase 4 step 2, sections 6, 7 and 53). Capacity is the number of game units of a resource a
// country can extract per year. It starts at 0 and is raised only by an order (player, AI or test), never above the
// yearly limit (resources.ts). Each order is carried out in full or refused in full with a reason; both are logged.
import type { GameState } from './state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';
import { yearlyLimit } from './resources.ts';
import type { Settings } from './settings.ts';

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

/** Money an order costs, rounded down to the money rounding unit. */
export function capacityOrderCost(state: GameState, amount: number): number {
  return roundDown(amount * state.settings.capacityCost, unitOf(state, 'money'));
}

/** Why an order must be refused, or '' if it may be carried out. */
export function capacityRefusal(state: GameState, c: CountryState, o: CapacityOrder): string {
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
  const cost = capacityOrderCost(state, o.amount);
  if (s.capacityPayer === 'country' && cost > c.money) return `not enough money: the order costs ${cost}, the country has ${c.money}`;
  return '';
}

/**
 * Carries out one country's capacity orders in the order given. Each is one logged calculation ("capacityOrder"):
 * done = the amount is being built and is ready settings.capacityBuildTurns turns later; refused = no change and the
 * reason in the entry's note. The cost is always logged; it is paid only if settings.capacityPayer is "country".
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
  const out: CapacityResult[] = [];
  for (const o of orders) {
    const reason = capacityRefusal(state, c, o);
    const known = isResource(o.resource);
    const inputs = {
      amount: Number.isFinite(o.amount) ? o.amount : 0,
      limit: known ? yearlyLimit(c, o.resource, s) : 0,
      capacity: known ? c.extractionCapacity[o.resource] : 0,
      beingBuilt: known ? capacityInBuild(c, o.resource) : 0,
      costPerUnit: s.capacityCost,
      buildTurns,
    };
    const what = `${String(o.resource)}, ${o.amount}`;
    if (reason !== '') {
      const e = calculate(state, { rule: 'capacityOrder', section: '7', subject: countryId, inputs,
        result: { ordered: 0, cost: 0, paid: 0, refused: 1 }, note: `refused: ${what}: ${reason}` });
      out.push({ order: o, done: false, reason, calcId: e.id });
      continue;
    }
    const cost = capacityOrderCost(state, o.amount);
    const paid = s.capacityPayer === 'country' ? cost : 0;
    const ready = String(state.turn + buildTurns);
    const e = calculate(state, { rule: 'capacityOrder', section: '7', subject: countryId, inputs,
      result: { ordered: o.amount, cost, paid, refused: 0 }, note: `done: ${what}`,
      moves: paid > 0 ? [{ from: `${countryId}.money`, to: 'outside.economy.money', amount: paid, reason: 'extraction capacity' }] : [],
      sets: [{ address: `${countryId}.capacityBuilds.${o.resource}.${ready}`, value: (c.capacityBuilds[o.resource][ready] ?? 0) + o.amount }] });
    out.push({ order: o, done: true, reason: '', calcId: e.id });
  }
  return out;
}
