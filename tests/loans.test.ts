// Loans between countries (Phase 10): the calculation, orders and refusals, payout, instalments, early repayment, missed
// instalments, income, the checks and the yearly report. Whole games with random loans: loans-game.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState, type Loan } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings } from '../src/game/settings.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { calcSnapshot, calculate, checkCalcLog, valueAt, type Calculation } from '../src/game/calclog.ts';
import { departmentStage } from '../src/game/departments.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { instalmentOf, paymentOf, payoutMoves, repayMoves } from '../src/game/loan-terms.ts';
import { checkLoans, highestLoan, lendingLeft, loanPaymentStage, loanStage, type LoanOrder, type LoanResult } from '../src/game/loans.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { position } from '../src/dev/fingerprint.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const billion = 1_000_000_000;

/** Runs something and checks the accounts, the log and the loans. */
function checked<T>(g: GameState, run: () => T): T {
  const [l, v] = [snapshot(g), calcSnapshot(g)];
  const out = run();
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g), ...checkLoans(g)], []);
  return out;
}
const short = (res: LoanResult[]): string[] => res.map((r) => `${r.countryId} ${r.what}${r.with === '' ? '' : ` ${r.with}`}${r.refusal === '' ? '' : `: ${r.refusal}`}`);
const meet = (g: GameState, orders: Record<string, LoanOrder> = {}): string[] => short(checked(g, () => loanStage(g, (id) => orders[id] ?? null)));
const pay = (g: GameState, repay: Record<string, number> = {}): string[] => short(checked(g, () => loanPaymentStage(g, (id) => repay[id] ?? null)));
/** Gives a country money, GDP and national income. */
function rich(g: GameState, id: string, money: number, gdp: number, nationalIncome: number): void {
  calculate(g, { rule: 'testMoney', section: 'test', subject: id, inputs: {}, result: {}, moves: money === 0 ? [] : [{ from: 'outside.economy.money', to: `${id}.money`, amount: money, reason: 'test' }],
    sets: [{ address: `${id}.gdp`, value: gdp }, { address: `${id}.nationalIncome`, value: nationalIncome }] });
}
/** Turn 2: Spain, France, Portugal and Morocco each with a GDP of 10 billion and 5 billion of money and income. */
function start(): GameState {
  const g = newGame(1);
  g.turn = 2;
  for (const id of ['spain', 'france', 'portugal', 'morocco']) rich(g, id, 5 * billion, 10 * billion, 5 * billion);
  return g;
}
/** France has lent this to Spain, paid out on turn 3; it is now turn 4. */
function lent(amount: number): GameState {
  const g = start();
  meet(g, { france: { offer: [{ to: 'spain', amount }] }, spain: {} });
  g.turn = 3;
  assert.deepEqual(meet(g, { spain: { accept: ['france'] }, france: {} }), ['spain accept france']);
  pay(g);
  g.turn = 4;
  return g;
}
const loan = (g: GameState): Loan => g.loans['france|spain'];
const last = (g: GameState, rule: string) => g.calcLog.entries.filter((e) => e.rule === rule).at(-1);

