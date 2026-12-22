// Mines (Phase 5 step 3, sections 6, 7 and 53; owner, 22 December 2026). Mining is one sector with one set of workers for
// all the country's mines, fish and timber included. Its capital is the working extraction capacity at its building
// cost (capacityCostYears × base price), so a mine is paid once and wears once. What the workers can extract, in money at
// base price, is the production formula of section 6, never above the capacity; the output of a mine is the units it
// extracts × base price, so formula and extraction are the same number. All mines run at the same share.
import type { GameState } from './state.ts';
import type { CapitalKey, CountryState, ResourceKey } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import type { Prices } from './prices.ts';
import type { FuelKey } from './use.ts';
import { hasRenewables } from './effects.ts';
import { capacityThisTurn, minedKeys } from './extraction.ts';
import { capitalBoost, totalBoost, workersNeeded, type Boosts } from './formula.ts';

/** Mines that run on their own fuel, first of all sectors, so mining and energy cannot block each other. */
export const fuelMines = ['oilKbd', 'gasBcm', 'coalKt', 'uraniumTu'] as const satisfies readonly FuelKey[];
const withLithium: readonly FuelKey[] = [...fuelMines, 'lithiumT'];
/** The fuel mines of a country: with Renewable energy its lithium mines too, or their lithium would come after the power plants
 *  have run (owner, Phase 7 step 5). Without it they use energy like the other mines. */
export const fuelMinesOf = (c: CountryState): readonly FuelKey[] => (hasRenewables(c) ? withLithium : fuelMines);
export const isFuelMine = (r: ResourceKey, c: CountryState): boolean => (fuelMinesOf(c) as readonly string[]).includes(r);

/** The sectors whose jobs come from their capital (section 6). Mining's jobs come from its capacity. */
export const capitalSectors = ['energy', 'industry', 'manufacturing', 'tourism', 'trade', 'finance'] as const satisfies readonly CapitalKey[];
export type CapitalSector = (typeof capitalSectors)[number];

/** Value at base price of one year's extraction with every mine running in full, money units. */
export function mineValue(state: GameState, c: CountryState, base: Prices): number {
  let value = 0;
  for (const r of minedKeys(state.settings)) {
    const n = capacityThisTurn(state, c, r);
    if (n > 0) value += n * (base[r] as number);
  }
  return value;
}

/** Capital of the mines: what their working capacity costs to build. */
export function mineCapital(value: number, s: Settings): number {
  return value * s.capacityCostYears;
}

/** Effective workers needed to run mines of this value in full. */
export function minersNeeded(value: number, boosts: Boosts, s: Settings): number {
  return workersNeeded(value, mineCapital(value, s), boosts, s);
}

/** Share of the mines' capacity the employed workers can run, 0 to 1. */
export function staffShare(value: number, effective: number, boosts: Boosts, s: Settings): number {
  if (value <= 0) return 0;
  if (effective >= minersNeeded(value, boosts, s)) return 1;
  return Math.min(1, (s.productionConstantA * effective * capitalBoost(mineCapital(value, s), effective, s) * totalBoost(boosts, s)) / value);
}
