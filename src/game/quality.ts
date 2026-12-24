// Quality of life (Phase 12 step 5e-4, section 8; owner, 24 December 2026): the fewer people a country has, the better they live and the more
// each of them makes. The factor is worked out once a year in stage 1 from the people at the start of the year (qualityFactor in effects.ts)
// and stands for that whole year in country.qualityOfLife. It multiplies the output per worker of every sector except agriculture, mining and
// energy (boostsOf in effects.ts), and gives or takes happiness (qualityPoints, used in happiness.ts). The tax of turn 1 does not count it.
import type { GameState } from './state.ts';
import { calculate } from './calclog.ts';
import { qualityFactor } from './effects.ts';

/** Stage 1: one logged "qualityOfLife" calculation per country whose factor changes. */
export function qualityStage(state: GameState): void {
  const s = state.settings;
  for (const c of state.countries) {
    const people = c.people.children + c.people.workingAge + c.people.elderly;
    const factor = qualityFactor(people, s);
    if (factor === c.qualityOfLife) continue;
    calculate(state, { rule: 'qualityOfLife', section: '8', subject: c.data.id, inputs: { people, averagePeople: s.qualityOfLife.averagePeople, power: s.qualityOfLife.power, highest: s.qualityOfLife.highest },
      result: { factor }, sets: [{ address: `${c.data.id}.qualityOfLife`, value: factor }] });
  }
}