test('the calculation: ten equal instalments, interest on what is still owed, the last payment settles the rest', () => {
  // Written separately: the closed formula with a power instead of repeated multiplication.
  for (const amount of [billion, 100, 1, 7, 123_456_789_012]) {
    assert.equal(instalmentOf(amount, settings), Math.ceil((amount * 0.07) / (1 - 1.07 ** -10)));
  }
  // Never more than ten payments, whatever the amount.
  for (let i = 1; i <= 2000; i++) {
    const x = { amount: Math.floor(1.0137 ** i * i) } as Loan;
    x.interest = 0;
    if (x.amount > 1e14) break;
    x.owed = x.amount;
    let n = 0;
    for (; x.owed > 0; n++) x.owed -= paymentOf(x, settings, Infinity).repaid;
    assert.ok(n <= 10, `${x.amount}: ${n} payments`);
  }
  const l: Loan = { lender: 'france', borrower: 'spain', amount: billion, offeredBy: 'spain', offeredTurn: 1, status: 3, owed: billion, interest: 0, missed: 0 };
  const paid: number[] = [];
  const owed: number[] = [];
  while (l.owed > 0) {
    const p = paymentOf(l, settings, 5 * billion);
    assert.equal(p.interest, Math.floor((l.owed * 7) / 100));
    l.owed -= p.repaid;
    paid.push(p.interest + p.repaid);
    owed.push(l.owed);
  }
  assert.deepEqual(paid, [...Array(9).fill(142_377_503), 142_377_493]);
  assert.deepEqual([owed[0], owed[1], owed[8], owed[9]], [927_622_497, 850_178_568, 133_063_078, 0]);
  assert.equal(paid.reduce((a, b) => a + b), 1_423_775_020);
});

test('an offer is agreed next turn, paid out in stage 2 of the turn after, and repaid from then on', () => {
  const g = start();
  assert.deepEqual(meet(g, { france: { offer: [{ to: 'spain', amount: billion }] }, spain: {} }), ['france offer spain']);
  assert.deepEqual(g.loans, { 'france|spain': { lender: 'france', borrower: 'spain', amount: billion, offeredBy: 'france', offeredTurn: 2, status: 1, owed: 0, interest: 0, missed: 0 } });
  pay(g); // an offer pays nothing
  g.turn = 3;
  assert.deepEqual(meet(g, { spain: { accept: ['france'] }, france: {} }), ['spain accept france']);
  assert.deepEqual([loan(g).status, get(g, 'spain').debt, get(g, 'spain').money], [2, 0, 5 * billion]);
  g.turn = 4;
  assert.deepEqual(pay(g), []);
  assert.deepEqual([loan(g).status, loan(g).owed, get(g, 'spain').debt, get(g, 'spain').money, get(g, 'france').money], [3, billion, billion, 6 * billion, 4 * billion]);
  assert.equal(last(g, 'loanInstalment'), undefined); // not in the turn of the payout
  checked(g, () => departmentStage(g));
  assert.equal(get(g, 'spain').budget.economy, Math.floor(6 * billion * 0.4)); // the departments share it out
  assert.match(String(stages.taxesAndBudget), /inflationStage.*systemStage.*taxStage.*loanPaymentStage.*departmentStage/);
  assert.match(String(stages.internationalActions), /sanctionStage.*dealStage.*loanStage/);
  let turns = 0;
  while (g.loans['france|spain'] !== undefined) {
    g.turn += 1;
    pay(g);
    turns += 1;
  }
  assert.equal(turns, 10);
  assert.deepEqual([get(g, 'spain').debt, get(g, 'spain').money, get(g, 'france').money], [0, 6 * billion - 1_423_775_020, 4 * billion + 1_423_775_020]);
  assert.equal(valueAt(g, 'world.loans.france|spain.owed'), 0);
  assert.deepEqual(last(g, 'loanInstalment')?.result, { interest: 9_314_415, repaid: 133_063_078, stillOwed: 0 });
  g.turn += 1; // now it can borrow again
  assert.deepEqual(meet(g, { spain: { ask: [{ from: 'france', amount: 5 }] }, france: {} }), ['spain ask france']);
});

