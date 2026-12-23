// Defaults on loans (Phase 10 step 3): the default in stage 5 for every kind of borrower and lender, its order, the fixed debt, and the
// money that an alliance withholds until the debt is paid. A whole game with forced defaults: default-game.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type AllianceState, type GameState, type Loan } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { allianceRefusal, allianceStage, type AllianceOrder } from '../src/game/alliances.ts';
import { agreementStage } from '../src/game/agreements.ts';
import { allianceBudgetStage, alliancePayoutStage, contributionStage, type AllianceShareOrder } from '../src/game/alliance-budget.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { calcSnapshot, calculate, checkCalcLog, type Calculation } from '../src/game/calclog.ts';
import { defaultStage } from '../src/game/defaults.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { checkDefaults, checkLoans, loanPaymentStage, loanStage, offerRefusal } from '../src/game/loans.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { sanctionStage } from '../src/game/sanctions.ts';
import { nextTurn, stages } from '../src/game/turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const last = (g: GameState, rule: string) => g.calcLog.entries.filter((e) => e.rule === rule).at(-1);
const loanOf = (g: GameState, borrower: string): Loan => Object.values(g.loans).find((l) => l.borrower === borrower) as Loan;
const allianceBy = (g: GameState, leader: string): AllianceState => g.alliances.find((a) => a.leaderId === leader) as AllianceState;
const members = (a: AllianceState): string => a.members.map((m) => `${m.countryId} ${m.type}`).join(', ');

/** Runs something and checks the accounts, the log and the loans. */
function checked<T>(g: GameState, run: () => T): T {
  const [l, v] = [snapshot(g), calcSnapshot(g)];
  const out = run();
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g), ...checkLoans(g)], []);
  return out;
}
const sets = (g: GameState, address: string, value: number): void => {
  calculate(g, { rule: 'testSet', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address, value }] });
};
const meet = (g: GameState, orders: Record<string, AllianceOrder>): string[] => checked(g, () => allianceStage(g, (id) => orders[id] ?? null)).map((r) => r.refusal);
const pay = (g: GameState, repay: Record<string, number> = {}): string[] => checked(g, () => loanPaymentStage(g, (id) => repay[id] ?? null)).map((r) => r.refusal);

/** Turn 5: every country has a GDP of 100,000 and no money. */
function start(): GameState {
  const g = newGame(1);
  for (const c of g.countries) c.gdp = 100_000;
  g.turn = 5;
  return g;
}
/** This leader and these voluntary members, by the normal way. */
function alliance(g: GameState, leader: string, ...who: string[]): AllianceState {
  for (const o of who) {
    sets(g, `world.relations.${[o, leader].sort().join('|')}`, 100);
    assert.deepEqual(meet(g, { [leader]: { invite: [o] }, [o]: {} }), ['']);
    assert.deepEqual(meet(g, { [o]: { accept: [leader] }, [leader]: {} }), ['']);
  }
  return allianceBy(g, leader);
}
/** A running loan; the money itself does not matter here. */
function lend(g: GameState, lender: string, borrower: string, amount = 1000): void {
  g.loans[`${lender}|${borrower}`] = { lender, borrower, amount, offeredBy: lender, offeredTurn: 3, status: 3, owed: amount, interest: 0 };
  g.ledger.outside['outside.credit.debt'] = (g.ledger.outside['outside.credit.debt'] ?? 0) - amount;
  get(g, borrower).debt += amount;
}
/** Money as if from taxes, so it is no late money next turn. */
const money = (g: GameState, id: string, amount: number): void => {
  if (amount === 0) return;
  calculate(g, { rule: 'testMoney', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount, reason: 'taxes' }] });
};
/** Stages 2 (only the loans) and 5. */
function fail(g: GameState): string[] {
  pay(g);
  const out = checked(g, () => defaultStage(g));
  assert.deepEqual(checkDefaults(g), []);
  return out;
}

