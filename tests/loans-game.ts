// A 20-turn game with the test plan and random loans (src/dev/loan-plan.ts), played twice and checked with formulas written here
// (Phase 10). Used by two test files, so that the games without and with missed instalments run at the same time.
import assert from 'node:assert/strict';
import { position } from '../src/dev/fingerprint.ts';
import { playedGame, testSeed, type LoanChoice } from '../src/dev/planned-turn.ts';
import type { GameState } from '../src/game/state.ts';

interface Known { amount: number; owed: number; interest: number; missed: number; payments: number; neverMissed: boolean }

/** Checks this turn's loan payments against an own record of every loan, kept only from the moves of the ledger. */
function checkTurn(g: GameState, turn: number, loans: Map<string, Known>, interestLastTurn: Map<string, number>, had: Map<string, number>): Map<string, number> {
  const moves = g.ledger.moves.filter((m) => m.turn === turn);
  const entries = g.calcLog.entries.filter((e) => e.turn === turn);
  const of = new Map(entries.map((e) => [e.id, e]));
  const interest = new Map<string, number>();
  const sum = (borrower: string, lender: string, reason: string, rule: string): number =>
    moves.reduce((n, m) => n + (m.from === `${borrower}.money` && m.to === `${lender}.money` && m.reason === reason && of.get(m.calcId as number)?.rule === rule ? m.amount : 0), 0);
  // The money of every country when the instalments begin: at the start of the turn, with all moves before the first of them.
  const first = entries.find((e) => e.rule === 'loanInstalment' || e.rule === 'loanMissed')?.id ?? Infinity;
  const money = new Map(had);
  for (const m of moves) {
    if (m.kind !== 'money' || (m.calcId as number) >= first) continue;
    for (const [address, n] of [[m.from, -m.amount], [m.to, m.amount]] as const) money.set(address.split('.')[0], (money.get(address.split('.')[0]) ?? 0) + n);
  }
  const missed = new Map(entries.filter((e) => e.rule === 'loanMissed').map((e) => [e.subject, e]));
  for (const [key, l] of [...loans]) {
    const [lender, borrower] = key.split('|');
    const costs = Math.floor((l.owed * 7) / 100 + 1e-6);
    const due = Math.min(Math.max(Math.ceil((l.amount * 0.07) / (1 - 1.07 ** -10) - 1e-4), costs), l.owed + costs);
    const paid = Math.min(due, money.get(borrower) as number);
    const rule = paid < due ? 'loanMissed' : 'loanInstalment';
    const onInterest = Math.min(paid, l.interest + costs);
    assert.equal(sum(borrower, lender, 'loan interest', rule), onInterest, `${key}, turn ${turn}: interest`);
    assert.equal(sum(borrower, lender, 'loan repaid', rule), paid - onInterest, `${key}, turn ${turn}: repaid`);
    assert.equal(missed.has(borrower), paid < due, `${key}, turn ${turn}: missed`);
    l.owed += costs - paid;
    l.interest += costs - onInterest;
    l.missed = paid < due ? l.missed + 1 : 0;
    if (paid < due) { l.neverMissed = false; assert.deepEqual([missed.get(borrower)?.result.missed, missed.get(borrower)?.result.absorbed], [l.missed, l.missed >= 3 ? 1 : 0], key); }
    l.payments += 1;
    const [earlyInterest, earlyRepaid] = [sum(borrower, lender, 'loan interest', 'loanRepayment'), sum(borrower, lender, 'loan repaid', 'loanRepayment')];
    assert.equal(earlyInterest, Math.min(l.interest, earlyInterest + earlyRepaid), `${key}, turn ${turn}: interest first`);
    l.owed -= earlyInterest + earlyRepaid;
    l.interest -= earlyInterest;
    assert.ok(l.owed >= 0 && (l.payments <= 10 || !l.neverMissed), key);
    interest.set(lender, (interest.get(lender) ?? 0) + onInterest + earlyInterest);
    if (l.owed === 0) loans.delete(key);
  }
  for (const m of moves) {
    if (m.reason !== 'loan' || m.kind !== 'money') continue;
    const [lender, borrower] = [m.from.split('.')[0], m.to.split('.')[0]];
    assert.ok(![...loans.keys()].some((k) => k.endsWith(`|${borrower}`)), `${borrower} has two loans`);
    loans.set(`${lender}|${borrower}`, { amount: m.amount, owed: m.amount, interest: 0, missed: 0, payments: 0, neverMissed: true });
  }
  const running = Object.entries(g.loans).filter(([, l]) => l.status === 3);
  assert.deepEqual(running.map(([k, l]) => `${k} ${l.owed} ${l.interest} ${l.missed}`).sort(), [...loans].map(([k, l]) => `${k} ${l.owed} ${l.interest} ${l.missed}`).sort());
  // Every money move of a loan belongs to one of these loans, so nothing is paid beside them; none names a department.
  for (const m of moves) if (/^loan( |$)/.test(m.reason) && m.kind === 'money') assert.ok(m.department === undefined && /^loan(Payout|Instalment|Missed|Repayment)$/.test(of.get(m.calcId as number)?.rule ?? ''));
  for (const c of g.countries) {
    const id = c.data.id;
    let owes = 0;
    for (const [k, l] of loans) if (k.endsWith(`|${id}`)) owes += l.owed;
    assert.equal(c.debt, owes, id);
    // Section 11: the national income is the tax, the sales and fees of last turn and the interest.
    let late = 0;
    for (const m of g.ledger.moves) {
      if (m.turn === turn - 1 && m.to === `${id}.money` && !['taxes', 'loan', 'loan repaid', 'loan interest'].includes(m.reason)) late += m.amount;
    }
    const tax = moves.find((m) => m.to === `${id}.money` && m.reason === 'taxes')?.amount ?? 0;
    assert.equal(c.nationalIncome, tax + late + (interestLastTurn.get(id) ?? 0), `${id}, turn ${turn}: national income`);
  }
  for (const e of entries.filter((x) => x.rule === 'loanAnswer' && x.result.agreed === 1)) {
    const l = Object.values(g.loans).find((x) => x.status === 2 && e.note?.includes(`${x.lender} lends ${x.amount} to ${x.borrower}`));
    assert.ok(l !== undefined, e.note);
    const lender = g.countries.find((c) => c.data.id === l.lender) as GameState['countries'][number];
    assert.ok([...lender.landNeighbours, ...lender.seaNeighbours].some((n) => n.id === l.borrower));
    assert.ok(!loans.size || ![...loans.keys()].some((k) => k.endsWith(`|${l.lender}`) || k.endsWith(`|${l.borrower}`)), 'nobody involved has an open loan');
  }
  return interest;
}