test('a request works the same way; offers can be taken back, refused, or lapse after the next turn', () => {
  const g = start();
  const ask = { ask: [{ from: 'france', amount: billion }] };
  assert.deepEqual(meet(g, { spain: ask, france: {} }), ['spain ask france']);
  g.turn = 3;
  assert.deepEqual(meet(g, { spain: {}, france: { accept: ['spain'] } }), ['france accept spain']);
  assert.equal(loan(g).status, 2);
  for (const [orders, expected] of [
    [{ spain: { withdraw: ['france'] }, france: { accept: ['spain'] } }, ['spain withdraw france', 'france accept spain: there is no open offer or request between it and spain']],
    [{ spain: {}, france: { refuse: ['spain'] } }, ['france refuse spain']],
    [{ spain: {}, france: {} }, []],
  ] as const) {
    const h = start();
    meet(h, { spain: ask, france: {} });
    h.turn = 3;
    assert.deepEqual(meet(h, orders), expected);
    assert.deepEqual(h.loans, {});
  }
  const h = start(); // a country without its own orders refuses at once, as lender and as borrower
  assert.deepEqual(meet(h, { spain: { ...ask, offer: [{ to: 'portugal', amount: 5 }] } }), ['spain offer portugal', 'spain ask france', 'portugal refuse spain', 'france refuse spain']);
  assert.deepEqual(h.loans, {});
});

test('every order that is not allowed is refused with its reason and changes nothing', () => {
  const g = start();
  const no = (h: GameState, id: string, o: LoanOrder, reason: string): void => {
    const before = JSON.stringify([h.loans, h.countries]);
    const own = Object.fromEntries(h.countries.map((c) => [c.data.id, {}])) as Record<string, LoanOrder>;
    const [res, ...more] = meet(h, { ...own, [id]: o });
    assert.deepEqual([res.slice(res.indexOf(': ') + 2), more], [reason, []]);
    assert.equal(JSON.stringify([h.loans, h.countries]), before);
    assert.match(h.calcLog.entries.at(-1)?.note ?? '', /^refused: /);
  };
  no(g, 'spain', { offer: [{ to: 'spain', amount: 5 }] }, 'a country cannot make a loan with itself');
  no(g, 'spain', { ask: [{ from: 'atlantis', amount: 5 }] }, 'unknown country: atlantis');
  no(g, 'france', { offer: [{ to: 'china', amount: 5 }] }, 'france and china are not neighbours');
  for (const amount of [0, -5, 1.5, NaN]) no(g, 'france', { offer: [{ to: 'spain', amount }] }, `the amount must be more than 0 and a whole multiple of 1: ${amount}`);
  assert.equal(highestLoan(g, get(g, 'spain')), 3 * billion);
  no(g, 'spain', { ask: [{ from: 'france', amount: 3 * billion + 1 }] }, 'more than spain may borrow, 3000000000');
  for (const what of ['withdraw', 'refuse', 'accept'] as const) no(g, 'spain', { [what]: ['france'] }, 'there is no open offer or request between it and france');
  const poor = newGame(1); // turn 1: no GDP yet
  no(poor, 'spain', { ask: [{ from: 'france', amount: 1 }] }, 'more than spain may borrow, 0');
  const small = start();
  calculate(small, { rule: 'testIncome', section: 'test', subject: 'france', inputs: {}, result: {}, sets: [{ address: 'france.nationalIncome', value: 2 * billion }] });
  no(small, 'france', { offer: [{ to: 'spain', amount: 2 * billion + 1 }] }, 'more than france can still promise of its national income, 2000000000');
  meet(small, { spain: { ask: [{ from: 'france', amount: 3 * billion }] }, france: {} }); // asking may be above it, agreeing not
  no(small, 'france', { accept: ['spain'] }, 'more than france can still promise of its national income, 2000000000');

  meet(g, { france: { offer: [{ to: 'spain', amount: 2 * billion }] }, spain: {} });
  assert.equal(lendingLeft(g, get(g, 'france')), 3 * billion);
  no(g, 'spain', { ask: [{ from: 'france', amount: 5 }] }, 'there is already an open offer or request between the two, by france');
  no(g, 'france', { accept: ['spain'] }, 'a country cannot answer its own offer');
  no(g, 'france', { refuse: ['spain'] }, 'a country cannot answer its own offer');
  no(g, 'spain', { withdraw: ['france'] }, 'france made it: refuse it instead');
  meet(g, { portugal: { offer: [{ to: 'spain', amount: 5 }] }, spain: {}, france: {} });
  assert.deepEqual(meet(g, { spain: { accept: ['france', 'portugal'] }, portugal: {}, france: {} }), ['spain accept france', 'spain accept portugal: spain already has a loan']);
  no(g, 'morocco', { offer: [{ to: 'spain', amount: 5 }] }, 'spain already has a loan');
  no(g, 'spain', { offer: [{ to: 'morocco', amount: 5 }] }, 'spain has an open loan and cannot lend');
  assert.equal(lendingLeft(g, get(g, 'france')), 3 * billion); // what is agreed still counts
  meet(g, { spain: { refuse: ['portugal'] }, portugal: {}, france: {} });
  g.turn = 3;
  pay(g);
  no(g, 'spain', { offer: [{ to: 'morocco', amount: 5 }] }, 'spain has an open loan and cannot lend');
  assert.equal(lendingLeft(g, get(g, 'france')), 5 * billion); // what is paid out does not
  for (const change of [{ rate: 0 }, { turns: 0 }, { highestShare: -1 }, { offerTurns: 0.5 }, { absorbAfter: 0 }]) {
    const bad = start();
    bad.settings = { ...bad.settings, loans: { ...bad.settings.loans, ...change } } as unknown as GameState['settings'];
    assert.throws(() => loanStage(bad), new RegExp(`loans.${Object.keys(change)[0]}`));
  }
});

