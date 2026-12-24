// The fair score (Phase 12 step 5e-4, section 54; owner, 24 December 2026). It only reads the game: it ranks the countries and decides no
// victory yet (Phase 14). Each part goes from 0 to 100 against the best country of the world, below 0 counts as 0; the score is their
// average. Military and culture join in their phases.
// - economy: half the total GDP, half the GDP per person, so that a small country can lead too;
// - science: the sum of all levels; happiness; relations: the number of countries with a relation of settings.alliances.startRelation or more.
import type { GameState } from './state.ts';

export const scoreParts = ['economy', 'science', 'happiness', 'relations'] as const;
export type ScorePart = (typeof scoreParts)[number];

export interface Score {
  id: string;
  parts: Record<ScorePart, number>;
  /** 0 to 100. */
  score: number;
  /** From 1; equal scores follow the order of the countries. */
  place: number;
}

/** Every value from 0 to 100 against the highest; all 0 when none is above 0. */
function againstBest(values: readonly number[]): number[] {
  const best = Math.max(...values);
  return values.map((v) => (best > 0 && v > 0 ? (100 * v) / best : 0));
}

/** The number of strong relations of every country, in the order of the countries. */
export function strongRelations(state: GameState): number[] {
  const count = new Map<string, number>();
  for (const [pair, r] of Object.entries(state.relations)) if (r >= state.settings.alliances.startRelation) for (const id of pair.split('|')) count.set(id, (count.get(id) ?? 0) + 1);
  return state.countries.map((c) => count.get(c.data.id) ?? 0);
}

/** All countries, the best first. */
export function ranking(state: GameState): Score[] {
  const all = state.countries;
  const total = againstBest(all.map((c) => c.gdp));
  const each = againstBest(all.map((c) => c.gdp / Math.max(1, c.people.children + c.people.workingAge + c.people.elderly)));
  const science = againstBest(all.map((c) => c.science));
  const happiness = againstBest(all.map((c) => c.happiness));
  const relations = againstBest(strongRelations(state));
  const list = all.map((c, i) => {
    const parts = { economy: (total[i] + each[i]) / 2, science: science[i], happiness: happiness[i], relations: relations[i] };
    return { id: c.data.id, parts, score: scoreParts.reduce((n, k) => n + parts[k], 0) / scoreParts.length, place: 0 };
  });
  list.sort((a, b) => b.score - a.score); // keeps the order of equal ones
  list.forEach((x, i) => { x.place = i + 1; });
  return list;
}