test('a free country becomes a forced member of a new alliance under the lender, and the debt is fixed with this year\'s interest', () => {
  const g = start();
  lend(g, 'france', 'spain');
  assert.deepEqual(fail(g), ['spain']);
  assert.equal(members(allianceBy(g, 'france')), 'france voluntary, spain forced');
  assert.equal(allianceBy(g, 'france').id, 'france-5');
  assert.deepEqual([loanOf(g, 'spain').status, loanOf(g, 'spain').owed, loanOf(g, 'spain').interest, get(g, 'spain').debt, get(g, 'spain').money], [4, 1070, 70, 1070, 0]);
  assert.deepEqual([last(g, 'loanDefault')?.result, last(g, 'loanDefault')?.note], [{ interest: 70, debt: 1070 }, 'did not pay france: forced member of the alliance france-5']);
  // No more instalments and no more interest.
  money(g, 'spain', 500);
  for (let i = 0; i < 3; i++) { g.turn += 1; assert.deepEqual(fail(g), []); }
  assert.deepEqual([get(g, 'spain').debt, get(g, 'spain').money], [1070, 500]);
});

test('without a missed instalment stage 5 does nothing', () => {
  const g = start();
  lend(g, 'france', 'spain');
  money(g, 'spain', 143);
  const n = g.calcLog.entries.length;
  assert.deepEqual(fail(g), []);
  assert.deepEqual([g.calcLog.entries.length - n, loanOf(g, 'spain').status, g.alliances.length], [1, 3, 0]); // the instalment
});

test('the lender has joined an alliance since, as leader or as member: the borrower comes under its leader', () => {
  for (const lender of ['france', 'italy']) {
    const g = start();
    alliance(g, 'france', 'italy');
    lend(g, lender, lender === 'france' ? 'spain' : 'greece');
    fail(g);
    assert.equal(members(allianceBy(g, 'france')), `france voluntary, italy voluntary, ${lender === 'france' ? 'spain' : 'greece'} forced`);
  }
});

test('an alliance is the lender: free, voluntary, new and forced members', () => {
  const g = start();
  const a = alliance(g, 'france', 'italy', 'spain', 'germany');
  sets(g, `spain.membership.${a.id}`, 2);
  const now = `alliance:${a.id}`;
  for (const id of ['italy', 'spain', 'germany', 'switzerland']) lend(g, now, id);
  assert.deepEqual(fail(g).sort(), ['germany', 'italy', 'spain', 'switzerland']);
  assert.equal(members(a), 'france voluntary, italy forced, spain forced, germany forced, switzerland forced');
  assert.equal(g.calcLog.entries.filter((e) => e.rule === 'loanDefault' && e.subject === 'spain')[0].note, `did not pay ${now}: stays a forced member of the alliance ${a.id}`);
  assert.match(allianceRefusal(g, 'italy', 'leave', ''), /^a forced member cannot leave/);
});

test('a member that owes a country becomes forced in the alliance where it is, whoever that country is with', () => {
  const g = start();
  alliance(g, 'france', 'italy');
  alliance(g, 'poland', 'ukraine');
  lend(g, 'ukraine', 'italy');
  fail(g);
  assert.deepEqual([members(allianceBy(g, 'france')), members(allianceBy(g, 'poland'))], ['france voluntary, italy forced', 'poland voluntary, ukraine voluntary']);
});

test('several defaults at once: a lender comes before its borrower, whatever the countries\' order', () => {
  for (const chain of [['spain', 'france', 'italy'], ['italy', 'france', 'spain']]) {
    const g = start();
    lend(g, chain[1], chain[2]);
    lend(g, chain[0], chain[1]);
    assert.deepEqual(fail(g), [chain[1], chain[2]]);
    assert.equal(g.alliances.length, 1);
    assert.equal(members(g.alliances[0]), `${chain[0]} voluntary, ${chain[1]} forced, ${chain[2]} forced`);
  }
  const g = start(); // two borrowers of one country come under one alliance
  lend(g, 'france', 'spain');
  lend(g, 'france', 'italy');
  assert.equal(fail(g).length, 2);
  assert.deepEqual([g.alliances.length, g.alliances[0].members.length], [1, 3]);
});