test('the loan lapses if the lender no longer has the money; money of the same part of the stage does not count', () => {
  const g = start();
  for (const [lender, borrower] of [['france', 'spain'], ['spain', 'morocco']]) meet(g, { [lender]: { offer: [{ to: borrower, amount: billion }] }, [borrower]: {} });
  g.turn = 3; // Morocco agrees first, because Spain could not lend with a loan of its own
  assert.deepEqual(meet(g, { morocco: { accept: ['spain'] }, france: {}, spain: {} }), ['morocco accept spain']);
  assert.deepEqual(Object.values(g.loans).map((l) => l.status), [2]); // the offer of France lapsed
  meet(g, { france: { offer: [{ to: 'spain', amount: billion }] }, spain: {}, morocco: {} });
  meet(g, { spain: { accept: ['france'] }, france: {}, morocco: {} });
  calculate(g, { rule: 'reserveInflation', section: 'test', subject: 'spain', inputs: {}, result: {}, moves: [{ from: 'spain.money', to: 'outside.economy.money', amount: 4 * billion + 1, reason: 'inflation on the reserve' }] });
  g.turn = 4;
  pay(g); // Spain gets the billion of France, but had one too little when the payouts began
  assert.deepEqual([g.loans['spain|morocco'], loan(g).status, get(g, 'spain').money, get(g, 'morocco').debt], [undefined, 3, 2 * billion - 1, 0]);
  assert.equal(last(g, 'loanLapse')?.note, `spain no longer has the money: spain lends ${billion} to morocco`);
});

test('a lender with two agreed loans and money for one pays out the first; the second lapses', () => {
  const g = start();
  rich(g, 'italy', 5 * billion, 10 * billion, 5 * billion);
  const offers = [{ to: 'spain', amount: billion }, { to: 'italy', amount: billion }];
  meet(g, { france: { offer: offers }, spain: {}, italy: {} });
  g.turn = 3;
  meet(g, { spain: { accept: ['france'] }, italy: { accept: ['france'] }, france: {} });
  assert.deepEqual(Object.values(g.loans).map((l) => l.status), [2, 2]);
  leave(g, 'france', 2 * billion - 1);
  g.turn = 4;
  pay(g);
  assert.deepEqual([loan(g).status, g.loans['france|italy'], get(g, 'france').money, get(g, 'italy').debt], [3, undefined, billion - 1, 0]);
  assert.deepEqual([last(g, 'loanLapse')?.subject, last(g, 'loanLapse')?.inputs.lenderMoney], ['italy', billion - 1]);
});

