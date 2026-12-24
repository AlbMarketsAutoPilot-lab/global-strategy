// The production formula (Phase 5 step 2, section 6): output = A × effective workers × capital boost × science boost × robotics boost (effects.ts) ×
// productivity of the system of government (Phase 6 step 6, systems.ts) × supply, and the jobs a sector's capital gives. Used by every sector (production.ts) and by the mines (mining.ts).
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { roundDown, skillKeys, type PlaceKey, type SectorKey, type SkillKey } from './ledger.ts';

/** People by level. */
export type Skills = Record<SkillKey, number>;

/** Workers weighted by skill: unskilled ×1, skilled ×2, expert ×3 (section 6). */
export function effective(workers: Skills, s: Settings): number {
  let n = 0;
  for (const k of skillKeys) n += workers[k] * s.skillProductivity[k];
  return n;
}

/** The people of each level in one place. */
export function sectorWorkers(c: CountryState, sector: PlaceKey): Skills {
  return { unskilled: c.jobs.unskilled[sector], skilled: c.jobs.skilled[sector], expert: c.jobs.expert[sector] };
}

/** Effective workers of one sector, whether or not they have a job. */
export function effectiveWorkers(c: CountryState, sector: SectorKey, s: Settings): number {
  return effective(sectorWorkers(c, sector), s);
}

function checkLevel(name: string, level: number, perDouble: number): void {
  if (!Number.isFinite(level) || level < 0) throw new Error(`${name} level must be 0 or more: ${level}`);
  if (!(perDouble > 0)) throw new Error(`Setting for ${name} levels must be above 0: ${perDouble}`);
}

/** Capital boost = 1 + 2k ÷ (k + 1), k = capital ÷ (A × effective workers): ×1 without capital, never above ×3. */
export function capitalBoost(capital: number, effective: number, s: Settings): number {
  if (!Number.isFinite(capital) || capital < 0) throw new Error(`Capital must be 0 or more: ${capital}`);
  if (effective <= 0) return 1;
  const k = capital / (s.productionConstantA * effective);
  return 1 + (s.capitalBoostMax * k) / (k + 1);
}

/** Science boost = 1 + sector science level ÷ 10. */
export function scienceBoost(level: number, s: Settings): number {
  checkLevel('science', level, s.scienceLevelsToDouble);
  return 1 + level / s.scienceLevelsToDouble;
}

/** What raises or lowers a sector's output besides workers, capital and supply. In the game it comes from boostsOf (effects.ts). */
export interface Boosts {
  /** The levels of all sub-branches that raise this sector's output, added. */
  scienceLevel: number;
  /** Left out or 0 in sectors Robotics does not help. */
  roboticsLevel?: number;
  /** 1 + economic productivity of the country's system of government (section 46). */
  productivity: number;
  /** What a Trade alliance adds to the trade sector (section 22); left out or 0 in all others. */
  allianceBonus?: number;
  /** What civil satellites add to services, trade and finance (section 48); left out or 0 in all others. */
  satelliteBonus?: number;
  /** Quality of life by the size of the population (section 8); left out or 1 in agriculture, mining and energy. */
  qualityOfLife?: number;
  /** What atomic bombs leave of the harvest (section 48), only in agriculture; left out or 1 without them. */
  harvest?: number;
}

/** Robotics boost = 1 + robotics level ÷ 10: it multiplies the output per worker and divides the jobs that capital gives. */
export function roboticsBoost(level: number, s: Settings): number {
  checkLevel('robotics', level, s.roboticsLevelsToDouble);
  return 1 + level / s.roboticsLevelsToDouble;
}