/** Plays the game; returns how often each loan rule was used. */
export function loanGame(withLoans: LoanChoice): Record<string, number> {
  const [game, short] = [playedGame(testSeed, true, null, withLoans), playedGame(testSeed, true, undefined, withLoans)];
  const loans = new Map<string, Known>();
  let interest = new Map<string, number>();
  for (let turn = 1; turn <= 20; turn++) {
    const gdp = new Map(game.state.countries.map((c) => [c.data.id, c.gdp]));
    const had = new Map(game.state.countries.map((c) => [c.data.id, c.money]));
    game.play();
    short.play();
    assert.ok(position(game.state) === position(short.state), `turn ${turn} differs`);
    interest = checkTurn(game.state, turn, loans, interest, had);
    for (const l of Object.values(game.state.loans)) if (l.status === 2 || l.offeredTurn === turn) assert.ok(l.amount <= (gdp.get(l.borrower) as number) * 0.3, 'at most 30% of the GDP');
  }
  const used: Record<string, number> = {};
  for (const e of game.state.calcLog.entries) if (e.rule.startsWith('loan')) used[e.rule] = (used[e.rule] ?? 0) + 1;
  used.longRows = game.state.calcLog.entries.filter((e) => e.rule === 'loanMissed' && e.result.absorbed === 1).length;
  used.partlyPaid = game.state.calcLog.entries.filter((e) => e.rule === 'loanMissed' && e.moveIds.length > 1).length;
  return used;
}