test('a lender that pays its own loan founds the alliance all the same, takes no new members, and goes on leading after its own default', () => {
  const g = start();
  lend(g, 'spain', 'france');
  lend(g, 'france', 'italy');
  money(g, 'france', 143);
  assert.deepEqual(fail(g), ['italy']);
  const a = allianceBy(g, 'france');
  assert.equal(members(a), 'france voluntary, italy forced');
  sets(g, 'world.relations.france|germany', 100);
  assert.equal(allianceRefusal(g, 'france', 'invite', 'germany'), 'france has an open loan and cannot lead an alliance');
  g.turn = 6;
  assert.deepEqual(fail(g), ['france']);
  assert.deepEqual([g.alliances.length, members(a), loanOf(g, 'france').status], [1, 'france voluntary, italy forced', 4]);
  assert.equal(last(g, 'loanDefault')?.note, `did not pay spain: leads the alliance ${a.id} and goes on leading it`);
});

test('waits, relations and distance do not matter; what is open ends in stage 6 of the same turn', () => {
  const g = start();
  lend(g, 'france', 'spain');
  sets(g, 'world.allianceWaits.france|spain', 9);
  sets(g, 'world.relations.france|spain', -60);
  g.agreements['france|spain'] = { proposedBy: 'france', proposedTurn: 3, status: 2 } as GameState['agreements'][string];
  g.invitations['portugal|spain'] = { leaderId: 'portugal', countryId: 'spain', turn: 5, status: 1 };
  g.loans['morocco|spain'] = { lender: 'morocco', borrower: 'spain', amount: 10, offeredBy: 'morocco', offeredTurn: 5, status: 1, owed: 0, interest: 0 };
  fail(g);
  checked(g, () => { allianceStage(g); sanctionStage(g); agreementStage(g); loanStage(g, (id) => (id === 'spain' ? { accept: ['morocco'] } : null)); });
  assert.deepEqual([g.relations['france|spain'], Object.keys(g.agreements), Object.keys(g.invitations)], [-60, [], []]);
  assert.match(last(g, 'loanOrder')?.note ?? '', /is in an alliance and can borrow only from it/);
  assert.deepEqual([loanOf(g, 'spain').lender, get(g, 'spain').allianceId], ['france', 'france-5']);
});

test('after the default: payments from the next turn on, interest first; no loan, no lending, no independence until all is paid', () => {
  const g = start();
  lend(g, 'france', 'spain');
  pay(g, { spain: 10 });
  assert.match(last(g, 'loanOrder')?.note ?? '', /it missed the instalment of this turn$/);
  checked(g, () => defaultStage(g));
  g.turn = 6;
  money(g, 'spain', 1200);
  assert.deepEqual(pay(g, { spain: 50 }), ['']);
  assert.deepEqual([loanOf(g, 'spain').interest, loanOf(g, 'spain').owed, get(g, 'spain').debt, get(g, 'france').money], [20, 1020, 1020, 50]);
  assert.deepEqual([last(g, 'loanRepayment')?.result, last(g, 'loanRepayment')?.note], [{ interest: 50, repaid: 0, stillOwed: 1020 }, 'after the default, to france']);
  assert.equal(offerRefusal(g, 'spain', 'ask', 'alliance:france-5', 10), 'spain already has a loan');
  assert.equal(offerRefusal(g, 'spain', 'offer', 'portugal', 10), 'spain is in an alliance and does not lend by itself');
  sets(g, 'alliance.france-5.independence.spain', 10);
  assert.equal(allianceRefusal(g, 'spain', 'leave', ''), 'a forced member with an open loan cannot leave');
  assert.deepEqual(pay(g, { spain: 5000 }), ['']);
  assert.deepEqual([last(g, 'loanRepayment')?.result, Object.keys(g.loans), get(g, 'spain').debt, get(g, 'france').money], [{ interest: 20, repaid: 1000, stillOwed: 0 }, [], 0, 1070]);
  assert.equal(members(g.alliances[0]), 'france voluntary, spain forced');
  assert.equal(allianceRefusal(g, 'spain', 'leave', ''), '');
});

