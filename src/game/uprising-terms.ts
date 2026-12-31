// The fixed terms of an uprising in a conquered country (Phase 12 step 12, section 48; owner, 31 December 2026): fighters, their share of the
// economy, the split of the conqueror's ground forces, and the sums of one year's battle. Nothing here changes the game (uprisings.ts does).
// Only type imports, so that every file can use it. The front is the share of the old country that the fighters hold: 1 = it is free, 0 = beaten.
import type { Settings } from './settings.ts';
import type { GameState, Uprising } from './state.ts';
import type { CountryState } from './world-turn1.ts';

export const uprisingFields = ['angry', 'fighters', 'front', 'years', 'rest', 'army'] as const;
export type UprisingField = (typeof uprisingFields)[number];

/** The regions of a country in which people fight now, in the order in which they were conquered. */
export const risingIn = (state: GameState, id: string): { region: string; u: Uprising }[] =>
  Object.keys(state.conquered).filter((r) => state.conquered[r].by === id && (state.uprisings[r]?.fighters ?? 0) > 0).map((region) => ({ region, u: state.uprisings[region] }));

/** The places that fighters come from: the nine economic sectors, and workers without a place. Staff, soldiers, scientists and students do not fight. */
export const fighterPlaces = ['unassigned', 'agriculture', 'industry', 'manufacturing', 'energy', 'mining', 'services', 'tourism', 'trade', 'finance'] as const;
export const fighterPool = (c: CountryState): number => [c.jobs.unskilled, c.jobs.skilled, c.jobs.expert].reduce((n, p) => n + fighterPlaces.reduce((m, k) => m + p[k], 0), 0);

/** Share of every economic sector that stands still because its workers fight. It works like a strike, but costs exactly their own part. */
export function fightingShare(state: GameState, c: CountryState): number {
  let fighters = 0;
  for (const { u } of risingIn(state, c.data.id)) fighters += u.fighters;
  const pool = fighterPool(c);
  return fighters === 0 || pool === 0 ? 0 : Math.min(0.9, fighters / pool);
}

/** The share of all ground forces that fights uprisings this year, by this year's split; they are at no other front. */
export const awayShare = (state: GameState, id: string): number => Math.min(1, risingIn(state, id).reduce((n, { u }) => n + u.army, 0));

/** People who fight as units of ground forces with their morale. */
export const fighterStrength = (fighters: number, s: Settings): number => (fighters / s.war.uprising.fightersPerUnit) * s.war.uprising.morale;

/** One year's battle: only ground forces, without plans. `units` × `each` = the strength of the conqueror's troops. The front moves and both sides lose
 *  as in a war (section 48). */
export function uprisingBattle(fighters: number, front: number, units: number, each: number, s: Settings): { share: number; front: number; fightersLost: number; unitsLost: number } {
  const [own, theirs] = [units * each, fighterStrength(fighters, s)];
  const all = own + theirs;
  const share = all > 0 ? theirs / all : 0.5;
  const lost = (n: number, enemy: number): number => (all > 0 ? Math.min(n, Math.round((n * s.war.groundLoss * enemy) / all)) : 0);
  return { share, front: Math.max(0, Math.min(1, front + s.war.frontSpeed * (share - 0.5))), fightersLost: lost(fighters, own), unitsLost: lost(units, theirs) };
}
