// For tests that give a country money without a tax stage: the economy department may spend all of it (in a game it gets
// its share in stage 2, departments.ts).
import type { GameState } from '../src/game/state.ts';
import { calculate } from '../src/game/calclog.ts';

export function openEconomy(g: GameState, id: string): void {
  const c = g.countries.find((x) => x.data.id === id);
  if (c === undefined) throw new Error(`Unknown country: ${id}`);
  if (c.budget.economy === c.money) return;
  calculate(g, { rule: 'testBudget', section: 'test', subject: id, inputs: {}, result: {}, sets: [{ address: `${id}.budget.economy`, value: c.money }] });
}