/** Science boost × robotics boost × productivity × (1 + alliance bonus) × (1 + satellite bonus) × quality of life × harvest. */
export function totalBoost(b: Boosts, s: Settings): number {
  if (!(Number.isFinite(b.productivity) && b.productivity > 0)) throw new Error(`Productivity must be above 0: ${b.productivity}`);
  const allied = b.allianceBonus ?? 0;
  const orbit = b.satelliteBonus ?? 0;
  const quality = b.qualityOfLife ?? 1;
  if (!(Number.isFinite(quality) && quality > 0)) throw new Error(`Quality of life must be above 0: ${quality}`);
  const harvest = b.harvest ?? 1;
  if (!(Number.isFinite(harvest) && harvest > 0)) throw new Error(`Harvest must be above 0: ${harvest}`);
  if (!(Number.isFinite(orbit) && orbit >= 0)) throw new Error(`Satellite bonus must be 0 or more: ${orbit}`);
  if (!(Number.isFinite(allied) && allied >= 0)) throw new Error(`Alliance bonus must be 0 or more: ${allied}`);
  return scienceBoost(b.scienceLevel, s) * roboticsBoost(b.roboticsLevel ?? 0, s) * b.productivity * (1 + allied) * (1 + orbit) * quality * harvest;
}

/** What goes into the production formula of one sector. */
export interface ProductionInputs extends Boosts {
  /** Effective workers who have a job. */
  effective: number;
  capital: number;
  /** Share of the needed resources and energy available; above 1 counts as 1. */
  supply: number;
}

/** The production formula of section 6, before rounding to money units. */
export function formulaOutput(i: ProductionInputs, s: Settings): number {
  if (!Number.isFinite(i.effective) || i.effective < 0) throw new Error(`Effective workers must be 0 or more: ${i.effective}`);
  if (!Number.isFinite(i.supply) || i.supply < 0) throw new Error(`Supply must be 0 or more: ${i.supply}`);
  return s.productionConstantA * i.effective * capitalBoost(i.capital, i.effective, s) * totalBoost(i, s) * Math.min(1, i.supply);
}

/** Jobs in a sector that needs capital = capital ÷ (A × (1 + robotics level ÷ 10)), in whole people, rounded down. */
export function jobsFromCapital(capital: number, roboticsLevel: number, s: Settings): number {
  if (!Number.isFinite(capital) || capital < 0) throw new Error(`Capital must be 0 or more: ${capital}`);
  return roundDown(capital / (s.productionConstantA * roboticsBoost(roboticsLevel, s)), 1);
}

/** Who gets the jobs when a sector has more workers than jobs: experts first, then skilled, then unskilled (owner, 22
 *  December 2026). Jobs count people, not effective workers. */
export function employed(workers: Skills, jobs: number): Skills {
  const expert = Math.min(workers.expert, jobs);
  const skilled = Math.min(workers.skilled, jobs - expert);
  const unskilled = Math.min(workers.unskilled, jobs - expert - skilled);
  return { unskilled, skilled, expert };
}

/**
 * Effective workers needed to make this output: the production formula solved for workers. With y = A × workers, K =
 * capital, g = totalBoost and m = capitalBoostMax: g × y × (1 + m × K ÷ (K + y)) = output.
 */
export function workersNeeded(output: number, capital: number, boosts: Boosts, s: Settings): number {
  if (output <= 0) return 0;
  const g = totalBoost(boosts, s);
  const b = g * capital * (1 + s.capitalBoostMax) - output;
  const y = (-b + Math.sqrt(b * b + 4 * g * output * capital)) / (2 * g);
  return y / s.productionConstantA;
}

/** Capital with which this many effective workers can make this output (the production formula solved for capital): 0 if
 *  they need none, Infinity if no capital is enough. */
export function capitalNeeded(output: number, effective: number, boosts: Boosts, s: Settings): number {
  const y = s.productionConstantA * effective;
  const g = totalBoost(boosts, s);
  if (output <= y * g) return 0;
  const extra = output / (y * g) - 1; // = m × k ÷ (k + 1)
  return extra < s.capitalBoostMax ? (y * extra) / (s.capitalBoostMax - extra) : Infinity;
}

/** Who works when only so much labour can be used (`needed` in effective workers): highest skill first. */
export function employedFor(workers: Skills, needed: number, s: Settings): Skills {
  const out: Skills = { unskilled: 0, skilled: 0, expert: 0 };
  let left = needed;
  for (const k of [...skillKeys].reverse() as SkillKey[]) {
    out[k] = Math.min(workers[k], Math.max(0, Math.ceil(left / s.skillProductivity[k] - 1e-9)));
    left -= out[k] * s.skillProductivity[k];
  }
  return out;
}
