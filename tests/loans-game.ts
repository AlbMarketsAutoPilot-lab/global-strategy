// A 20-turn game with the test plan and random loans (src/dev/loan-plan.ts), played twice and checked with formulas written here
// (Phase 10). Used by two test files, so that the games without and with missed instalments run at the same time.
import assert from 'node:assert/strict';
import { position } from '../src/dev/fingerprint.ts';
import { playedGame, testSeed, type LoanChoice, type PlayedGame } from '../src/dev/planned-turn.ts';
import { basePrices } from '../src/game/prices.ts';
import type { GameState } from '../src/game/state.ts';

export interface Known { amount: number; owed: number; interest: number; missed: number; payments: number; neverMissed: boolean }

/** Checks this turn's loan payments against an own record of every loan, kept only from the moves of the ledger. */
function checkPayments(g: GameState, turn: number, loans: Map<string, Known>, interestLastTurn: Map<string, number>, had: Map<string, number>): Map<string, number> {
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

/** What a country has and is before a turn. */
interface Before { money: number; gdp: number; sales: number; income: number }
const before = (g: GameState): Map<string, Before> => new Map(g.countries.map((c) => [c.data.id, { money: c.money, gdp: c.gdp, sales: c.resourceSales, income: c.nationalIncome }]));

/** Payouts and lapsed loans, the promises of the lenders, inflation, taxes and GDP of this turn. `open` = the offers and agreed loans
 *  before the turn. */
function checkRest(g: GameState, turn: number, open: GameState['loans'], had: Map<string, Before>): void {
  const moves = g.ledger.moves.filter((m) => m.turn === turn);
  const entries = g.calcLog.entries.filter((e) => e.turn === turn);
  // Every loan agreed last turn is paid out in full, or lapses because the lender is short; nothing else is paid out.
  const agreed = Object.values(open).filter((l) => l.status === 2);
  const start = entries.find((e) => e.rule === 'loanPayout' || e.rule === 'loanLapse')?.id ?? Infinity;
  const money = new Map([...had].map(([id, b]) => [id, b.money]));
  for (const m of moves) {
    if (m.kind !== 'money' || (m.calcId as number) >= start) continue;
    for (const [address, n] of [[m.from, -m.amount], [m.to, m.amount]] as const) { const id = address.split('.')[0]; money.set(id, (money.get(id) ?? 0) + n); }
  }
  const expected: string[] = [];
  for (const l of agreed) {
    const has = money.get(l.lender) as number;
    if (has < l.amount) {
      assert.ok(entries.some((e) => e.rule === 'loanLapse' && e.subject === l.borrower && e.inputs.lenderMoney === has && e.note?.startsWith(`${l.lender} no longer has the money`)), `turn ${turn}: ${l.lender} is short`);
      continue;
    }
    money.set(l.lender, has - l.amount);
    expected.push(`${l.lender}.money ${l.borrower}.money ${l.amount}`);
  }
  assert.deepEqual(moves.filter((m) => m.reason === 'loan' && m.kind === 'money').map((m) => `${m.from} ${m.to} ${m.amount}`), expected, `turn ${turn}: payouts`);
  // An offer lives until the next turn; promises stay within the national income of the turn they are made.
  for (const l of Object.values(g.loans)) assert.ok(l.status !== 1 || l.offeredTurn === turn, `turn ${turn}: an old offer`);
  for (const c of g.countries) {
    const id = c.data.id;
    // An offer of last turn was measured against last turn's income; whatever is promised now, against this turn's, old offers included.
    let [old, now] = [0, 0];
    for (const l of Object.values(g.loans)) {
      if (l.lender !== id || !(l.status === 2 || (l.status === 1 && l.offeredBy === id))) continue;
      if (l.offeredBy === id && l.offeredTurn < turn) old += l.amount; else now += l.amount;
    }
    assert.ok(old <= (had.get(id) as Before).income && (now === 0 || old + now <= c.nationalIncome), `turn ${turn}: ${id} promises ${old} and ${now} of ${c.nationalIncome}`);
  }
  // Inflation and taxes: a loan and its repayment are neither late money nor taxed.
  const late = new Map<string, number>();
  for (const m of g.ledger.moves) if (m.turn === turn - 1 && m.kind === 'money' && !['taxes', 'loan', 'loan repaid', 'loan interest'].includes(m.reason)) late.set(m.to, (late.get(m.to) ?? 0) + m.amount);
  const got = (id: string, rule: string, key: string): number => entries.find((e) => e.rule === rule && e.subject === id && e.section === '11')?.result[key] ?? 0;
  for (const c of g.countries) {
    if (turn === 1) break;
    const id = c.data.id;
    const b = had.get(id) as Before;
    const reserve = Math.max(0, b.money - (late.get(`${id}.money`) ?? 0));
    assert.ok(Math.abs(got(id, 'reserveInflation', 'lost') - Math.floor(reserve * (b.gdp > 0 ? Math.min(0.5, reserve / b.gdp) : 0.5))) <= 1, `${id}, turn ${turn}: inflation`);
    assert.ok(Math.abs(got(id, 'taxes', 'tax') - Math.floor((b.gdp - b.sales) * c.taxRate + 1e-6)) <= 1, `${id}, turn ${turn}: taxes`);
  }
  // GDP: only what the sectors made, sold and used.
  const paid = new Map(entries.filter((e) => e.rule === 'trade' || e.rule === 'dealTrade' || e.rule === 'foodTrade').map((e) => [e.id, e.result.paid]));
  const flows = new Map<string, { made: number; back: number; sold: number; paid: number }>();
  const at = (address: string) => {
    let f = flows.get(address);
    if (f === undefined) flows.set(address, f = { made: 0, back: 0, sold: 0, paid: 0 });
    return f;
  };
  for (const m of moves) {
    if (m.to.includes('.stocks.') && m.from.startsWith('outside.nature.')) at(m.to).made += m.amount;
    if (m.from.includes('.stocks.') && m.to.startsWith('outside.nature.')) at(m.from).back += m.amount;
    if (m.from.includes('.stocks.') && m.to.includes('.stocks.')) { at(m.from).sold += m.amount; at(m.from).paid += paid.get(m.calcId as number) as number; }
  }
  const value = new Map<string, number>();
  const prices = basePrices(g) as Record<string, number | undefined>;
  for (const [address, f] of flows) {
    const [id, , good] = address.split('.');
    const price = prices[good];
    if (price === undefined) continue;
    const kept = Math.max(0, f.made - f.back);
    const sold = Math.min(f.sold, kept);
    value.set(id, (value.get(id) ?? 0) + (kept - sold) * price + (f.sold > 0 ? (f.paid * sold) / f.sold : 0));
  }
  for (const c of g.countries) {
    let n = value.get(c.data.id) ?? 0;
    for (const k of ['energy', 'industry', 'manufacturing', 'services', 'tourism', 'trade', 'finance'] as const) n += c.output[k];
    assert.ok(Math.abs(c.gdp - n) <= 3, `${c.data.id}, turn ${turn}: GDP ${c.gdp}, ${n} expected`);
  }
}

/** Plays 20 turns and checks each of them; `each` runs after every turn. */
export function playChecked(game: PlayedGame, each: (turn: number) => void = () => {}): void {
  const g = game.state;
  const loans = new Map<string, Known>();
  let interest = new Map<string, number>();
  for (let turn = 1; turn <= 20; turn++) {
    const had = before(g);
    const open = structuredClone(g.loans);
    game.play();
    each(turn);
    interest = checkPayments(g, turn, loans, interest, new Map([...had].map(([id, b]) => [id, b.money])));
    checkRest(g, turn, open, had);
    let owed = 0;
    for (const l of loans.values()) owed += l.owed;
    assert.equal(0 - (g.ledger.outside['outside.credit.debt'] ?? 0), owed, `turn ${turn}: all debts together`);
    for (const l of Object.values(g.loans)) if (l.status === 2 || l.offeredTurn === turn) assert.ok(l.amount <= (had.get(l.borrower) as Before).gdp * 0.3, 'at most 30% of the GDP');
  }
}

/** World GDP and reserve in billions. */
export const world = (g: GameState): number[] => [g.countries.reduce((n, c) => n + c.gdp, 0), g.countries.reduce((n, c) => n + c.money, 0)].map((n) => Math.round(n / 1e9));

/** Plays the game; returns how often each loan rule was used. */
export function loanGame(withLoans: LoanChoice, known: number[]): Record<string, number> {
  const [game, short] = [playedGame(testSeed, true, null, withLoans), playedGame(testSeed, true, undefined, withLoans)];
  playChecked(game, (turn) => {
    short.play();
    assert.ok(position(game.state) === position(short.state), `turn ${turn} differs`);
  });
  assert.deepEqual(world(game.state), known);
  const used: Record<string, number> = {};
  for (const e of game.state.calcLog.entries) if (e.rule.startsWith('loan')) used[e.rule] = (used[e.rule] ?? 0) + 1;
  used.longRows = game.state.calcLog.entries.filter((e) => e.rule === 'loanMissed' && e.result.absorbed === 1).length;
  used.partlyPaid = game.state.calcLog.entries.filter((e) => e.rule === 'loanMissed' && e.moveIds.length > 1).length;
  return used;
}