test('an early repayment lowers the debt without interest; the instalment stays and the loan ends sooner', () => {
  const g = lent(billion);
  assert.deepEqual(pay(g, { spain: 300_000_000 }), ['spain repay france']);
  assert.deepEqual([loan(g).owed, get(g, 'spain').debt, get(g, 'spain').money], [627_622_497, 627_622_497, 6 * billion - 142_377_503 - 300_000_000]);
  g.turn = 5;
  pay(g);
  assert.deepEqual(last(g, 'loanInstalment')?.result, { interest: 43_933_574, repaid: 98_443_929, stillOwed: 529_178_568 });
  let turns = 2;
  while (g.loans['france|spain'] !== undefined) { g.turn += 1; pay(g); turns += 1; }
  assert.equal(turns, 7);
  const h = lent(billion); // more than it owes = everything
  assert.deepEqual(pay(h, { spain: 9 * billion }), ['spain repay france']);
  assert.deepEqual([h.loans, get(h, 'spain').debt, get(h, 'spain').money], [{}, 0, 6 * billion - billion - 70_000_000]);
});

test('early repayments that are not allowed are refused', () => {
  const g = lent(billion);
  assert.deepEqual(pay(g, { spain: 0.5, france: 5 }).sort(), ['france repay: it has no loan', 'spain repay france: the amount must be more than 0 and a whole multiple of 1: 0.5']);
  const agreed = start();
  meet(agreed, { france: { offer: [{ to: 'spain', amount: billion }] }, spain: {} });
  meet(agreed, { spain: { accept: ['france'] }, france: {} });
  assert.deepEqual(pay(agreed, { spain: 5 }), ['spain repay france: its loan is not paid out yet']);
  assert.equal(loan(agreed).status, 3);
  for (const [has, order, expected] of [[142_377_503 + 9, 10, 'not enough money: it has 9'], [142_377_502, 10, 'it could not pay the full instalment of this turn']] as const) {
    const h = lent(billion);
    calculate(h, { rule: 'reserveInflation', section: 'test', subject: 'spain', inputs: {}, result: {}, moves: [{ from: 'spain.money', to: 'outside.economy.money', amount: 6 * billion - has, reason: 'inflation on the reserve' }] });
    assert.deepEqual(pay(h, { spain: order }), [`spain repay france: ${expected}`]);
  }
});

/** Leaves a country exactly this much money. */
function leave(g: GameState, id: string, money: number): void {
  const now = get(g, id).money;
  if (now > money) calculate(g, { rule: 'reserveInflation', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: `${id}.money`, to: 'outside.economy.money', amount: now - money, reason: 'inflation on the reserve' }] });
  if (now < money) rich(g, id, money - now, get(g, id).gdp, 0);
}

