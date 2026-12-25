// Absorption after missed instalments, and a country with several debts (Phase 12 step 7, sections 31 and 35.3). What a conquest does to
// the loans in general: conquest.test.ts; a game of 20 turns with absorptions against a separate model: loans-missed-game.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate, calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { conquestStage } from '../src/game/conquest.ts';
import { conquestPenalty } from '../src/game/conquest-terms.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { checkLoans, loanPaymentStage, loanStage } from '../src/game/loans.ts';
import { instalmentOf, repayMoves, paymentOf } from '../src/game/loan-terms.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';

const million = 1_000_000;
const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const outside = 'outside.economy.money';

/** Turn 20 with these running loans, "<lender>|<borrower>": [owed in millions, missed in a row, turn of the offer]; the turn started with the money.
 *  "<lender>|<maker>><borrower>" = a loan that the borrower took over when it conquered the maker. */
function world(loans: Record<string, [number, number, number]>, money: Record<string, number> = {}): GameState {
  const g = newGame(1);
  g.turn = 20;
  for (const [name, [owed, missed, offeredTurn]] of Object.entries(loans)) {
    const [key, taker] = name.split('>');
    const [lender, maker] = key.split('|');
    const borrower = taker ?? maker;
    if (taker !== undefined) {
      g.conquered[maker] = { by: taker, conqueror: taker, turn: 10, byWar: 1, share: 0.1 };
      g.countries.splice(g.countries.findIndex((c) => c.data.id === maker), 1);
    }
    g.loans[key] = { lender, borrower, amount: owed * million, offeredBy: lender, offeredTurn, status: 3, owed: owed * million, interest: 0, missed };
    get(g, borrower).debt += owed * million;
    g.ledger.outside['outside.credit.debt'] = (g.ledger.outside['outside.credit.debt'] ?? 0) - owed * million;
  }
  for (const [id, n] of Object.entries(money)) { get(g, id).money = n * million; g.ledger.outside[outside] = (g.ledger.outside[outside] ?? 0) - n * million; }
  return g;
}
const war = (g: GameState, attacker: string, defender: string, front: number): void => {
  g.wars[`${attacker}|${defender}`] = { attacker, defender, sinceTurn: 17, status: 1, front, winner: front > 0 ? 1 : 2, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0 };
  get(g, attacker).warPlan = 1; get(g, defender).warPlan = 3;
};
/** Ends the turn: who was taken by whom, "by war" or not. */
function end(g: GameState): string[] {
  const [a, b] = [snapshot(g), calcSnapshot(g)];
  conquestStage(g);
  assert.deepEqual([...checkLedger(a, g), ...checkCalcLog(b, g), ...checkLoans(g)], []);
  return g.calcLog.entries.filter((e) => e.rule === 'conquest').map((e) => `${e.subject} takes ${/: (\S+) is now part of/.exec(e.note as string)?.[1]}${e.inputs.missed === undefined ? ' by war' : ''}`);
}
const loansNow = (g: GameState): string[] => Object.entries(g.loans).map(([k, l]) => `${k}: ${l.borrower} owes ${l.lender} ${l.owed / million}, missed ${l.missed}`);

test('after the third missed instalment in a row, and not before, the lender takes the borrower, without a conquest penalty', () => {
  assert.deepEqual(end(world({ 'france|spain': [100, 2, 5] })), []);
  const g = world({ 'france|spain': [100, 3, 5] });
  assert.deepEqual(end(g), ['france takes spain']);
  assert.deepEqual([g.conquered.spain.by, g.conquered.spain.byWar, g.loans, get(g, 'france').debt], ['france', 0, {}, 0]);
  assert.ok(get(g, 'france').happiness < 0, 'the region is unhappy');
  assert.equal(conquestPenalty(g, 'france', 21).points, 0);
  const r = yearlyReport(g, 20, 'france');
  assert.deepEqual(r.conquests.map((x) => [x.country, x.byWar, x.debtsGone]), [['spain', false, 100 * million]]);
  assert.match(reportText(r).join('\n'), /absorbed after missed instalments: spain: .*debts between us, gone: 100,?000,?000/);
  assert.deepEqual(r.wars, []);
});

test('several lenders: the one it owes the most in all takes it, and its other debts', () => {
  const both = { 'portugal|spain': [60, 3, 5], 'france|algeria>spain': [100, 3, 6] } as Record<string, [number, number, number]>;
  const g = world(both);
  assert.deepEqual(end(g), ['france takes spain']);
  assert.deepEqual(loansNow(g), ['portugal|spain: france owes portugal 60, missed 0']);
  assert.deepEqual([get(g, 'france').debt, g.conquered.algeria.by], [60 * million, 'france']);
  // One that it owes more, but has always paid enough, takes nothing.
  assert.deepEqual(end(world({ ...both, 'france|algeria>spain': [100, 2, 6] })), ['portugal takes spain']);
  assert.deepEqual(end(world({ 'portugal|algeria>spain': [100, 3, 7], 'france|spain': [100, 3, 6] })), ['france takes spain'], 'the oldest loan if equal');
  // Two loans of one lender count together.
  const h = world({ 'portugal|spain': [60, 3, 5], 'france|algeria>spain': [100, 3, 6], 'portugal|morocco>spain': [50, 1, 7] });
  assert.deepEqual([end(h), loansNow(h)], [['portugal takes spain'], ['france|algeria: portugal owes france 100, missed 0']]);
});

