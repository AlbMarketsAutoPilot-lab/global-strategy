// How many farmers a country wants (Phase 5 step 1, sections 6 and 53; owner, 22 December 2026): enough to feed the
// people from labour alone, but never more than its farmland and water can use. Used by the start allocation and by
// the automatic placement of unassigned workers. Fish, capital and science are not counted yet; the food rules
// themselves come in Phase 5 step 4.
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { yearlyLimit } from './resources.ts';

/** Farm labour in effective workers (unskilled ×1), whole numbers. */
export interface FarmersWanted {
  /** Enough to feed everyone, rounded up. */
  toFeed: number;
  /** The most the farmland can use, rounded down. */
  landLimit: number;
  /** The most the yearly water can supply, rounded down. */
  waterLimit: number;
  /** The smallest of the three. */
  wanted: number;
}

export function farmersWanted(c: CountryState, s: Settings): FarmersWanted {
  const f = s.food;
  const a: number = s.productionConstantA;
  if (!(a > 0) || !(f.outputPerUnit > 0) || !(f.waterPer1000Output > 0)) throw new Error('productionConstantA, food.outputPerUnit and food.waterPer1000Output must be above 0');
  const people = c.people.children + c.people.workingAge + c.people.elderly;
  const hectares = yearlyLimit(c, 'farmlandHa', s) * s.resourceUnits.farmlandHa;
  const toFeed = Math.ceil((people * f.perPerson * f.outputPerUnit) / a);
  const landLimit = Math.floor((hectares * f.perHectare * f.outputPerUnit) / a);
  const waterLimit = Math.floor((yearlyLimit(c, 'waterKm3', s) * 1000) / (f.waterPer1000Output * a));
  return { toFeed, landLimit, waterLimit, wanted: Math.min(toFeed, landLimit, waterLimit) };
}

/** How many of the country's unassigned unskilled workers should farm: the farmers wanted less the effective workers
 *  already farming, never more than are unassigned. */
export function newFarmers(c: CountryState, s: Settings): number {
  const p = s.skillProductivity;
  const farming = c.jobs.unskilled.agriculture * p.unskilled + c.jobs.skilled.agriculture * p.skilled + c.jobs.expert.agriculture * p.expert;
  const short = Math.max(0, farmersWanted(c, s).wanted - farming);
  return Math.min(c.jobs.unskilled.unassigned, Math.ceil(short / p.unskilled));
}
