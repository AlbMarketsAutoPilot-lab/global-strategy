// Use of resources (Phase 4 step 3, sections 6 and 53). A country uses only what its stocks hold. The supply share is
// the "Supply" part of the production formula (section 6): the share of what was needed that could be supplied, at
// most 1. Owner, 22 December 2026: the share is the lowest of all the needs, and every need is scaled to it, so
// nothing is used for output that is not produced. The sectors' needs come from production.ts (Phase 5 step 3).
import type { GameState } from './state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';
import { hasRenewables, lithiumPerFuel } from './effects.ts';

/** The resources that can be burned as energy fuel (section 53). */
export const fuelKeys = ['coalKt', 'gasBcm', 'uraniumTu', 'oilKbd', 'lithiumT'] as const;
export type FuelKey = (typeof fuelKeys)[number];

/** What is needed, in game units; fractions are allowed. "fuel" is energy fuel, met by any of the fuels. */
export type Needs = Partial<Record<ResourceKey | 'fuel', number>>;

export interface UseOptions {
  /** Whether lithium counts as fuel. Default: whether the country has a level of Renewable energy. */
  renewableEnergy?: boolean;
  /** Fuel order for this use only; each fuel exactly once. Default settings.fuelChoiceOrder. */
  fuelOrder?: readonly FuelKey[];
  /** The most that can be used, 0 to 1, because something outside the stocks is short (energy, industry products). The
   *  full needs are still logged, so they count as demand. Default 1. */
  atMost?: number;
  /** Units of lithium in stock that may not be burned, because research and factories need them. Default 0. */
  keepLithium?: number;
  /** Units of oil in stock that may not be burned, because the forces need them. Default 0. */
  keepOil?: number;
  /** Uranium that atomic bombs will take this turn. */
  keepUranium?: number;
  /** Takes these amounts of the direct needs instead of the supply share, for a user that is cut in parts (forces.ts); at most the
   *  needs and the stocks, rounded up once. The full needs are still logged. */
  take?: Needs;
}