test('calculate makes a default only after a missed instalment and only with its exact interest', () => {
  const g = start();
  lend(g, 'france', 'spain');
  const calc = (amount: number): Calculation => ({ rule: 'loanDefault', section: 'test', subject: 'spain', inputs: {}, result: {}, moves: [{ from: 'outside.credit.debt', to: 'spain.debt', amount, reason: 'unpaid loan interest' }] });
  assert.throws(() => calculate(g, calc(70)), /has not missed an instalment this turn/);
  pay(g);
  assert.deepEqual(checkDefaults(g), ['spain missed an instalment, but its loan is not in default']);
  for (const wrong of [69, 71, 1000]) assert.throws(() => calculate(g, calc(wrong)), /must make exactly these moves/);
  calculate(g, calc(70));
  assert.throws(() => calculate(g, calc(70)), /has no loan for loanDefault/);
  assert.throws(() => calculate(g, { ...calc(142), rule: 'loanInstalment' }), /has no loan for loanInstalment/);
  assert.deepEqual([checkLoans(g), checkDefaults(g)], [[], []]);
  loanOf(g, 'spain').interest = 71;
  assert.equal(checkLoans(g).length, 1);
});

test('the turn stops when stage 5 is left out', () => {
  const only = (loans: boolean): typeof stages => ({ ...Object.fromEntries(Object.keys(stages).map((k) => [k, () => {}])) as unknown as typeof stages,
    taxesAndBudget: (s) => { loanPaymentStage(s); }, ...(loans ? { loanPayments: stages.loanPayments } : {}) });
  const [g, right] = [start(), start()];
  for (const x of [g, right]) lend(x, 'france', 'spain');
  nextTurn(right, { stages: only(true) });
  assert.equal(loanOf(right, 'spain').status, 4);
  assert.throws(() => nextTurn(g, { stages: only(false) }), /spain missed an instalment, but its loan is not in default/);
});

test('the yearly report shows the default, the interest and the new membership', () => {
  const g = start();
  lend(g, 'france', 'spain');
  fail(g);
  const lines = reportText(yearlyReport(g, 5, 'spain')).filter((x) => /^(debt|world\.loans|membership)/.test(x));
  assert.deepEqual(lines, ['debt: 1,000 → 1,070 (+70, +7%)', 'membership.france-5: 0 → 2 (+2, from 0)', 'world.loans.france|spain: 3 → 4 (+1, +33.3%)',
    'world.loans.france|spain.owed: 1,000 → 1,070 (+70, +7%)', 'world.loans.france|spain.interest: 0 → 70 (+70, from 0)']);
});

/** Turn 6: France leads Italy, Germany and Spain, which defaulted last turn on a loan of this lender (own = the alliance), with these
 *  national incomes. */
function withDefault(lender: string, amount = 1000, incomes: Record<string, number> = { france: 40_000, italy: 20_000, germany: 20_000, spain: 20_000 }): GameState {
  const g = start();
  const a = alliance(g, 'france', 'italy', 'germany', 'spain');
  lend(g, lender === 'own' ? `alliance:${a.id}` : lender, 'spain', amount);
  fail(g);
  for (const [id, n] of Object.entries(incomes)) sets(g, `${id}.nationalIncome`, n);
  g.turn = 6;
  return g;
}
/** Stage 2 from the contributions on, for countries that have exactly their contribution, and what stage 8 pays them. */
function payout(g: GameState, shares: AllianceShareOrder | null = null, interest = 0): Record<string, number> {
  const a = allianceBy(g, 'france');
  for (const m of a.members) money(g, m.countryId, (get(g, m.countryId).nationalIncome * (m.type === 'forced' ? 2 : 1)) / 4);
  checked(g, () => { contributionStage(g); loanPaymentStage(g); });
  if (interest > 0) calculate(g, { rule: 'testInterest', section: 'test', subject: 'world', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `alliance.${a.id}.budget`, amount: interest, reason: 'loan interest' }] });
  checked(g, () => { allianceBudgetStage(g, (id) => (id === 'france' ? shares : null)); defaultStage(g); });
  const before = Object.fromEntries(g.countries.map((c) => [c.data.id, c.money]));
  checked(g, () => alliancePayoutStage(g));
  return Object.fromEntries(g.countries.filter((c) => c.money !== before[c.data.id]).map((c) => [c.data.id, c.money - before[c.data.id]]));
}

