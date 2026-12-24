// The fixed terms of atomic bombs (Phase 12 step 8, sections 47 to 49; owner, 24 December 2026): what arrives, what is left after it, how long the
// harvests suffer and what a user pays. It only reads; bombs.ts makes the changes. What a bomb needs, its price and its upkeep are in
// satellite-terms.ts (kind 'atomic').
// Not in the concept:
// - every bomb takes its share of what the one before left, also the harvests of the bombed country and of the world, so nothing reaches 0;
// - the harvests suffer from the year after the bomb, because the food of its own year is grown already; fish does not suffer;
// - the relation and the happiness suffer from the year of the bomb on; a second use starts the years again but does not add up;
// - a country that only answers a strike in the same year pays nothing for it.
import type { Bombing, GameState } from './state.ts';
import type { Settings } from './settings.ts';
import type { CountryState } from './world-turn1.ts';
import { countries140 } from '../data/countries140.ts';

const farmland = new Map(countries140.map((c) => [c.id, c.farmlandHa]));

/** What is left after n bombs that each take `share` of what is there. Repeated multiplication, so that every machine gets the same number. */
export function leftAfter(n: number, share: number): number {
  let left = 1;
  for (let i = 0; i < n; i++) left *= 1 - share;
  return left;
}

function checkBombSettings(s: Settings): void {
  const b = s.atomicBombs;
  for (const k of ['forces', 'people', 'economy', 'food', 'worldFood', 'perSatellite'] as const) if (!(b[k] >= 0 && b[k] <= 1)) throw new Error(`atomicBombs.${k} must be from 0 to 1: ${b[k]}`);
  for (const k of ['foodTurns', 'worldFrom', 'worldWindow', 'worldTurns', 'relationPenalty', 'relationTurns', 'unhappiness', 'unhappyTurns', 'mostSatellites'] as const) if (!(Number.isSafeInteger(b[k]) && b[k] >= 0)) throw new Error(`atomicBombs.${k} must be a whole number, 0 or more: ${b[k]}`);
}

/** One side's strike: bombs that start, the share that air defence shoots down, those that satellites stop, and the whole bombs that arrive.
 *  `bombers` and `airDefence` = units × the strength of one. */
export function strike(bombs: number, bombers: number, airDefence: number, satellites: number, s: Settings): { shot: number; stopped: number; arrived: number } {
  checkBombSettings(s);
  const { perSatellite, mostSatellites } = s.atomicBombs;
  const shot = airDefence > 0 ? s.war.airDefenceLoss * (airDefence / (airDefence + bombers)) : 0;
  const stopped = Math.min(1, perSatellite * Math.min(satellites, mostSatellites));
  return { shot, stopped, arrived: Math.min(bombs, Math.floor(bombs * (1 - shot) * (1 - stopped) + 0.5 + 1e-9)) };
}

const uses = (state: GameState): Bombing[] => Object.values(state.bombings);

/** How many of the bombs of each turn count for the harvests of the whole world: from the third one within ten turns. */
export function worldBombs(state: GameState): Map<number, number> {
  const { worldFrom, worldWindow } = state.settings.atomicBombs;
  const byTurn = new Map<number, number>();
  for (const x of uses(state)) if (x.arrived > 0) byTurn.set(x.turn, (byTurn.get(x.turn) ?? 0) + x.arrived);
  const out = new Map<number, number>();
  for (const [turn, n] of byTurn) {
    let before = 0;
    for (const [t, m] of byTurn) if (t < turn && turn - t < worldWindow) before += m;
    const counted = Math.min(n, Math.max(0, before + n - (worldFrom - 1)));
    if (counted > 0) out.set(turn, counted);
  }
  return out;
}

/** What the harvests of all countries are multiplied by this turn. */
export function worldHarvest(state: GameState): number {
  const { worldFood, worldTurns } = state.settings.atomicBombs;
  let n = 0;
  for (const [turn, counted] of worldBombs(state)) if (turn < state.turn && state.turn - turn <= worldTurns) n += counted;
  return leftAfter(n, worldFood);
}

/** What the bombs on its own land leave of a country's harvest this turn: by farmland, because after a conquest only the bombed part suffers.
 *  `parts` = the country and its regions. */
export function ownHarvest(state: GameState, parts: readonly string[]): number {
  const { food, foodTurns } = state.settings.atomicBombs;
  const now = uses(state).filter((x) => x.arrived > 0 && x.turn < state.turn && state.turn - x.turn <= foodTurns);
  if (now.length === 0) return 1;
  let land = 0;
  let left = 0;
  for (const p of parts) {
    const hit = now.reduce((n, x) => n + (x.land.includes(p) ? x.arrived : 0), 0);
    const ha = farmland.get(p) ?? 0;
    land += ha;
    left += ha * leftAfter(hit, food);
  }
  return land > 0 ? left / land : 1;
}

/** What a country pays this turn for having used bombs first: points off the relation target with every other country and off happiness, and the
 *  turns each still lasts after this one. */
export function userPenalty(state: GameState, id: string, turn = state.turn): { relation: number; happiness: number; relationLeft: number; happinessLeft: number } {
  const { relationPenalty, relationTurns, unhappiness, unhappyTurns } = state.settings.atomicBombs;
  let last = -Infinity;
  for (const x of uses(state)) if (x.by === id && !x.answer && x.turn <= turn) last = Math.max(last, x.turn);
  const [r, h] = [Math.max(0, last + relationTurns - turn), Math.max(0, last + unhappyTurns - turn)]; // turns left with this one
  return { relation: r > 0 ? relationPenalty : 0, happiness: h > 0 ? unhappiness : 0, relationLeft: Math.max(0, r - 1), happinessLeft: Math.max(0, h - 1) };
}

/** Bombs that can start this year: built before it, each with a bomber that can fight. */
export const usableBombs = (c: Pick<CountryState, 'atomicBombs'>, built: number, bombers: number): number => Math.max(0, Math.min(c.atomicBombs - built, bombers));
