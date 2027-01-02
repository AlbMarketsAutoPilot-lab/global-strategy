// Trial observers only. Never mutate a game or change the information available to a robot.
import { ranking } from '../src/game/score.ts';
import type { GameState } from '../src/game/state.ts';
import { conquestRule } from '../src/game/conquest-terms.ts';

/** Concept §54. Experimental treaty thresholds must not change the yardstick. */
export function trialRanking(g: GameState) {
  return ranking({ ...g, settings: { ...g.settings, alliances: { ...g.settings.alliances, startRelation: 50 } } });
}

export class TrialHistory {
  accepted = 0;
  refused = 0;
  ended = 0;
  years = 0;
  overFive = 0;
  longest = 0;
  firstLoss = new Map<string, number>();

  observe(turn: number, g: Pick<GameState, 'calcLog' | 'wars' | 'conquered'>): void {
    for (const e of g.calcLog.entries) {
      if (e.turn !== turn) continue; // the rolling log includes the previous year
      if (e.rule === 'warDeclared') {
        if (e.result.refused === 0) this.accepted++;
        else if (e.result.refused === 1) this.refused++;
        else throw new Error('Missing war declaration outcome');
      }
      if (e.rule !== 'peace' && e.rule !== conquestRule) continue;
      // A conquest or absorption can close several fronts in one calculation.
      for (const [key, start] of Object.entries(e.inputs)) {
        if (key !== 'sinceTurn' && !key.startsWith('sinceTurn.')) continue;
        const years = turn - start;
        this.ended++;
        this.years += years;
        if (years > 5) this.overFive++;
        this.longest = Math.max(this.longest, years);
      }
    }
    for (const w of Object.values(g.wars)) this.longest = Math.max(this.longest, turn - w.sinceTurn);
    for (const [id, loss] of Object.entries(g.conquered)) {
      if (!this.firstLoss.has(id)) this.firstLoss.set(id, loss.turn);
    }
  }

  losses(through: number, group?: ReadonlySet<string>): number {
    return [...this.firstLoss].filter(([id, turn]) => turn <= through && (!group || group.has(id))).length;
  }
}

/** Relative rank from first (0) to last (1). Missing groups have no rank. */
export function relativePlace(ids: string[], places: Map<string, number>): number {
  if (!ids.length) return NaN;
  return ids.reduce((sum, id) => sum + (places.get(id)! - 1), 0) / ids.length / Math.max(1, places.size - 1);
}
