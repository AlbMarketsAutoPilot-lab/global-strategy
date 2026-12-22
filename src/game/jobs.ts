// Jobs and unemployment (Phase 5 step 3, sections 6 and 8; owner, 22 December 2026). Services always have jobs; farming
// has as many as the country's land and water can use (step 4); the other economic sectors have the jobs their capital gives (tourism, trade and finance no more than their demand limit needs, step 8), and the mines as many as they need to run in full.
// Unemployed = unassigned workers + workers of a sector beyond its jobs. Students are not in the labour force; the
// military, administration, research and teaching always employ their workers. Happiness uses the rate from Phase 6.
import type { GameState } from './state.ts';
import type { CapitalKey, CountryState } from './world-turn1.ts';
import type { Prices } from './prices.ts';
import { calculate } from './calclog.ts';
import { skillKeys, type EconomicSectorKey } from './ledger.ts';
import { demandLimits, isLimited, type DemandLimits } from './demand.ts';
import { effective, employed, employedFor, jobsFromCapital, sectorWorkers, workersNeeded, type Skills } from './formula.ts';
import { farmLabourLimit } from './farming.ts';
import { minersNeeded, mineValue } from './mining.ts';

/** The sectors whose jobs come from their capital (section 6). Mining's jobs come from its capacity (mining.ts). */
export const capitalSectors = ['energy', 'industry', 'manufacturing', 'tourism', 'trade', 'finance'] as const satisfies readonly CapitalKey[];
export type CapitalSector = (typeof capitalSectors)[number];

const people = (w: Skills): number => w.unskilled + w.skilled + w.expert;

/** Workers of a sector who have a job, highest skill first. At a demand limit (demand.ts) only those needed to make it. */
export function employedIn(state: GameState, c: CountryState, k: EconomicSectorKey, base: Prices, limits: DemandLimits = demandLimits(state, c)): Skills {
  const s = state.settings;
  const w = sectorWorkers(c, k);
  if (k === 'services') return w;
  if (k === 'agriculture') return employedFor(w, farmLabourLimit(c, s), s);
  if (k === 'mining') return employedFor(w, minersNeeded(mineValue(state, c, base), 0, s), s);
  const withJob = employed(w, jobsFromCapital(c.capital[k as CapitalSector], 0, s));
  return isLimited(k) ? employedFor(withJob, workersNeeded(limits[k], c.capital[k], 0, s), s) : withJob;
}

/** Of the workers offered, those who can fill the free jobs of mining or a capital sector, highest skill first. */
export function fillFreeJobs(state: GameState, c: CountryState, k: Exclude<EconomicSectorKey, 'agriculture' | 'services'>, offered: Skills, base: Prices): Skills {
  const s = state.settings;
  const there = sectorWorkers(c, k);
  if (k === 'mining') return employedFor(offered, Math.max(0, minersNeeded(mineValue(state, c, base), 0, s) - effective(there, s)), s);
  const go = employed(offered, Math.max(0, jobsFromCapital(c.capital[k], 0, s) - people(there)));
  return isLimited(k) ? employedFor(go, Math.max(0, workersNeeded(demandLimits(state, c)[k], c.capital[k], 0, s) - effective(there, s)), s) : go;
}

/** Counts a country's unemployed after production. One logged "employment" calculation, only when there is or was
 *  unemployment. `limits` = the demand limits production ran with. */
export function countUnemployed(state: GameState, c: CountryState, base: Prices, limits: DemandLimits = demandLimits(state, c)): void {
  const inputs: Record<string, number> = { unassigned: 0 };
  let students = 0;
  for (const k of skillKeys) {
    inputs.unassigned += c.jobs[k].unassigned;
    students += c.jobs[k].students;
  }
  let unemployed = inputs.unassigned;
  for (const k of ['agriculture', 'mining', ...capitalSectors] as const) {
    const jobless = people(sectorWorkers(c, k)) - people(employedIn(state, c, k, base, limits));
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