export interface UseResult {
  done: boolean;
  /** Why it was refused; empty when done. */
  refusal: string;
  /** Supply share, 0 to 1, never above options.atMost; 0 when refused, 1 when nothing was needed or short. */
  share: number;
  /** Whole units taken from stocks, direct use and fuel together. */
  used: Partial<Record<ResourceKey, number>>;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** Rounds up to whole units; a value a hair above a whole unit from floating-point error stays there. */
export function roundUp(amount: number, unit: number): number {
  const down = roundDown(amount, unit);
  return amount - down <= 1e-9 * Math.max(unit, amount) ? down : down + unit;
}

function fuelOrderProblem(order: readonly string[]): string {
  if (order.length !== fuelKeys.length) return `the fuel order must list each of the ${fuelKeys.length} fuels once`;
  for (const f of fuelKeys) if (!order.includes(f)) return `the fuel order must list each fuel once; missing: ${f}`;
  return '';
}

/** Why a use must be refused, or '' if it may be carried out. A shortage is not a refusal. */
export function useRefusal(needs: Needs, reason: string, options: UseOptions = {}): string {
  if (typeof reason !== 'string' || reason.trim() === '') return 'a use needs a reason';
  for (const [k, n] of Object.entries(needs)) {
    if (k !== 'fuel' && !(resourceKeys as readonly string[]).includes(k)) return `unknown resource: ${k}`;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return `the need for ${k} must be a number, 0 or more: ${n}`;
  }
  if (options.atMost !== undefined && !(options.atMost >= 0 && options.atMost <= 1)) return `atMost must be between 0 and 1: ${options.atMost}`;
  if (options.keepLithium !== undefined && !(options.keepLithium >= 0)) return `keepLithium must be 0 or more: ${options.keepLithium}`;
  if (options.keepOil !== undefined && !(options.keepOil >= 0)) return `keepOil must be 0 or more: ${options.keepOil}`;
  if (options.keepUranium !== undefined && !(options.keepUranium >= 0)) return `keepUranium must be 0 or more: ${options.keepUranium}`;
  for (const [k, n] of Object.entries(options.take ?? {})) if (!(n >= 0 && n <= (needs[k as ResourceKey] ?? 0) * (1 + 1e-12))) return `cannot take ${n} ${k}: more than the need`;
  return options.fuelOrder === undefined ? '' : fuelOrderProblem(options.fuelOrder);
}

/**
 * Splits an amount of fuel over the fuels in the order given: whole units going down the list, then, for a last
 * fraction, one more unit of the fuel that wastes least. `available` must hold at least `amount` of fuel.
 */
function chooseFuel(amount: number, order: readonly FuelKey[], available: Record<FuelKey, number>,
  perFuel: Record<FuelKey, number>, unit: number): Record<FuelKey, number> {
  const take: Record<FuelKey, number> = { coalKt: 0, gasBcm: 0, uraniumTu: 0, oilKbd: 0, lithiumT: 0 };
  let left = amount;
  for (const f of order) {
    take[f] = Math.min(available[f], roundDown(left * perFuel[f], unit));
    left = Math.max(0, left - take[f] / perFuel[f]);
  }
  if (left <= 1e-9 * Math.max(1, amount)) return take;
  let best: FuelKey | null = null;
  for (const f of order) if (available[f] > take[f] && (best === null || perFuel[f] > perFuel[best])) best = f;
  if (best !== null) take[best] += unit;
  return take;
}

/**
 * Uses resources from one country's stocks: one logged calculation ("resourceUse"), stocks → outside.use. Each amount
 * is rounded up to whole units once, never above the stock. Direct needs are set aside in full before fuel is chosen
 * from the rest. A refused order changes nothing and its reason is in the entry's note.
 */
export function useResources(state: GameState, countryId: string, needs: Needs, reason: string, options: UseOptions = {}): UseResult {
  let found: CountryState | null = null;
  for (const x of state.countries) if (x.data.id === countryId) found = x;
  if (found === null) throw new Error(`Unknown country: ${countryId}`);
  const c = found;
  const perFuel: Record<FuelKey, number> = { ...state.settings.fuelAmounts, lithiumT: lithiumPerFuel(c, state.settings) };
  const renewables = options.renewableEnergy ?? hasRenewables(c);
  for (const f of fuelKeys) if (!(perFuel[f] > 0)) throw new Error(`fuelAmounts.${f} must be above 0`);
  const settingProblem = fuelOrderProblem(state.settings.fuelChoiceOrder);
  if (settingProblem !== '') throw new Error(`fuelChoiceOrder: ${settingProblem}`);

  const refusal = useRefusal(needs, reason, options);
  if (refusal !== '') {
    const e = calculate(state, { rule: 'resourceUse', section: '53', subject: countryId, inputs: {},
      result: { share: 0, refused: 1 }, note: `refused: ${String(reason)}: ${refusal}` });
    return { done: false, refusal, share: 0, used: {}, calcId: e.id };
  }

  const inputs: Record<string, number> = {};
  const result: Record<string, number> = {};
  const short: string[] = [];
  let share = options.atMost ?? 1;
  if (share < 1) inputs.atMost = share;
  /** Records one need and what is there for it, and lowers the share if it falls short. */
  const meet = (name: string, need: number, there: number): void => {
    inputs[`${name}Need`] = need;
    if (there >= need * (1 - 1e-12)) return;
    result[`${name}Shortfall`] = need - there;
    short.push(name);
    share = Math.min(share, there / need);
  };

  const direct: ResourceKey[] = [];
  for (const r of resourceKeys) {
    const need = needs[r] ?? 0;
    if (need === 0) continue;
    direct.push(r);
    inputs[`${r}Stock`] = c.stocks[r];
    meet(r, need, c.stocks[r]);
  }

  const available: Record<FuelKey, number> = { coalKt: 0, gasBcm: 0, uraniumTu: 0, oilKbd: 0, lithiumT: 0 };
  const fuelNeed = needs.fuel ?? 0;
  if (fuelNeed > 0) {
    let there = 0;
    for (const f of fuelKeys) {
      if (f === 'lithiumT' && !renewables) continue;
      const aside = Math.min(c.stocks[f], roundUp(needs[f] ?? 0, unitOf(state, f)));
      const kept = f === 'lithiumT' ? options.keepLithium ?? 0 : f === 'oilKbd' ? options.keepOil ?? 0 : f === 'uraniumTu' ? options.keepUranium ?? 0 : 0;
      available[f] = Math.max(0, c.stocks[f] - aside - kept);
      if (kept > 0) inputs[`${f}Kept`] = kept;
      inputs[`${f}Stock`] = c.stocks[f];
      there += available[f] / perFuel[f];
    }
    inputs.renewableEnergy = renewables ? 1 : 0;
    if (renewables) inputs.lithiumPerFuel = perFuel.lithiumT;
    meet('fuel', fuelNeed, there);
  }

  const used: Partial<Record<ResourceKey, number>> = {};
  const moves: { from: string; to: string; amount: number; reason: string }[] = [];
  const take = (r: ResourceKey, amount: number, why: string): void => {
    if (amount === 0) return;
    used[r] = (used[r] ?? 0) + amount;
    moves.push({ from: `${countryId}.stocks.${r}`, to: `outside.use.${r}`, amount, reason: why });
  };
  for (const r of direct) take(r, Math.min(c.stocks[r], roundUp(options.take === undefined ? (needs[r] ?? 0) * share : options.take[r] ?? 0, unitOf(state, r))), reason);
  if (fuelNeed > 0) {
    const order: readonly FuelKey[] = options.fuelOrder ?? state.settings.fuelChoiceOrder;
    const fuel = chooseFuel(fuelNeed * share, order, available, perFuel, unitOf(state, 'coalKt'));
    for (const f of order) {
      if (fuel[f] > 0) result[`${f}AsFuel`] = fuel[f];
      take(f, fuel[f], `${reason} (fuel)`);
    }
  }
  for (const r of resourceKeys) if (used[r] !== undefined) result[r] = used[r] as number;
  result.share = share;
  result.refused = 0;
  const note = short.length > 0 ? `${reason}: short of ${short.join(', ')}` : reason;
  const e = calculate(state, { rule: 'resourceUse', section: '53', subject: countryId, inputs, result, note, moves });
  return { done: true, refusal: '', share, used, calcId: e.id };
}
