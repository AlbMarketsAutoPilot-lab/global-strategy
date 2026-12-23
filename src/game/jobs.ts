// Jobs and unemployment (Phase 5 step 3, sections 6 and 8; owner, 22 December 2026). Services always have jobs; farming
// has as many as the country's land and water can use (step 4); the other economic sectors have the jobs their capital gives (tourism, trade and finance no more than their demand limit needs, step 8; power plants no more than the energy the country needs, Phase 6 step 1), and the mines as many as they need to run in full.
// Unemployed = unassigned workers + workers of a sector beyond its jobs. Students are not in the labour force; the
// military, administration, health, research and teaching always employ their workers. People on strike (revolts.ts) keep their jobs.
// Happiness uses the rate from Phase 6.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Prices } from './prices.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import { skillKeys, type EconomicSectorKey } from './ledger.ts';
import { demandLimits, isLimited, type DemandLimits } from './demand.ts';
import { effective, employed, employedFor, formulaOutput, jobsFromCapital, sectorWorkers, workersNeeded, type Skills } from './formula.ts';
import { farmLabourLimit } from './farming.ts';
import { PER, planEnergy } from './energy.ts';
import { atWork } from './revolts.ts';
import { boostsOf, roboticsIn, sectorBoosts } from './effects.ts';
import { capitalSectors, minersNeeded, mineValue, staffShare, type CapitalSector } from './mining.ts';

const people = (w: Skills): number => w.unskilled + w.skilled + w.expert;
/** Workers about to join a sector, not yet moved (automatic placement, stage 3). */
export type Joining = Partial<Record<EconomicSectorKey, Skills>>;

const together = (a: Skills, b: Skills | undefined): Skills =>
  b === undefined ? a : { unskilled: a.unskilled + b.unskilled, skilled: a.skilled + b.skilled, expert: a.expert + b.expert };

/** Of these workers of a capital sector, those with a place: its capital gives the jobs, fewer with Robotics; a demand limit (demand.ts) may
 *  need fewer. Power plants: every place the plants have, needed or not. */
export function withPlace(state: GameState, c: CountryState, k: CapitalSector, w: Skills, limits: DemandLimits): Skills {
  const s = state.settings;
  const placed = employed(w, jobsFromCapital(c.capital[k], roboticsIn(c, k), s));
  return isLimited(k) ? employedFor(placed, workersNeeded(limits[k], c.capital[k], sectorBoosts(state, c, k), s), s) : placed;
}

/** What these placed workers of a capital sector could make with all its supplies, at most its demand limit, less the share on strike. */
export function possibleOutput(state: GameState, c: CountryState, k: CapitalSector, placed: Skills, limits: DemandLimits): number {
  const s = state.settings;
  const can = formulaOutput({ effective: effective(placed, s), capital: c.capital[k], ...sectorBoosts(state, c, k), supply: 1 }, s);
  return atWork(state, c) * (isLimited(k) ? Math.min(can, limits[k]) : can);
}

/** The energy units the country needs this turn (energy.ts), with the workers it has and those joining. Before production. */
export function energyNeed(state: GameState, c: CountryState, base: Prices, limits: DemandLimits, joining: Joining = {}): number {
  const s = state.settings;
  const possible = {} as Record<CapitalSector, number>;
  for (const k of capitalSectors) possible[k] = possibleOutput(state, c, k, withPlace(state, c, k, together(sectorWorkers(c, k), joining[k]), limits), limits);
  const value = mineValue(state, c, base);
  const miners = employedFor(together(sectorWorkers(c, 'mining'), joining.mining), minersNeeded(value, boostsOf(c, s, 'mining'), s), s);
  return planEnergy(state, c, base, possible, atWork(state, c) * staffShare(value, effective(miners, s), boostsOf(c, s, 'mining'), s)).needed;
}

/** Effective workers needed in the power plants to make this much energy; with too few plants, more than they have places for. In a
 *  strike less energy is needed, but every plant is closed for the same share, so the plants need the same workers. */
export const powerWorkersNeeded = (state: GameState, c: CountryState, energy: number, s: Settings): number => workersNeeded((energy * PER) / atWork(state, c), c.capital.energy, boostsOf(c, s, 'energy'), s);

/** Workers of a sector who have a job, highest skill first. At a demand limit only those needed to make it; in power
 *  plants only those needed for `energy`, the units the country needs this turn, also when fuel is missing. */
export function employedIn(state: GameState, c: CountryState, k: EconomicSectorKey, base: Prices, limits: DemandLimits, energy: number): Skills {
  const s = state.settings;
  const w = sectorWorkers(c, k);
  if (k === 'services') return w;
  if (k === 'agriculture') return employedFor(w, farmLabourLimit(c, s), s);
  if (k === 'mining') return employedFor(w, minersNeeded(mineValue(state, c, base), boostsOf(c, s, 'mining'), s), s);
  const placed = withPlace(state, c, k, w, limits);
  return k === 'energy' ? employedFor(placed, powerWorkersNeeded(state, c, energy, s), s) : placed;
}

/** Of the workers offered, those who can fill the free jobs of mining or a capital sector, highest skill first. Power
 *  plants take no more than `energy`, the units the country needs, asks for. */
export function fillFreeJobs(state: GameState, c: CountryState, k: Exclude<EconomicSectorKey, 'agriculture' | 'services'>, offered: Skills, base: Prices, energy: number): Skills {
  const s = state.settings;
  const there = sectorWorkers(c, k);
  const upTo = (w: Skills, needed: number): Skills => employedFor(w, Math.max(0, needed - effective(there, s)), s);
  if (k === 'mining') return upTo(offered, minersNeeded(mineValue(state, c, base), boostsOf(c, s, 'mining'), s));
  const go = employed(offered, Math.max(0, jobsFromCapital(c.capital[k], roboticsIn(c, k), s) - people(there)));
  if (k === 'energy') return upTo(go, powerWorkersNeeded(state, c, energy, s));
  return isLimited(k) ? upTo(go, workersNeeded(demandLimits(state, c)[k], c.capital[k], sectorBoosts(state, c, k), s)) : go;
}

/** Counts a country's unemployed after production. One logged "employment" calculation, only when there is or was
 *  unemployment. `limits` and `energy` = the demand limits and the energy need production ran with. */
export function countUnemployed(state: GameState, c: CountryState, base: Prices, limits: DemandLimits, energy: number): void {
  const inputs: Record<string, number> = { unassigned: 0 };
  let students = 0;
  for (const k of skillKeys) {
    inputs.unassigned += c.jobs[k].unassigned;
    students += c.jobs[k].students;
  }
  let unemployed = inputs.unassigned;
  for (const k of ['agriculture', 'mining', ...capitalSectors] as const) {
    const jobless = people(sectorWorkers(c, k)) - people(employedIn(state, c, k, base, limits, energy));
    if (jobless === 0) continue;
    inputs[`${k}WithoutJob`] = jobless;
    unemployed += jobless;
  }
  if (unemployed === 0 && c.unemployed === 0) return;
  inputs.labourForce = c.workforce - students;
  const rate = inputs.labourForce > 0 ? unemployed / inputs.labourForce : 0;
  const id = c.data.id;
  const sets = [];
  if (unemployed !== c.unemployed) sets.push({ address: `${id}.unemployed`, value: unemployed });
  if (rate !== c.unemploymentRate) sets.push({ address: `${id}.unemploymentRate`, value: rate });
  calculate(state, { rule: 'employment', section: '8', subject: id, inputs, result: { unemployed, rate }, sets });
}
