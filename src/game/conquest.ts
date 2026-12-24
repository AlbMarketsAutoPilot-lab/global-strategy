// Conquest (Phase 12 steps 6 and 7, sections 27 to 29, 31, 35.3 and 48; owner, 24 December 2026). The very last part of a turn: a country whose capital fell
// this year becomes part of the winner. What changes is in conquest-terms.ts. Until then the war goes on, so in its last year the loser still
// earns, trades and pays taxes. One place for every conquest.
// Before that, a country that has missed settings.loans.absorbAfter instalments in a row is absorbed by its lender, without a conquest penalty.
// Not in the concept:
// - with several such lenders, the one it owes the most in all takes it, and its debts to the others (if equal, the one with the oldest loan);
// - so a country whose capital falls in the same year goes to its lender; the country that took the capital gets nothing. A country that is absorbed
//   conquers nobody. A lender that is conquered in the same year absorbs first, and then loses everything;
// - one after the other, until no such country is left: the lender of a lender takes all.
import type { GameState, Loan } from './state.ts';
import { calculate } from './calclog.ts';
import { conquestMoves, conquestRule, conquestSets, dataWith, loansAfter, neighboursOf, regionsOf } from './conquest-terms.ts';
import { loansOf } from './loan-terms.ts';

/** Makes one country part of another: after the war between them, or because of missed instalments (`absorbed`). One logged "conquest"
 *  calculation; then the loser leaves the list of countries. */
function conquer(state: GameState, winner: string, loser: string, absorbed: { missed: number; owed: number } | null = null): void {
  const war = Object.entries(state.wars).find(([, w]) => w.attacker === loser || w.defender === loser);
  state.conquered[loser] = { by: winner, conqueror: winner, turn: state.turn, byWar: absorbed === null ? 1 : 0, share: 0 }; // 0 until the calculation sets it
  const { debts, credits } = loansAfter(state, winner, loser);
  const moves = conquestMoves(state, winner, loser);
  const { sets, result } = conquestSets(state, winner, loser);
  calculate(state, { rule: conquestRule, section: '29', subject: winner, inputs: { ...absorbed, ...(war === undefined ? {} : { sinceTurn: war[1].sinceTurn, front: war[1].front }) }, result, moves, sets,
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

/** First every absorption, then every war in which a capital has fallen. */
export function conquestStage(state: GameState): void {
  for (let l = dueLoan(state); l !== null; l = dueLoan(state)) {
    const { lender } = l;
    conquer(state, lender, l.borrower, { missed: l.missed, owed: loansOf(state, l.borrower).reduce((n, x) => n + (x.lender === lender ? x.owed : 0), 0) });
  }
  for (const w of Object.values(state.wars)) {
    if (w.front === 1) conquer(state, w.attacker, w.defender);
    else if (w.front === -1) conquer(state, w.defender, w.attacker);
  }
}
