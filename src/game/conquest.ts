// Conquest (Phase 12 step 6, sections 27 to 29 and 48; owner, 24 December 2026). The very last part of a turn: a country whose capital fell
// this year becomes part of the winner. What changes is in conquest-terms.ts. Until then the war goes on, so in its last year the loser still
// earns, trades and pays taxes. One place for every conquest: absorption after missed instalments comes here too (step 7).
import type { GameState } from './state.ts';
import { calculate } from './calclog.ts';
import { conquestMoves, conquestRule, conquestSets, dataWith, neighboursOf, regionsOf } from './conquest-terms.ts';

/** Makes one country part of another, after the war `key` between them. One logged "conquest" calculation; then the loser leaves the list of countries. */
function conquer(state: GameState, winner: string, loser: string, key: string): void {
  const { sinceTurn, front } = state.wars[key];
  state.conquered[loser] = { by: winner, conqueror: winner, turn: state.turn, byWar: 1, share: 0 }; // 0 until the calculation sets it
  const moves = conquestMoves(state, winner, loser);
  const { sets, result } = conquestSets(state, winner, loser, key);
  calculate(state, { rule: conquestRule, section: '29', subject: winner, inputs: { sinceTurn, front }, result, moves, sets,
    note: `${key.replace('|', ' and ')}: the capital of ${loser} has fallen: ${loser} is now part of ${winner}` });
  for (const id of regionsOf(state, loser)) state.conquered[id].by = winner;
  state.countries.splice(state.countries.findIndex((c) => c.data.id === loser), 1);
  for (const c of state.countries) {
    const id = c.data.id;
    if (id === winner) c.data = dataWith(id, regionsOf(state, id));
    else if (![...c.landNeighbours, ...c.seaNeighbours].some((n) => n.id === loser || n.id === winner)) continue;
    const { land, sea } = neighboursOf(state, id);
    c.landNeighbours = land;
    c.seaNeighbours = sea;
  }
}

/** Every war in which a capital has fallen ends with a conquest. */
export function conquestStage(state: GameState): void {
  for (const [key, w] of Object.entries(state.wars)) {
    if (w.front === 1) conquer(state, w.attacker, w.defender, key);
    else if (w.front === -1) conquer(state, w.defender, w.attacker, key);
  }
}