test('the alliance is the lender: the returned contribution pays the interest first and goes to the other members at once', () => {
  const g = withDefault('own', 10_000);
  // 10,000 + 5,000 + 5,000 + 10,000 come in and go back by national income: 12,000, 6,000, 6,000, 6,000. Spain's 6,000 are withheld: 700
  // of interest in three equal parts, 5,300 by national income 40 : 20 : 20.
  assert.deepEqual(payout(g), { france: 12_000 + 234 + 2650, italy: 6000 + 233 + 1325, germany: 6000 + 233 + 1325 });
  assert.deepEqual([get(g, 'spain').money, get(g, 'spain').debt, loanOf(g, 'spain').interest, allianceBy(g, 'france').budget], [0, 4700, 0, 0]);
  assert.deepEqual([last(g, 'loanWithheld')?.inputs, last(g, 'loanWithheld')?.result], [{ part: 6000, owed: 10_700 }, { interest: 700, repaid: 5300, stillOwed: 4700 }]);
  // Next year the rest of the debt; what is above it is paid out, and after that Spain is a normal forced member.
  g.turn = 7;
  assert.deepEqual(payout(g), { france: 12_000 + 2350, italy: 6000 + 1175, germany: 6000 + 1175, spain: 1300 });
  assert.deepEqual([get(g, 'spain').debt, Object.keys(g.loans), members(allianceBy(g, 'france'))], [0, [], 'france voluntary, italy voluntary, germany voluntary, spain forced']);
  g.turn = 8;
  assert.deepEqual(payout(g), { france: 12_000, italy: 6000, germany: 6000, spain: 6000 });
});

test('the income share is withheld before the returned contribution', () => {
  const g = withDefault('own', 10_000);
  // 4,000 of interest from others: 1,000 each. Spain's 1,000 pay its 700 of interest and 300 of the loan.
  const got = payout(g, null, 4000);
  assert.deepEqual(g.calcLog.entries.filter((e) => e.rule === 'loanWithheld').map((e) => e.result), [{ interest: 700, repaid: 300, stillOwed: 9700 }, { interest: 0, repaid: 6000, stillOwed: 3700 }]);
  assert.deepEqual(got, { france: 12_000 + 1000 + 234 + 150 + 3000, italy: 6000 + 1000 + 233 + 75 + 1500, germany: 6000 + 1000 + 233 + 75 + 1500 });
  // The income shares of the others are their income next turn; nothing is income of Spain, and the rest is no income of anybody.
  g.turn = 7;
  for (const c of g.countries) c.gdp = 0;
  checked(g, () => taxStage(g));
  assert.deepEqual(['france', 'italy', 'germany', 'spain'].map((id) => get(g, id).nationalIncome), [1234, 1233, 1233, 0]);
});

test('a country is the lender: it gets the money, wherever it is; only the interest is its income, and all of it is late money for inflation', () => {
  for (const lender of ['portugal', 'italy']) {
    const g = withDefault(lender, 10_000);
    const own = lender === 'italy' ? 6000 : 0;
    assert.deepEqual(payout(g), { france: 12_000, italy: 6000, germany: 6000, [lender]: own + 6000 });
    assert.equal(get(g, 'spain').debt, 4700);
    g.turn = 7;
    for (const c of g.countries) c.gdp = 0;
    const before = get(g, lender).money;
    checked(g, () => { inflationStage(g); taxStage(g); });
    assert.deepEqual([get(g, lender).money, get(g, lender).nationalIncome, get(g, 'spain').nationalIncome], [before, 700, 0]);
  }
});