test('a borrower that cannot pay the full instalment pays all it has; the rest stays owed with the interest; one full payment ends the row', () => {
  const g = lent(billion);
  leave(g, 'spain', 100_000_000); // turn 4: enough for the interest and a part of the loan
  pay(g);
  assert.deepEqual([loan(g).owed, loan(g).interest, loan(g).missed, get(g, 'spain').debt, get(g, 'spain').money, get(g, 'france').money], [970_000_000, 0, 1, 970_000_000, 0, 4_100_000_000]);
  assert.deepEqual(last(g, 'loanMissed')?.result, { due: 142_377_503, interest: 70_000_000, repaid: 30_000_000, stillOwed: 970_000_000, missed: 1, absorbed: 0 });
  assert.equal(last(g, 'loanMissed')?.note, 'warning 1 of 3: after 3 missed instalments in a row france absorbs spain');
  g.turn = 5;
  leave(g, 'spain', 7_900_000); // interest 67,900,000: 60,000,000 of it stay owed
  pay(g);
  assert.deepEqual([loan(g).owed, loan(g).interest, loan(g).missed, get(g, 'spain').debt], [1_030_000_000, 60_000_000, 2, 1_030_000_000]);
  g.turn = 6;
  pay(g); // nothing at all: interest on the unpaid interest too
  assert.deepEqual([loan(g).owed, loan(g).interest, loan(g).missed, get(g, 'spain').debt], [1_102_100_000, 132_100_000, 3, 1_102_100_000]);
  assert.deepEqual([last(g, 'loanMissed')?.result.absorbed, last(g, 'loanMissed')?.note], [1, '3 missed instalments in a row to france: spain is absorbed at the end of the turn']);
  g.turn = 7; // until then the loan goes on by the same rules; what is paid covers the interest first
  leave(g, 'spain', 5 * billion);
  pay(g);
  assert.deepEqual(last(g, 'loanInstalment')?.result, { interest: 142_377_503, repaid: 0, stillOwed: 1_036_869_497 });
  assert.deepEqual([loan(g).interest, loan(g).missed], [66_869_497, 0]);
  const before = get(g, 'spain').money;
  g.turn = 8;
  assert.deepEqual(pay(g, { spain: 9 * billion }), ['spain repay france']); // the instalment, then everything
  const [i, r] = [last(g, 'loanInstalment'), last(g, 'loanRepayment')];
  assert.deepEqual([i?.result.interest, i?.result.repaid], [66_869_497 + 72_580_864, 2_927_142]);
  assert.deepEqual([r?.result.repaid, g.loans, get(g, 'spain').debt, before - get(g, 'spain').money], [967_072_858, {}, 0, 1_036_869_497 + 72_580_864]);
  // An early repayment also covers the interest first.
  const h = lent(billion);
  leave(h, 'spain', 0);
  pay(h);
  h.turn = 5;
  leave(h, 'spain', billion);
  pay(h, { spain: 10_000_000 });
  assert.deepEqual(last(h, 'loanRepayment')?.result, { interest: 2_522_497, repaid: 7_477_503, stillOwed: 992_522_497 });
  assert.deepEqual([loan(h).interest, get(h, 'spain').debt], [0, 992_522_497]);
});

test('a very long row of missed instalments: the payment asked is never less than the interest of the year', () => {
  const g = lent(billion);
  for (let k = 0; k < 14; k++) { leave(g, 'spain', 0); pay(g); g.turn += 1; }
  assert.equal(loan(g).missed, 14);
  leave(g, 'spain', 9 * billion);
  const owed = loan(g).owed;
  assert.ok(owed > 2.5 * billion && owed < 1.07 ** 14 * billion);
  pay(g);
  assert.deepEqual(last(g, 'loanInstalment')?.result, { interest: Math.floor(owed * 0.07 + 1e-6), repaid: 0, stillOwed: owed });
});

