// Mines (Phase 5 step 3, sections 6, 7 and 53; owner, 22 December 2026). Mining is one sector with one set of workers for
// all the country's mines, fish and timber included. Its capital is the working extraction capacity at its building
// cost (capacityCostYears × base price), so a mine is paid once and wears once. What the workers can extract, in money at
// base price, is the production formula of section 6, never above the capacity; the output of a mine is the units it
// extracts × base price, so formula and extraction are the same number. All mines run at the same share.
import type { GameState } from './state.ts';
import type { CountryState, ResourceKey } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import type { Prices } from './prices.ts';
import type { FuelKey } from './use.ts';
import { skillKeys, type SkillKey } from './ledger.ts';
import { capacityThisTurn, minedKeys } from './extraction.ts';
import { capitalBoost, scienceBoost, type Skills } from './formula.ts';

/** Mines that run on their own fuel, first of all sectors, so mining and energy cannot block each other. Lithium is a
 *  fuel only with Renewable energy (Phase 7), so its mines use energy like the others. */
export const fuelMines = ['oilKbd', 'gasBcm', 'coalKt', 'uraniumTu'] as const satisfies readonly FuelKey[];
export const isFuelMine = (r: ResourceKey): boolean => (fuelMines as readonly string[]).includes(r);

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

/**
 * Effective workers needed to run mines of this value in full: the production formula solved for workers. With
 * y = A × workers, K = capital, g = science boost and m = capitalBoostMax: g × y × (1 + m × K ÷ (K + y)) = value.
 */
export function minersNeeded(value: number, scienceLevel: number, s: Settings): number {
  if (value <= 0) return 0;
  const g = scienceBoost(scienceLevel, s);
  const k = mineCapital(value, s);
  const b = g * k * (1 + s.capitalBoostMax) - value;
  const y = (-b + Math.sqrt(b * b + 4 * g * value * k)) / (2 * g);
  return y / s.productionConstantA;
}

/** The miners who have a job: highest skill first, only as many as the mines need (`needed` in effective workers). */
export function employedMiners(workers: Skills, needed: number, s: Settings): Skills {
  const out: Skills = { unskilled: 0, skilled: 0, expert: 0 };
  let left = needed;
  for (const k of [...skillKeys].reverse() as SkillKey[]) {
    out[k] = Math.min(workers[k], Math.max(0, Math.ceil(left / s.skillProductivity[k] - 1e-9)));
    left -= out[k] * s.skillProductivity[k];
  }
  return out;
}

/** Share of the mines' capacity the employed workers can run, 0 to 1. */
export function staffShare(value: number, effective: number, scienceLevel: number, s: Settings): number {
  if (value <= 0) return 0;
  if (effective >= minersNeeded(value, scienceLevel, s)) return 1;
  return Math.min(1, (s.productionConstantA * effective * capitalBoost(mineCapital(value, s), effective, s) * scienceBoost(scienceLevel, s)) / value);
}