test('a reserve that the leader keeps is not withheld; a country in default that paid nothing gets nothing withheld', () => {
  const g = withDefault('own', 10_000);
  payout(g, { diplomacy: 0, reserve: 0.5 });
  assert.deepEqual([get(g, 'spain').debt, allianceBy(g, 'france').budget], [7700, 15_000]);
  const k = withDefault('own', 10_000);
  payout(k, { diplomacy: 0, reserve: 1 });
  assert.equal(get(k, 'spain').debt, 10_700);
  const n = withDefault('own', 10_000, { france: 40_000, italy: 0, germany: 0, spain: 0 });
  assert.deepEqual(payout(n), { france: 10_000 });
  assert.equal(get(n, 'spain').debt, 10_700);
});

test('a voluntary member that defaults has paid its 25% and is withheld from in the same turn; a country that was free from the next one', () => {
  const g = start();
  const a = alliance(g, 'france', 'italy');
  lend(g, `alliance:${a.id}`, 'italy', 10_000);
  lend(g, `alliance:${a.id}`, 'spain', 10_000);
  for (const id of ['france', 'italy', 'spain']) sets(g, `${id}.nationalIncome`, 5000);
  assert.deepEqual(payout(g), { france: 2 * 1250 });
  assert.deepEqual([get(g, 'italy').debt, get(g, 'spain').debt], [10_700 - 1250, 10_700]);
  g.turn = 6;
  assert.deepEqual(payout(g), { france: 6250 });
  assert.deepEqual([get(g, 'italy').debt, get(g, 'spain').debt], [10_700 - 1250 - 2083, 10_700 - 2083]);
});

test('members in default get nothing of what others are withheld; if all are, the leader gets it', () => {
  const g = start();
  const a = alliance(g, 'france', 'italy', 'spain');
  for (const id of ['italy', 'spain']) lend(g, `alliance:${a.id}`, id, 10_000);
  lend(g, 'portugal', 'france', 10_000);
  for (const id of ['france', 'italy', 'spain']) sets(g, `${id}.nationalIncome`, 4000);
  // All pay 1,000 and would get 1,000 back. France's goes to Portugal, and the 1,000 of the two others to France.
  assert.deepEqual(payout(g), { france: 2000, portugal: 1000 });
  assert.deepEqual(['france', 'italy', 'spain'].map((id) => get(g, id).debt), [9700, 9700, 9700]);
});

test('an alliance that pays out in stage 6 withholds too, and the split stays right', () => {
  const g = withDefault('own', 10_000);
  const a = allianceBy(g, 'france');
  for (const m of a.members) money(g, m.countryId, 10_000);
  checked(g, () => { contributionStage(g); allianceBudgetStage(g, (id) => (id === 'france' ? { diplomacy: 0.2, reserve: 0.3 } : null)); });
  assert.deepEqual(meet(g, { france: { expel: ['italy'] } }), ['']); // Italy's fifth of the whole budget; Spain is not paid out
  assert.deepEqual([get(g, 'italy').money, get(g, 'spain').debt, a.budget, a.split.diplomacy, a.split.reserve], [5000 + 6000, 10_700, 24_000, 4800, 7200]);
  checked(g, () => alliancePayoutStage(g)); // 16,800 by 40 : 20 : 20, Spain's 4,200 are withheld
  assert.deepEqual([get(g, 'spain').debt, get(g, 'spain').money, a.budget], [6500, 0, 7200]);
  const h = withDefault('own', 10_000);
  for (const m of allianceBy(h, 'france').members) money(h, m.countryId, 10_000);
  checked(h, () => { contributionStage(h); allianceBudgetStage(h); });
  assert.deepEqual(meet(h, { france: { expel: ['spain'] } }), ['']);
  assert.deepEqual([get(h, 'spain').money, get(h, 'spain').debt, allianceBy(h, 'france').budget], [0, 4700, 24_000]);
});

