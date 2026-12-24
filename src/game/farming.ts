// Farming (Phase 5 steps 1 and 4, sections 6 and 53; owner, 22 December 2026): how much food a country's farmland and
// water allow, how many farmers can work, and how many farmers a country wants. It feeds its own people first, less the
// fish they ate last turn; imports do not lower the number. Countries with spare land and water also farm for export:
// they share the food the rest of the world cannot grow. Used by the start allocation and by the automatic placement of
// unassigned workers.
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { effectiveWorkers, formulaOutput, workersNeeded } from './formula.ts';
import { boostsOf, foodPerHectare } from './effects.ts';
import { yearlyLimit } from './resources.ts';

/** The most agriculture output, in money units, that the country's yearly farmland and water allow. Biotechnology raises the land part; atomic bombs
 *  lower both. */
export function farmOutputLimits(c: CountryState, s: Settings): { land: number; water: number } {
  const f = s.food;
  const water: number = s.sectorNeeds.agriculture.waterKm3;
  if (!(f.outputPerUnit > 0) || !(f.perHectare >= 0) || !(water > 0)) throw new Error('food.outputPerUnit and sectorNeeds.agriculture.waterKm3 must be above 0');
  const hectares = yearlyLimit(c, 'farmlandHa', s) * s.resourceUnits.farmlandHa;
  return { land: hectares * foodPerHectare(c, s) * f.outputPerUnit * c.harvest, water: ((yearlyLimit(c, 'waterKm3', s) * 1000) / water) * c.harvest };
}

/** The most farm labour the land and water can use, in effective workers, with the capital the farms have. */
export function farmLabourLimit(c: CountryState, s: Settings): number {
  const l = farmOutputLimits(c, s);
  return workersNeeded(Math.min(l.land, l.water), c.capital.agriculture, boostsOf(c, s, 'agriculture'), s);
}

/** Farm labour in effective workers (unskilled ×1), whole numbers. */
export interface FarmersWanted {
  /** Enough to feed everyone at home, rounded up. */
  toFeed: number;
  /** The most the farmland can use, rounded down. */
  landLimit: number;
  /** The most the yearly water can supply, rounded down. */
  waterLimit: number;
  /** The smallest of the three: farmers for the country's own people. */
  wanted: number;
}

/** Farm food the country's own people need: 1 unit each, less the fish they ate last turn. Last turn's real catch counts,
 *  never more than the boats can still catch, so fishing without miners or energy cannot cause hunger. */
function farmFoodNeeded(c: CountryState, s: Settings): number {
  const people = c.people.children + c.people.workingAge + c.people.elderly;
  const canCatch = Math.min(c.extractionCapacity.fishT, yearlyLimit(c, 'fishT', s)) * s.resourceUnits.fishT * s.food.perFishTonne;
  return Math.max(0, people * s.food.perPerson - Math.min(c.food.fish, canCatch));
}

export function farmersWanted(c: CountryState, s: Settings): FarmersWanted {
  const l = farmOutputLimits(c, s);
  const labour = (output: number): number => workersNeeded(output, c.capital.agriculture, boostsOf(c, s, 'agriculture'), s);
  const toFeed = Math.ceil(labour(farmFoodNeeded(c, s) * s.food.outputPerUnit) - 1e-6);
  const landLimit = Math.floor(labour(l.land) + 1e-6);
  const waterLimit = Math.floor(labour(l.water) + 1e-6);
  return { toFeed, landLimit, waterLimit, wanted: Math.min(toFeed, landLimit, waterLimit) };
}

/** Unassigned unskilled workers a country should send to farming. */
export interface NewFarmers {
  /** To feed its own people. */
  own: number;
  /** To grow food for other countries; they come after the free jobs of the other sectors (workforce.ts). */
  forExport: number;
}

/**
 * How many unassigned unskilled workers each country should send to farming, by country id. First enough to feed its own
 * people, as far as land, water and unassigned workers allow. Then, with food.farmForExport, the food still missing in the
 * world (after the surplus that today's farmers already grow) is shared over the countries that have land, water and
 * unassigned workers to spare, in proportion to the food they could still grow.
 */
export function newFarmers(countries: readonly CountryState[], s: Settings): Map<string, NewFarmers> {
  const out = new Map<string, NewFarmers>();
  const p: number = s.skillProductivity.unskilled;
  const spare: { c: CountryState; labour: number; food: number; most: number }[] = [];
  let missing = 0;
  let canGrow = 0;
  for (const c of countries) {
    const now = effectiveWorkers(c, 'agriculture', s);
    const free = c.jobs.unskilled.unassigned;
    const w = farmersWanted(c, s);
    const limit = Math.min(w.landLimit, w.waterLimit);
    const food = (labour: number): number => formulaOutput({ effective: Math.min(labour, limit), capital: c.capital.agriculture, ...boostsOf(c, s, 'agriculture'), supply: 1 }, s) / s.food.outputPerUnit;
    const own = Math.min(free, Math.ceil(Math.max(0, w.wanted - now) / p));
    out.set(c.data.id, { own, forExport: 0 });
    const labour = now + own * p;
    const grown = food(labour);
    missing += farmFoodNeeded(c, s) - grown; // below 0 = already a surplus
    const most = Math.min(limit, now + free * p);
    if (most <= labour) continue;
    canGrow += food(most) - grown;
    spare.push({ c, labour, food: grown, most: food(most) });
  }
  if (!s.food.farmForExport || missing <= 0 || canGrow <= 0) return out;
  const share = Math.min(1, missing / canGrow);
  for (const x of spare) {
    const target = x.food + (x.most - x.food) * share;
    const more = Math.ceil((workersNeeded(target * s.food.outputPerUnit, x.c.capital.agriculture, boostsOf(x.c, s, 'agriculture'), s) - x.labour) / p - 1e-6);
    const f = out.get(x.c.data.id) as NewFarmers;
    f.forExport = Math.min(x.c.jobs.unskilled.unassigned - f.own, Math.max(0, more));
  }
  return out;
}