test('only the interest is income: not the loan, the instalment or the repayment, which inflation can reduce like other unspent money', () => {
  const g = lent(billion);
  const none = start();
  none.turn = 4;
  const year = (h: GameState, repay: Record<string, number>): void => {
    checked(h, () => { inflationStage(h); taxStage(h); loanPaymentStage(h, (id) => repay[id] ?? null); });
    h.turn += 1;
  };
  // Turn 4: last turn's payout is no income of Spain and no late money, so it pays inflation on it.
  year(g, { spain: 100 });
  year(none, {});
  const at = (h: GameState, id: string, rule: string) => h.calcLog.entries.filter((e) => e.rule === rule && e.subject === id).at(-1);
  assert.deepEqual(at(g, 'spain', 'taxes')?.inputs.lateIncome, 0);
  assert.equal(at(g, 'spain', 'reserveInflation')?.inputs.reserve, 6 * billion);
  assert.equal(at(none, 'spain', 'reserveInflation')?.inputs.reserve, 5 * billion);
  assert.deepEqual(['spain', 'france'].map((id) => [get(g, id).nationalIncome, get(g, id).peopleMoney]), ['spain', 'france'].map((id) => [get(none, id).nationalIncome, get(none, id).peopleMoney]));
  // Turn 5: France got interest, a part of the loan and 100 repaid early.
  year(g, {});
  year(none, {});
  assert.equal(get(g, 'france').nationalIncome, get(none, 'france').nationalIncome + 70_000_000);
  assert.deepEqual([at(g, 'france', 'taxes')?.inputs.loanInterest, at(g, 'france', 'taxes')?.inputs.lateIncome, at(none, 'france', 'taxes')?.inputs.loanInterest], [70_000_000, 0, undefined]);
  assert.equal(at(g, 'france', 'reserveInflation')?.inputs.lateIncome, 0);
  assert.equal(get(g, 'spain').nationalIncome, get(none, 'spain').nationalIncome);
  for (const id of ['spain', 'france']) assert.deepEqual([at(g, id, 'taxes')?.result.tax, get(g, id).gdp, get(g, id).peopleMoney], [at(none, id, 'taxes')?.result.tax, get(none, id).gdp, get(none, id).peopleMoney]);
});

test('calculate allows only the payments the terms of the loan give', () => {
  const g = lent(billion);
  const l = loan(g);
  const base = { section: 'test', subject: 'spain', result: {} };
  const inputs = { money: get(g, 'spain').money };
  const moves = (interest: number, repaid: number, accrued = interest) => repayMoves(l, { due: interest + repaid, accrued, interest, repaid });
  const right = moves(70_000_000, 72_377_503);
  const wrong: [string, Omit<Calculation, 'section' | 'inputs' | 'result'>, RegExp][] = [
    ['a loan that is already paid out', { rule: 'loanPayout', subject: 'spain', moves: payoutMoves(l) }, /no loan for/],
    ['a country without a loan', { rule: 'loanInstalment', subject: 'france', moves: right }, /no loan for/],
    ['too little interest', { rule: 'loanInstalment', subject: 'spain', moves: moves(69_999_999, 72_377_504) }, /exactly/],
    ['another lender', { rule: 'loanInstalment', subject: 'spain', moves: right.map((m) => ({ ...m, to: m.to.replace('france', 'portugal') })) }, /exactly/],
    ['debt that stays', { rule: 'loanInstalment', subject: 'spain', moves: right.slice(0, 2) }, /exactly/],
    ['another reason', { rule: 'loanInstalment', subject: 'spain', moves: right.map((m) => ({ ...m, reason: 'gift' })) }, /exactly/],
    ['a department', { rule: 'loanInstalment', subject: 'spain', moves: right.map((m, i) => (i === 0 ? { ...m, department: 'economy' as const } : m)) }, /exactly/],
    ['one move more', { rule: 'loanInstalment', subject: 'spain', moves: [...right, { from: 'spain.money', to: 'france.money', amount: 1, reason: 'loan repaid' }] }, /exactly/],
    ['nothing at all', { rule: 'loanInstalment', subject: 'spain' }, /exactly/],
    ['a missed instalment with money enough', { rule: 'loanMissed', subject: 'spain', moves: right }, /this is not loanMissed/],
    ['more than is owed', { rule: 'loanRepayment', subject: 'spain', moves: moves(0, billion + 1) }, /it owes/],
    ['an empty repayment', { rule: 'loanRepayment', subject: 'spain' }, /cannot repay/],
    ['another rule', { rule: 'gift', subject: 'spain', moves: right }, /must name its department/],
  ];
  for (const [name, calc, reason] of wrong) {
    const before = position(g);
    assert.throws(() => calculate(g, { ...base, inputs, ...calc }), reason, name);
    assert.equal(position(g), before, name);
  }
  for (const money of [undefined, -1, inputs.money + 1]) assert.throws(() => calculate(g, { ...base, inputs: { money } as never, rule: 'loanInstalment', moves: right }), /needs the money it had|not a finite number|finite/);
  const less = { money: 100_000_000 }; // with less money: everything, and only as a missed instalment
  assert.throws(() => calculate(g, { ...base, inputs: less, rule: 'loanInstalment', moves: moves(70_000_000, 30_000_000) }), /this is not loanInstalment/);
  assert.throws(() => calculate(g, { ...base, inputs: less, rule: 'loanMissed', moves: moves(70_000_000, 29_999_999) }), /exactly/);
  checked(g, () => calculate(g, { ...base, inputs, rule: 'loanInstalment', moves: right }));
  assert.equal(l.owed, 927_622_497);
  assert.throws(() => calculate(g, { ...base, inputs, rule: 'test', sets: [{ address: 'world.loans.france|portugal', value: 1 }] }), /No loan or offer/);
  assert.throws(() => valueAt(g, 'world.loans.france'), /Unknown value address/);
});