test('absorption comes before the wars: the capital counts for nothing, a lender takes and is then taken, wars of a lender go on', () => {
  let g = world({ 'france|spain': [100, 3, 5] });
  war(g, 'portugal', 'spain', 1);
  assert.deepEqual(end(g), ['france takes spain']);
  assert.deepEqual([g.wars, get(g, 'portugal').warPlan, conquestPenalty(g, 'portugal', 21).points], [{}, 0, 0]);
  const theirs = yearlyReport(g, 20, 'portugal');
  assert.deepEqual([theirs.wars.length, theirs.wars[0].end, theirs.conquests], [1, '3 missed instalments in a row: spain is now part of france', []]);

  g = world({ 'france|spain': [100, 3, 5] });
  war(g, 'spain', 'portugal', 1); // it has just taken a capital itself
  assert.deepEqual([end(g), g.countries.some((c) => c.data.id === 'portugal'), g.wars], [['france takes spain'], true, {}]);

  g = world({ 'france|spain': [100, 3, 5] });
  war(g, 'france', 'spain', 1); // lender and enemy in one
  assert.deepEqual([end(g), conquestPenalty(g, 'france', 21).points, get(g, 'france').warPlan], [['france takes spain'], 0, 0]);

  g = world({ 'france|spain': [100, 3, 5], 'spain|portugal': [70, 2, 4] });
  war(g, 'germany', 'france', 1);
  assert.deepEqual(end(g), ['france takes spain', 'germany takes france by war']);
  assert.deepEqual([g.conquered.spain.by, g.conquered.spain.conqueror, loansNow(g)], ['germany', 'france', ['spain|portugal: portugal owes germany 70, missed 2']]);
  assert.deepEqual([conquestPenalty(g, 'germany', 21).points, conquestPenalty(g, 'france', 21).points], [5, 0]);

  g = world({ 'france|spain': [100, 3, 5] });
  war(g, 'france', 'germany', 0.4);
  assert.deepEqual([end(g), g.wars['france|germany'].front, get(g, 'france').warPlan, get(g, 'germany').warPlan], [['france takes spain'], 0.4, 1, 3]);
});

test('a chain and a circle of borrowers that all missed: one is left', () => {
  const g = world({ 'france|spain': [100, 3, 5], 'germany|france': [200, 4, 6], 'poland|germany': [10, 1, 3] });
  assert.deepEqual(end(g), ['france takes spain', 'germany takes france']);
  assert.deepEqual(loansNow(g), ['poland|germany: germany owes poland 10, missed 1']);
  const h = world({ 'france|spain': [100, 3, 5], 'spain|france': [50, 3, 4] });
  assert.deepEqual([end(h), h.loans], [['spain takes france'], {}]); // the oldest loan first
  const k = world({ 'spain|portugal': [70, 3, 6], 'france|spain': [100, 3, 5] }); // the lender changes, the row goes on
  assert.deepEqual(end(k), ['france takes spain', 'france takes portugal']);
});

test('offers and loans not paid out yet lapse', () => {
  const g = world({ 'france|spain': [100, 3, 5], 'spain|portugal': [70, 0, 19], 'morocco|spain': [30, 0, 20] });
  for (const [k, status] of [['spain|portugal', 2], ['morocco|spain', 1]] as const) {
    const l = g.loans[k];
    get(g, l.borrower).debt -= l.owed;
    g.ledger.outside['outside.credit.debt'] += l.owed;
    Object.assign(l, { status, owed: 0 });
  }
  assert.deepEqual([end(g), g.loans], [['france takes spain'], {}]);
});

/** France with its own debt to Germany and those of Spain, which it conquered: to Portugal and to Germany. */
function heir(money: number): GameState {
  const g = world({ 'germany|france': [300, 1, 9], 'portugal|spain': [100, 2, 6], 'germany|algeria>spain': [200, 0, 8], 'spain|morocco': [40, 1, 7] }, { france: money, morocco: 50 });
  war(g, 'france', 'spain', 1);
  assert.deepEqual(end(g), ['france takes spain by war']);
  g.turn = 21;
  return g;
}

