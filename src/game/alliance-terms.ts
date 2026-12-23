// What an alliance is and who has one (Phase 9, sections 20 to 22). Apart from alliances.ts, because science, trade and sanctions
// need it too. It imports only types.
import type { Alliance, GameState } from './state.ts';

/** Types built so far. No spying comes in Phase 11, Military in Phase 12. */
export const allianceTypes = ['research', 'trade'] as const;
export type AllianceType = (typeof allianceTypes)[number];

/** The alliance in force between two countries, or null; an open proposal is none. */
export function allianceBetween(state: GameState, a: string, b: string): Alliance | null {
  const found = state.alliances[a < b ? `${a}|${b}` : `${b}|${a}`];
  return found?.status === 2 ? found : null;
}

/** The country's ally of this type, or null. There is never more than one. */
export function allyOf(state: GameState, id: string, type: AllianceType): string | null {
  for (const [pair, a] of Object.entries(state.alliances)) {
    if (a.status !== 2 || a.type !== type) continue;
    const [x, y] = pair.split('|');
    if (x === id) return y;
    if (y === id) return x;
  }
  return null;
}

/** What a Research alliance adds to the country's research speed; 0 without one. */
export function allianceResearchBonus(state: GameState, id: string): number {
  if (allyOf(state, id, 'research') === null) return 0;
  const bonus: number = state.settings.alliances.researchBonus;
  if (!(Number.isFinite(bonus) && bonus >= 0)) throw new Error(`alliances.researchBonus must be 0 or more: ${bonus}`);
  return bonus;
}
