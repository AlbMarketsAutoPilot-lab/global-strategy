// Production (Phase 5, sections 6 and 7). Output = A × effective workers × capital boost × science boost × supply. With
// no capital and no science this is the turn-1 rule of section 7: output from labour alone. The stage runs it for
// agriculture and services, which always have jobs; the other economic sectors need capital for their jobs and give
// nothing until step 3 brings their resources and energy (supply). Science levels stay 0 until Phase 7. Workers in the
// military, administration, research and teaching, students and unassigned workers produce no output. GDP stays 0
// until step 5 adds the sectors up.
import type { GameState } from './state.ts';
import type { CapitalKey, CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import { economicSectorKeys, roundDown, skillKeys, unitOf, type EconomicSectorKey, type SectorKey, type SkillKey } from './ledger.ts';

/** The sectors that can always take workers and need no capital for jobs (section 6). */
export const labourSectors = ['agriculture', 'services'] as const satisfies readonly CapitalKey[];
const isLabourSector = (k: EconomicSectorKey): k is (typeof labourSectors)[number] => (labourSectors as readonly string[]).includes(k);

/** Workers of one sector weighted by skill: unskilled ×1, skilled ×2, expert ×3 (section 6). */
export function effectiveWorkers(c: CountryState, sector: SectorKey, s: Settings): number {
  let n = 0;
  for (const k of skillKeys) n += c.jobs[k][sector] * s.skillProductivity[k];
  return n;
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

/** What goes into the production formula of one sector. */
export interface ProductionInputs {
  /** Effective workers who have a job. */
  effective: number;
  capital: number;
  scienceLevel: number;
  /** Share of the needed resources and energy available; above 1 counts as 1. */
  supply: number;
}

/** The production formula of section 6, before rounding to money units. */
export function formulaOutput(i: ProductionInputs, s: Settings): number {
  if (!Number.isFinite(i.effective) || i.effective < 0) throw new Error(`Effective workers must be 0 or more: ${i.effective}`);
  if (!Number.isFinite(i.supply) || i.supply < 0) throw new Error(`Supply must be 0 or more: ${i.supply}`);
  return s.productionConstantA * i.effective * capitalBoost(i.capital, i.effective, s) * scienceBoost(i.scienceLevel, s) * Math.min(1, i.supply);
}

/** Jobs in a sector that needs capital = capital ÷ (A × (1 + robotics level ÷ 10)), in whole people, rounded down. */
export function jobsFromCapital(capital: number, roboticsLevel: number, s: Settings): number {
  if (!Number.isFinite(capital) || capital < 0) throw new Error(`Capital must be 0 or more: ${capital}`);
  checkLevel('robotics', roboticsLevel, s.roboticsLevelsToDouble);
  return roundDown(capital / (s.productionConstantA * (1 + roboticsLevel / s.roboticsLevelsToDouble)), 1);
}

/** Who gets the jobs when a sector has more workers than jobs: experts first, then skilled, then unskilled (owner, 22
 *  December 2026). Jobs count people, not effective workers. */
export function employed(workers: Record<SkillKey, number>, jobs: number): Record<SkillKey, number> {
  const expert = Math.min(workers.expert, jobs);
  const skilled = Math.min(workers.skilled, jobs - expert);
  const unskilled = Math.min(workers.unskilled, jobs - expert - skilled);
  return { unskilled, skilled, expert };
}

/** Stage 4, before population changes, so that the workers of the start of the turn produce. One logged "production"
 *  calculation per country; the outputs are kept in country.output until the next turn. */
export function productionStage(state: GameState): void {
  const s = state.settings;
  const unit = unitOf(state, 'money');
  for (const c of state.countries) {
    const id = c.data.id;
    const inputs: Record<string, number> = { constantA: s.productionConstantA };
    const result: Record<string, number> = {};
    const sets: { address: string; value: number }[] = [];
    let total = 0;
    for (const k of economicSectorKeys) {
      let output = 0;
      if (isLabourSector(k)) {
        const w = effectiveWorkers(c, k, s);
        output = roundDown(formulaOutput({ effective: w, capital: c.capital[k], scienceLevel: 0, supply: 1 }, s), unit);
        inputs[`${k}EffectiveWorkers`] = w;
        inputs[`${k}Capital`] = c.capital[k];
        result[k] = output;
      }
      total += output;
      if (output !== c.output[k]) sets.push({ address: `${id}.output.${k}`, value: output });
    }
    result.total = total;
    calculate(state, { rule: 'production', section: '6', subject: id, inputs, result, sets });
  }
}