test('the winner pays all debts by the same terms, the oldest first; two to one lender, one to a country that is no neighbour', () => {
  const due = (n: number): number => instalmentOf(n * million, newGame(1).settings);
  let g = heir(1000);
  assert.deepEqual(loansNow(g).sort(), ['germany|algeria: france owes germany 200, missed 0', 'germany|france: france owes germany 300, missed 1', 'portugal|spain: france owes portugal 100, missed 0', 'spain|morocco: morocco owes france 40, missed 1']);
  const [a, b] = [snapshot(g), calcSnapshot(g)];
  const before = { germany: get(g, 'germany').money, portugal: get(g, 'portugal').money, france: get(g, 'france').money };
  loanPaymentStage(g);
  assert.deepEqual([...checkLedger(a, g), ...checkCalcLog(b, g), ...checkLoans(g)], []);
  assert.deepEqual([get(g, 'germany').money - before.germany, get(g, 'portugal').money - before.portugal, get(g, 'france').money - before.france], [due(300) + due(200), due(100), due(40) - due(100) - due(200) - due(300)]);
  assert.deepEqual(Object.values(g.loans).map((l) => l.missed), [0, 0, 0, 0]);
  const r = yearlyReport(g, 21, 'france');
  assert.deepEqual(r.loans.map((x) => [x.with, x.owes, x.from, x.paid]), [['germany', true, '', due(300)], ['portugal', true, 'spain', due(100)], ['germany', true, 'algeria', due(200)], ['morocco', false, 'spain', due(40)]]);
  assert.match(reportText(r).join('\n'), /loan from portugal: .* paid this year, taken over from spain/);

  // Money for the first and a part of the second.
  g = heir(0);
  calculate(g, { rule: 'test', section: 'test', subject: 'france', inputs: {}, result: {}, moves: [{ from: outside, to: 'france.money', amount: due(100) + 20 * million }] });
  loanPaymentStage(g);
  assert.deepEqual([g.loans['portugal|spain'], g.loans['germany|algeria'], g.loans['germany|france']].map((l) => [l.missed, l.owed / million]), [[0, 100 + 7 - due(100) / million], [1, 200 + 14 - 20], [2, 321]]);
  assert.deepEqual(checkLoans(g), []);
  // Three years later: the loan of Portugal is always paid, Germany takes France with it.
  for (g.turn = 22; g.turn < 24; g.turn++) {
    get(g, 'france').money = 0;
    calculate(g, { rule: 'test', section: 'test', subject: 'france', inputs: {}, result: {}, moves: [{ from: outside, to: 'france.money', amount: due(100) }] });
    loanPaymentStage(g);
    if (g.turn === 22) conquestStage(g);
    if (g.countries.every((c) => c.data.id !== 'france')) break;
  }
  assert.deepEqual([g.turn, g.conquered.france.by, g.conquered.spain.by, g.loans['portugal|spain'].borrower], [22, 'germany', 'germany', 'germany']); // its own row began before the conquest
});

test('a country with debts it took over can neither borrow nor lend; early repayments pay the oldest first', () => {
  const g = heir(1000);
  for (const c of g.countries) { c.gdp = 1e10; c.nationalIncome = 1e9; }
  const tried = loanStage(g, (id) => (id === 'france' ? { offer: [{ to: get(g, 'france').landNeighbours[0].id, amount: million }], ask: [{ from: 'italy', amount: million }] } : {}));
  assert.deepEqual(tried.map((x) => x.refusal), ['france has an open loan and cannot lend', 'france already has a loan']);
  const [a, b] = [snapshot(g), calcSnapshot(g)];
  g.turn = 22;
  const paid = loanPaymentStage(g, (id) => (id === 'france' ? 150 * million : null));
  assert.deepEqual([...checkLedger(a, g), ...checkCalcLog(b, g), ...checkLoans(g)], []);
  assert.deepEqual(paid.map((x) => [x.with, x.refusal]), [['portugal', ''], ['germany', '']]);
  assert.deepEqual(['portugal|spain' in g.loans, g.loans['germany|algeria'].owed < 200 * million - 50 * million, g.loans['germany|france'].owed > 250 * million], [false, true, true]);
  // More than it has for all of them together is refused, also when it is enough for the oldest one.
  const h = heir(400);
  const [r] = loanPaymentStage(h, (id) => (id === 'france' ? 5000 * million : null));
  assert.ok(get(h, 'france').money > h.loans['portugal|spain'].owed);
  assert.equal(r.refusal, `not enough money: it has ${get(h, 'france').money}`);
});

test('a payment must name its loan when there are several, and follow the terms of that loan', () => {
  const g = heir(1000);
  const l = g.loans['portugal|spain'];
  const p = paymentOf(l, g.settings, 1000 * million);
  const calc = { rule: 'loanInstalment', section: '35.4', subject: 'france', inputs: { money: 1000 * million }, result: {}, moves: repayMoves(l, p) };
  assert.throws(() => calculate(g, calc), /must name the loan: it has 3/);
  assert.throws(() => calculate(g, { ...calc, loan: 'germany|algeria' }), /must make exactly these moves/);
  assert.throws(() => calculate(g, { ...calc, loan: 'spain|morocco' }), /no loan/);
  calculate(g, { ...calc, loan: 'portugal|spain' });
  assert.equal(l.owed, 107 * million - instalmentOf(100 * million, g.settings));
  for (const side of ['borrower', 'lender'] as const) {
    const right = l[side];
    l[side] = 'italy';
    assert.ok(checkLoans(g).some((x) => x.includes('is between')), side);
    l[side] = right;
  }
});