test('interest that is shared out in stage 6 is shared once, also when a part of it was withheld', () => {
  const g = withDefault('own', 10_000);
  const a = allianceBy(g, 'france');
  for (const m of a.members) money(g, m.countryId, 10_000);
  checked(g, () => { contributionStage(g); });
  calculate(g, { rule: 'testInterest', section: 'test', subject: 'world', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `alliance.${a.id}.budget`, amount: 4000, reason: 'loan interest' }] });
  checked(g, () => { allianceBudgetStage(g); });
  assert.deepEqual(meet(g, { france: { expel: ['italy'] } }), ['']);
  // 1,000 each; Spain's 1,000 pay 700 of interest, 234 + 233 + 233, and 300 of the loan, 150 + 75 + 75. Italy also gets its fifth of 30,000.
  assert.deepEqual(['italy', 'germany', 'spain'].map((id) => get(g, id).money), [5000 + 1000 + 233 + 75 + 6000, 5000 + 1000 + 233 + 75, 0]);
  checked(g, () => alliancePayoutStage(g)); // 24,000 by 40 : 20 : 20; Spain's 6,000 go to France and Germany, 2 : 1
  assert.deepEqual([get(g, 'germany').money, get(g, 'spain').debt, a.budget], [6308 + 6000 + 2000, 3700, 0]);
});

test('calculate withholds only from the own alliance, interest first, never more than the debt or than there is', () => {
  const g = withDefault('own', 10_000);
  const id = allianceBy(g, 'france').id;
  calculate(g, { rule: 'testMoney', section: 'test', subject: 'world', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `alliance.${id}.budget`, amount: 5000, reason: 'test' }] });
  const calc = (amount: number, interest: number, reason = 'alliance contribution withheld', from = id): Calculation => ({ rule: 'loanWithheld', section: 'test', subject: 'spain', inputs: {}, result: {}, moves: [
    { from: `alliance.${from}.budget`, to: 'spain.money', amount, reason }, { from: 'spain.money', to: `alliance.${id}.budget`, amount: interest, reason: 'withheld loan interest' },
    { from: 'spain.money', to: `alliance.${id}.budget`, amount: amount - interest, reason: 'withheld loan repaid' }, { from: 'spain.debt', to: 'outside.credit.debt', amount, reason: 'withheld loan repaid' }] });
  assert.throws(() => calculate(g, calc(2000, 600)), /must make exactly these moves/);
  assert.throws(() => calculate(g, calc(2000, 700, 'gift')), /No rule allows this payment/);
  assert.throws(() => calculate(g, calc(2000, 700, 'alliance income share withheld')), /cannot withhold 2000: it has 0/);
  assert.throws(() => calculate(g, calc(5001, 700)), /cannot withhold 5001: it has 5000/);
  assert.throws(() => calculate(g, calc(10_701, 700)), /cannot repay 10701/);
  const kept = calc(2000, 700);
  kept.moves = kept.moves?.map((m, i) => (i === 0 ? { ...m, amount: 2500 } : m)); // 500 would stay with Spain
  assert.throws(() => calculate(g, kept), /must make exactly these moves/);
  calculate(g, calc(2000, 700));
  assert.equal(get(g, 'spain').debt, 8700);
});

test('the yearly report shows what was withheld', () => {
  const g = withDefault('own', 10_000);
  payout(g);
  const lines = reportText(yearlyReport(g, 6, 'spain'));
  assert.ok(lines.includes('debt: 10,700 → 4,700 (−6,000, −56.1%)'));
  assert.ok(lines.some((x) => x.includes('why: loanWithheld (section 33') && x.includes('−6,000; inputs: part 6,000, owed 10,700; result: interest 700, repaid 5,300, stillOwed 4,700')));
  assert.ok(lines.some((x) => x.endsWith('.interest: 700 → 0 (−700, −100%)')));
});
