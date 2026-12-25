// Conquest (Phase 12 steps 6 and 7, sections 27 to 29, 31, 35.3 and 48; owner, 24 December 2026). The very last part of a turn: a country whose capital fell
// this year becomes part of the winner. What changes is in conquest-terms.ts. Until then the war goes on, so in its last year the loser still
// earns, trades and pays taxes. One place for every conquest.
// Before that, a country that has missed settings.loans.absorbAfter instalments in a row is absorbed by its lender, without a conquest penalty.
// Not in the concept:
// - with several such lenders, the one it owes the most in all takes it, and its debts to the others (if equal, the one with the oldest loan);
// - so a country whose capital falls in the same year goes to its lender; the country that took the capital gets nothing. A country that is absorbed
//   conquers nobody. A lender that is conquered in the same year absorbs first, and then loses everything;
// - one after the other, until no such country is left: the lender of a lender takes all.
import type { GameState, Loan, War } from './state.ts';
import { calculate } from './calclog.ts';
import { conquestMoves, conquestRule, conquestSets, dataWith, loansAfter, neighboursOf, regionsOf } from './conquest-terms.ts';
import { loansOf } from './loan-terms.ts';
import { endHelp, endSupport } from './peace.ts';
import { hasFallen, helperOf, lostShare, oldestWar, supporterOf } from './war-terms.ts';
import { settleWars, warsNow } from './war-results.ts';

/** Makes one country part of another: after the war between them, or because of missed instalments (`absorbed`). One logged "conquest"
 *  calculation; then the loser leaves the list of countries. */
function conquer(state: GameState, winner: string, loser: string, absorbed: { missed: number; owed: number } | null = null): void {
  // The allies beside it and beside its enemies go home, and it fights beside nobody any more (steps 9 and 9c).
  for (const w of Object.values(state.wars)) {
    const why = `${loser} is no country any more`;
    if (w.attacker === loser || w.defender === loser) { endHelp(state, w, why, loser); endSupport(state, w, why, loser); }
    else if (helperOf(w) === loser) endHelp(state, w, why, loser);
    else if (supporterOf(w) === loser) endSupport(state, w, why, loser);
  }
  const wars = Object.entries(state.wars).filter(([, w]) => w.attacker === loser || w.defender === loser);
  const war = wars.find(([, w]) => w.attacker === winner || w.defender === winner) ?? wars[0];
  state.conquered[loser] = { by: winner, conqueror: winner, turn: state.turn, byWar: absorbed === null ? 1 : 0, share: 0 }; // 0 until the calculation sets it
  const { debts, credits } = loansAfter(state, winner, loser);
  const moves = conquestMoves(state, winner, loser);
  const { sets, result } = conquestSets(state, winner, loser);
  calculate(state, { rule: conquestRule, section: '29', subject: winner, inputs: { ...absorbed, ...(war === undefined ? {} : { sinceTurn: war[1].sinceTurn, front: war[1].front }), ...Object.fromEntries(wars.filter((w) => w !== war).flatMap(([k, w]) => [[`sinceTurn.${k}`, w.sinceTurn], [`front.${k}`, w.front]])) }, result, moves, sets,
    note: `${absorbed === null && war !== undefined ? war[0].replace('|', ' and ') : `${winner} and ${loser}`}: ${absorbed === null ? `the capital of ${loser} has fallen` : `${absorbed.missed} missed instalments in a row`}: ${loser} is now part of ${winner}` });
  for (const x of debts) x.borrower = winner;
  for (const x of credits) x.lender = winner;
  for (const id of regionsOf(state, loser)) state.conquered[id].by = winner;
  state.countries.splice(state.countries.findIndex((c) => c.data.id === loser), 1);
  for (const c of state.countries) {
    const id = c.data.id;
    if (id === winner) c.data = dataWith(id, regionsOf(state, id));
    else if (![...c.landNeighbours, ...c.seaNeighbours].some((n) => n.id === loser)) continue;
    const { land, sea } = neighboursOf(state, id);
    c.landNeighbours = land;
    c.seaNeighbours = sea;
  }
}

/** The loan whose lender absorbs its borrower next, or null. */
function dueLoan(state: GameState): Loan | null {
  const due = Object.values(state.loans).filter((l) => l.status === 3 && l.missed >= state.settings.loans.absorbAfter).sort((a, b) => a.offeredTurn - b.offeredTurn);
  if (due.length === 0) return null;
  const all = (l: Loan): number => loansOf(state, l.borrower).reduce((n, x) => n + (x.lender === l.lender ? x.owed : 0), 0);
  return due.filter((l) => l.borrower === due[0].borrower).reduce((best, l) => (all(l) > all(best) ? l : best));
}

/** The next country whose capital has fallen and who conquers it, or null (steps 9 and 9b; owner, 25 December 2026). First the one that has lost most; if equal,
 *  the one that declared its oldest war. The enemy of its oldest war gets everything, however much others hold (oldestWar in war-terms.ts). */
function nextFallen(state: GameState): { winner: string; loser: string } | null {
  let best: { winner: string; loser: string; lost: number; led: boolean } | null = null;
  for (const c of state.countries) {
    const loser = c.data.id;
    if (!hasFallen(state, loser)) continue;
    const war = oldestWar(state, loser) as War;
    const x = { winner: war.attacker === loser ? war.defender : war.attacker, loser, lost: lostShare(state, loser), led: war.attacker === loser };
    if (best === null || x.lost > best.lost + 1e-9 || (x.lost > best.lost - 1e-9 && x.led && !best.led)) best = x;
  }
  return best;
}

/** First every absorption, then every country whose capital has fallen, one after the other: with a country its wars are gone, so another one that it had
 *  taken the same year is saved. At the very end the results of all wars that ended this year (war-results.ts). */
export function conquestStage(state: GameState): void {
  const before = warsNow(state);
  for (let l = dueLoan(state); l !== null; l = dueLoan(state)) {
    const { lender } = l;
    conquer(state, lender, l.borrower, { missed: l.missed, owed: loansOf(state, l.borrower).reduce((n, x) => n + (x.lender === lender ? x.owed : 0), 0) });
  }
  for (let x = nextFallen(state); x !== null; x = nextFallen(state)) conquer(state, x.winner, x.loser);
  settleWars(state, before);
}
