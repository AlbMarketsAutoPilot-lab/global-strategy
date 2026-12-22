// Production (Phase 5, sections 6 and 7). Step 1: output from labour alone, the turn-1 rule of section 7: constant A ×
// effective workers, in agriculture and services. The other economic sectors need capital for their jobs (section 6)
// and give nothing without it; the capital, science and supply parts of the formula come in steps 2 and 3. Workers in
// the military, administration, research and teaching, students and unassigned workers produce no output. GDP stays 0
// until step 5 adds the sectors up.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import { economicSectorKeys, roundDown, skillKeys, unitOf, type EconomicSectorKey, type SectorKey } from './ledger.ts';

/** The sectors that can always take workers and need no capital for jobs (section 6). */
export const labourSectors: readonly EconomicSectorKey[] = ['agriculture', 'services'];

/** Workers of one sector weighted by skill: unskilled ×1, skilled ×2, expert ×3 (section 6). */
export function effectiveWorkers(c: CountryState, sector: SectorKey, s: Settings): number {
  let n = 0;
  for (const k of skillKeys) n += c.jobs[k][sector] * s.skillProductivity[k];
  return n;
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
      if (labourSectors.includes(k)) {
        const w = effectiveWorkers(c, k, s);
        output = roundDown(s.productionConstantA * w, unit);
        inputs[`${k}EffectiveWorkers`] = w;
        result[k] = output;
      }
      total += output;
      if (output !== c.output[k]) sets.push({ address: `${id}.output.${k}`, value: output });
    }
    result.total = total;
    calculate(state, { rule: 'production', section: '7', subject: id, inputs, result, sets });
  }
}
