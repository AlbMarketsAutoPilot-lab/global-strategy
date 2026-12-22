// Food (Phase 5 step 4, sections 6, 8 and 53; owner, 22 December 2026). Everyone needs food.perPerson food units a turn.
// - Stage 4, after production and before births and deaths: people eat at home, fish first, then farm food. What is left is
//   the surplus on offer to other countries.
// - Fish stays mining output (mining.ts): it never becomes agriculture output, so it is counted once.
// - Shortage = 1 − (eaten at home + imported) ÷ needed. It acts on births and deaths of the next turn, because trade comes
//   after them; turn 1 is normal.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { unitOf } from './ledger.ts';
import { neutralInputs, type InputsOf } from './population.ts';
import { roundUp } from './use.ts';

/** Food still missing after the meal at home, whole food units. */
export function foodMissing(c: CountryState): number {
  return Math.max(0, c.food.needed - c.food.fish - c.food.farmed);
}

/** The meal at home: one logged "homeFood" calculation, stocks → outside.use. */
export function eatAtHome(state: GameState, c: CountryState): void {
  const s = state.settings;
  const id = c.data.id;
  const unit = unitOf(state, 'food');
  const people = c.people.children + c.people.workingAge + c.people.elderly;
  const needed = roundUp(people * s.food.perPerson, unit);
  const perFish = s.resourceUnits.fishT * s.food.perFishTonne;
  if (!(perFish > 0)) throw new Error('food.perFishTonne must be above 0');
  const fishUnits = Math.min(c.stocks.fishT, roundUp(needed / perFish, unitOf(state, 'fishT')));
  const fish = Math.min(needed, fishUnits * perFish);
  const farmed = Math.min(c.stocks.food, roundUp(needed - fish, unit));
  const moves: { from: string; to: string; amount: number; reason: string }[] = [];
  if (fishUnits > 0) moves.push({ from: `${id}.stocks.fishT`, to: 'outside.use.fishT', amount: fishUnits, reason: 'eaten' });
  if (farmed > 0) moves.push({ from: `${id}.stocks.food`, to: 'outside.use.food', amount: farmed, reason: 'eaten' });
  const sets: { address: string; value: number }[] = [];
  for (const [k, v] of [['needed', needed], ['fish', fish], ['farmed', farmed]] as const) {
    if (v !== c.food[k]) sets.push({ address: `${id}.food.${k}`, value: v });
  }
  calculate(state, { rule: 'homeFood', section: '6', subject: id,
    inputs: { people, perPerson: s.food.perPerson, fishStock: c.stocks.fishT, foodStock: c.stocks.food },
    result: { needed, fishT: fishUnits, fish, farmed, surplus: c.stocks.food - farmed, missing: Math.max(0, needed - fish - farmed) }, moves, sets });
}

/** Records what each country imported and what is still missing: one logged "foodSupply" calculation per country that
 *  misses or missed food. `imported` = food units bought this turn, by country id; they are eaten at once. */
export function countShortage(state: GameState, imported: ReadonlyMap<string, number>): void {
  for (const c of state.countries) {
    const id = c.data.id;
    const got = imported.get(id) ?? 0;
    const missing = foodMissing(c) - got;
    const shortage = c.food.needed > 0 ? Math.max(0, missing) / c.food.needed : 0;
    if (got === 0 && shortage === 0 && c.food.imported === 0 && c.food.shortage === 0) continue;
    const sets: { address: string; value: number }[] = [];
    if (got !== c.food.imported) sets.push({ address: `${id}.food.imported`, value: got });
    if (shortage !== c.food.shortage) sets.push({ address: `${id}.food.shortage`, value: shortage });
    calculate(state, { rule: 'foodSupply', section: '6', subject: id,
      inputs: { needed: c.food.needed, fish: c.food.fish, farmed: c.food.farmed, imported: got }, result: { shortage },
      moves: got > 0 ? [{ from: `${id}.stocks.food`, to: 'outside.use.food', amount: got, reason: 'imported food eaten' }] : [], sets });
  }
}

/** Births and deaths of this turn follow last turn's food shortage (section 8); the other inputs stay neutral until their
 *  phases. */
export function foodInputs(state: GameState): InputsOf {
  const by = new Map<string, number>();
  for (const c of state.countries) by.set(c.data.id, c.food.shortage);
  return (id) => {
    const shortage = by.get(id) ?? 0;
    return { ...neutralInputs, foodRatio: 1 - shortage, foodShortageShare: shortage };
  };
}
