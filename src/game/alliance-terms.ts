// What an alliance is, who has one and what it gives (Phase 9, sections 20 to 22). Apart from alliances.ts, because science, production,
// trade and sanctions need it too. It imports only types.
import type { Alliance, GameState } from './state.ts';

export const allianceTypes = ['research', 'trade', 'noSpying', 'military'] as const;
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

/** What a Military alliance adds to the points that a country spends on a military science in which its ally is `ahead` (step 9; section 22): 0
 *  without an ally or when it is not. */
export function allianceMilitaryBonus(state: GameState, id: string, ahead: (ally: string) => boolean): number {
  const ally = allyOf(state, id, 'military');
  if (ally === null || !ahead(ally)) return 0;
  const bonus: number = state.settings.alliances.militaryBonus;
  if (!(Number.isFinite(bonus) && bonus >= 0)) throw new Error(`alliances.militaryBonus must be 0 or more: ${bonus}`);
  return bonus;
}

/** What a Trade alliance adds to the output of the country's trade sector and to its demand limit; 0 without one. */
export function allianceTradeBonus(state: GameState, id: string): number {
  if (allyOf(state, id, 'trade') === null) return 0;
  const bonus: number = state.settings.alliances.tradeBonus;
  if (!(Number.isFinite(bonus) && bonus >= 0)) throw new Error(`alliances.tradeBonus must be 0 or more: ${bonus}`);
  return bonus;
}

/** What a No spying alliance adds to the country's counter-spying; 0 without one. */
export function allianceCounterSpyingBonus(state: GameState, id: string): number {
  if (allyOf(state, id, 'noSpying') === null) return 0;
  const bonus: number = state.settings.alliances.counterSpyingBonus;
  if (!(Number.isFinite(bonus) && bonus >= 0)) throw new Error(`alliances.counterSpyingBonus must be 0 or more: ${bonus}`);
  return bonus;
}

/** The share of the transport cost that two countries pay because of a Trade alliance: 1 without one. */
export function allianceTransportShare(state: GameState, a: string, b: string): number {
  if (allianceBetween(state, a, b)?.type !== 'trade') return 1;
  const share: number = state.settings.alliances.tradeTransportShare;
  if (!(share >= 0 && share <= 1)) throw new Error(`alliances.tradeTransportShare must be from 0 to 1: ${share}`);
  return share;
}