test('the turn stops when a debt has no loan, a loan no debt, or a country two loans', () => {
  const empty = Object.fromEntries(Object.keys(stages).map((k) => [k, () => {}])) as unknown as typeof stages;
  const broken = (change: (g: GameState) => void): (() => void) => () => { const g = lent(billion); change(g); nextTurn(g, { stages: empty }); };
  broken(() => {})();
  assert.throws(broken((g) => { get(g, 'spain').debt += 1; }), /spain has a debt of 1000000001, but its loans add up to 1000000000/);
  assert.throws(broken((g) => { get(g, 'france').debt = 5; }), /france has a debt of 5, but its loans add up to 0/);
  assert.throws(broken((g) => { loan(g).owed -= 1; }), /spain has a debt/);
  assert.throws(broken((g) => { g.loans['portugal|spain'] = { ...loan(g), lender: 'portugal', status: 2, owed: 0 }; }), /spain has more than one loan/);
  assert.throws(broken((g) => { loan(g).interest = -1; }), /has the status 3/);
  assert.throws(broken((g) => { loan(g).amount -= 1; }), /has the status 3/);
  assert.throws(broken((g) => { delete g.loans['france|spain']; }), /spain has a debt/);
});

test('the yearly report shows the loan of both sides, also after it is over', () => {
  const g = lent(billion);
  pay(g, { spain: 9 * billion });
  for (const id of ['spain', 'france', 'portugal']) {
    const lines = (turn: number): string[] => reportText(yearlyReport(g, turn, id)).filter((x) => /^(world\.loans|debt)/.test(x));
    assert.deepEqual(lines(4), id === 'portugal' ? [] : [...(id === 'spain' ? ['debt: 1,000,000,000 → 0 (−1,000,000,000, −100%)'] : []),
      'world.loans.france|spain: 3 → 0 (−3, −100%)', 'world.loans.france|spain.owed: 1,000,000,000 → 0 (−1,000,000,000, −100%)']);
    assert.deepEqual(lines(3), id === 'portugal' ? [] : [...(id === 'spain' ? ['debt: 0 → 1,000,000,000 (+1,000,000,000, from 0)'] : []),
      'world.loans.france|spain: 1 → 3 (+2, +200%)', 'world.loans.france|spain.owed: 0 → 1,000,000,000 (+1,000,000,000, from 0)']);
  }
  const poor = lent(billion);
  leave(poor, 'spain', 0);
  pay(poor);
  const lines = reportText(yearlyReport(poor, 4, 'france')).filter((x) => x.startsWith('world.loans'));
  assert.deepEqual(lines, ['world.loans.france|spain.owed: 1,000,000,000 → 1,070,000,000 (+70,000,000, +7%)', 'world.loans.france|spain.interest: 0 → 70,000,000 (+70,000,000, from 0)', 'world.loans.france|spain.missed: 0 → 1 (+1, from 0)']);
});
