// The energy a country needs in a turn (Phase 5 step 3; its own file since Phase 6 step 1). Used by production (stage 4)
// and by the automatic placement of new workers in power plants (stage 3), so both follow the same rule.
import type { GameState } from './state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from './world-turn1.ts';
import { roundDown, unitOf } from './ledger.ts';
import { capacityThisTurn, minedKeys } from './extraction.ts';
import { forcesClaim } from './forces.ts';
import { researchClaim } from './metals.ts';
import { isFuelMine, type CapitalSector } from './mining.ts';
import { materialsPerOutput } from './effects.ts';
import type { Prices } from './prices.ts';
import type { Needs } from './use.ts';

/** Needs are given per this much output (section 53), and one unit of energy or industry products is this much output. */
export const PER = 1000;

/** A sector's needs from the stocks for this much output; energy and industry products are not resources. */
export function stockNeeds(perOutput: Readonly<Partial<Record<string, number>>>, output: number): Needs {
  const out: Needs = {};
  for (const r of resourceKeys) if (perOutput[r] !== undefined) out[r] = ((perOutput[r] as number) * output) / PER;
  return out;
}

export interface EnergyPlan {
  /** Energy units needed: mines other than fuel mines in full, and each sector as far as its materials allow. */
  needed: number;
  industryNeeds: Needs;
  manufacturingNeeds: Needs;
  /** Share of its possible output that a sector's materials allow, after research and the forces have taken theirs. */
  industryCan: number;
  manufacturingCan: number;
  /** Industry products manufacturing needs, units. */
  productsNeeded: number;
  /** Whole units the forces take before the factories. */
  forForces: Needs;
}

/** `possible` = what each sector could make with all its supplies; `staffed` = share of the mines the miners can run.
 *  Works before and after the capacity that is ready this turn is finished; `fuelMinesDone` = the fuel mines have run, so their
 *  lithium is already in the stocks. */
export function planEnergy(state: GameState, c: CountryState, base: Prices, possible: Readonly<Record<CapitalSector, number>>, staffed: number, fuelMinesDone = false): EnergyPlan {
  const needs = state.settings.sectorNeeds;
  const coming = {} as Partial<Record<ResourceKey, number>>;
  let otherWorth = 0;
  for (const r of minedKeys(state.settings)) {
    const fuelMine = isFuelMine(r, c);
    if (fuelMine && fuelMinesDone) continue;
    const n = roundDown(capacityThisTurn(state, c, r) * staffed, unitOf(state, r));
    coming[r] = n;
    if (n > 0 && !fuelMine) otherWorth += n * (base[r] as number);
  }
  const forForces = forcesClaim(state, c, coming);
  const materialShare = (n: Needs): number => {
    let share = 1;
    for (const r of resourceKeys) {
      const need = n[r] ?? 0;
      if (need > 0) share = Math.min(share, Math.max(0, c.stocks[r] + (coming[r] ?? 0) - researchClaim(state, c, r) - (forForces[r] ?? 0)) / need);
    }
    return share;
  };
  // Science lowers the materials per output, not the energy.
  const forIndustry = materialsPerOutput(c, 'industry', state.settings) * possible.industry;
  const forManufacturing = materialsPerOutput(c, 'manufacturing', state.settings) * possible.manufacturing;
  const industryNeeds = stockNeeds(needs.industry, forIndustry);
  const manufacturingNeeds = stockNeeds(needs.manufacturing, forManufacturing);
  const industryCan = materialShare(industryNeeds);
  const productsNeeded = (needs.manufacturing.industryProducts * forManufacturing) / PER;
  let manufacturingCan = materialShare(manufacturingNeeds);
  if (productsNeeded > 0) manufacturingCan = Math.min(manufacturingCan, (possible.industry * industryCan) / PER / productsNeeded);
  let needed = needs.mining.energy * otherWorth + needs.industry.energy * possible.industry * industryCan
    + needs.manufacturing.energy * possible.manufacturing * manufacturingCan;
  for (const k of ['tourism', 'trade', 'finance'] as const) needed += needs[k].energy * possible[k];
  return { needed: needed / PER, industryNeeds, manufacturingNeeds, industryCan, manufacturingCan, productsNeeded, forForces };
}
