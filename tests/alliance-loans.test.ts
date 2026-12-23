// Loans from an alliance (Phase 10 step 2): who decides, who can borrow, how much, the order of stage 2, repaid money, interest that
// is shared equally, what calculate and checkLoans refuse, and what happens until steps 3 and 4. Whole games: loans-game.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type AllianceState, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { allianceBudgetStage, alliancePayoutStage, contributionStage, type AllianceShareOrder } from '../src/game/alliance-budget.ts';
import { allianceStage, type AllianceOrder } from '../src/game/alliances.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { instalmentOf, payoutMoves } from '../src/game/loan-terms.ts';
import { checkLoans, lendingLeft, loanPaymentStage, loanStage, type LoanOrder } from '../src/game/loans.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const own = (g: GameState): AllianceState => { assert.equal(g.alliances.length, 1); return g.alliances[0]; };
const ally = 'alliance:spain-1';
const last = (g: GameState, rule: string) => g.calcLog.entries.filter((e) => e.rule === rule).at(-1);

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
const join = (g: GameState, orders: Record<string, AllianceOrder> = {}): string[] => checked(g, () => allianceStage(g, (id) => orders[id] ?? null)).map((r) => r.refusal);
const meet = (g: GameState, orders: Record<string, LoanOrder>): string[] => checked(g, () => loanStage(g, (id) => orders[id] ?? null))
  .map((r) => `${r.countryId} ${r.what} ${r.with}${r.refusal === '' ? '' : `: ${r.refusal}`}`);
/** Stage 2 without inflation and taxes, so the national incomes stay as they are. */
function stage2(g: GameState, shares: AllianceShareOrder | null = null, repay: Record<string, number> = {}): string[] {
  return checked(g, () => {
    contributionStage(g);
    const out = loanPaymentStage(g, (id) => repay[id] ?? null);
    allianceBudgetStage(g, (id) => (id === 'spain' ? shares : null));
    return out.map((r) => r.refusal);
  });
}
const payout = (g: GameState): void => { checked(g, () => alliancePayoutStage(g)); };

/** Turn 2: Spain leads France and Portugal (forced). They and Morocco, Germany, Italy and Japan have 100,000 of money, a GDP of 100,000 and
 *  a national income of 10,000, so the alliance gets 2,500 + 2,500 + 5,000 each turn. */
function start(): GameState {
  const g = newGame(1);
  for (const o of ['france', 'portugal']) {
    sets(g, `world.relations.${[o, 'spain'].sort().join('|')}`, 100);
    join(g, { spain: { invite: [o] } });
  }
  sets(g, 'portugal.membership.spain-1', 2);
  for (const id of ['spain', 'france', 'portugal', 'morocco', 'germany', 'italy', 'japan']) {
    calculate(g, { rule: 'testMoney', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount: 100_000, reason: 'test' }],
      sets: [{ address: `${id}.gdp`, value: 100_000 }, { address: `${id}.nationalIncome`, value: 10_000 }] });
  }
  g.turn = 2;
  return g;
}
/** The alliance has lent these amounts, paid out on turn 3; it is now turn 4. */
function lent(amounts: Record<string, number>): GameState {
  const g = start();
  meet(g, { spain: {}, ...Object.fromEntries(Object.entries(amounts).map(([id, amount]) => [id, { ask: [{ from: ally, amount }] }])) });
  g.turn = 3;
  assert.deepEqual(meet(g, { spain: { accept: Object.keys(amounts) } }), Object.keys(amounts).map((id) => `spain accept ${id}`));
  stage2(g);
  payout(g);
  g.turn = 4;
  return g;
}

test('the leader offers and answers for the alliance; the borrower names the alliance', () => {
  const g = start();
  assert.deepEqual(meet(g, { spain: { offer: [{ to: 'france', amount: 1000 }] }, morocco: { ask: [{ from: ally, amount: 2000 }] }, france: {} }), ['spain offer france', `morocco ask ${ally}`]);
  assert.deepEqual(Object.entries(g.loans).map(([k, l]) => [k, l.status, l.offeredBy]), [[`${ally}|france`, 1, ally], [`${ally}|morocco`, 1, 'morocco']]);
  g.turn = 3;
  assert.deepEqual(meet(g, { spain: { accept: ['morocco'] }, france: { accept: [ally] } }), ['spain accept morocco', `france accept ${ally}`]);
  assert.deepEqual(Object.values(g.loans).map((l) => l.status), [2, 2]);
  // Taken back and refused; a member that does not lead has no say.
  const h = start();
  meet(h, { spain: { offer: [{ to: 'france', amount: 1000 }, { to: 'italy', amount: 1000 }] }, france: {}, italy: {} });
  assert.deepEqual(meet(h, { spain: { withdraw: ['france'] }, italy: { refuse: [ally] }, portugal: { withdraw: ['italy'], accept: ['italy'] } }),
    ['spain withdraw france', 'portugal withdraw italy: there is no open offer or request between it and italy', `italy refuse ${ally}`, 'portugal accept italy: there is no open offer or request between it and italy']);
  assert.deepEqual(h.loans, {});
});

test('without its own orders a leader refuses requests, and a borrower offers', () => {
  const g = start();
  assert.deepEqual(meet(g, { france: { ask: [{ from: ally, amount: 1000 }] } }), [`france ask ${ally}`, 'spain refuse france']);
  assert.deepEqual(meet(g, { spain: { offer: [{ to: 'morocco', amount: 1000 }] } }), ['spain offer morocco', `morocco refuse ${ally}`]);
  assert.deepEqual(g.loans, {});
});

test('every reason to refuse a loan from an alliance', () => {
  const g = start();
  const why = (id: string, o: LoanOrder): string => meet(g, { [id]: o, spain: id === 'spain' ? o : {} })[0].split(': ').slice(1).join(': ');
  const offer = (to: string, amount = 1000): LoanOrder => ({ offer: [{ to, amount }] });
  const ask = (from: string, amount = 1000): LoanOrder => ({ ask: [{ from, amount }] });
  assert.equal(why('france', offer('portugal')), 'france is in an alliance and does not lend by itself');
  assert.equal(why('spain', offer('spain')), 'a country cannot make a loan with itself');
  assert.equal(why('spain', ask(ally)), 'spain leads an alliance and cannot borrow');
  assert.equal(why('spain', ask('morocco')), 'spain leads an alliance and cannot borrow');
  assert.equal(why('france', ask('germany')), 'france is in an alliance and can borrow only from it');
  assert.equal(why('germany', ask('france')), 'france is in an alliance and does not lend by itself');
  assert.equal(why('morocco', ask('spain')), 'spain is in an alliance and does not lend by itself');
  assert.equal(why('germany', offer('france')), 'france is in an alliance and can borrow only from it');
  assert.equal(why('spain', offer('japan')), `japan borders no member of ${ally}`);
  assert.equal(why('japan', ask(ally)), `japan borders no member of ${ally}`);
  assert.equal(why('japan', ask('alliance:nobody-1')), 'unknown alliance: alliance:nobody-1');
  assert.equal(why('spain', offer(ally)), `unknown country: ${ally}`);
  assert.equal(why('spain', offer('germany', 30_001)), 'more than germany may borrow, 30000');
  assert.equal(why('spain', offer('germany', 10_001)), `more than ${ally} can still promise of its contributions and reserve, 10000`);
  for (const bad of [0, -1, 1.5, NaN]) assert.match(why('spain', offer('germany', bad)), /^the amount must be more than 0/);
  // An offer that is already open, and a country with a loan. Another alliance: Germany founds one with Belgium.
  meet(g, { spain: offer('germany'), germany: {} });
  assert.equal(meet(g, { spain: offer('germany'), germany: {} })[0], `spain offer germany: there is already an open offer or request between the two, by ${ally}`);
  assert.equal(meet(g, { germany: { accept: [ally] } })[0], `germany accept ${ally}`);
  assert.equal(why('spain', offer('germany')), 'germany already has a loan');
  assert.equal(why('germany', ask('italy')), 'germany already has a loan');
  sets(g, 'world.relations.italy|switzerland', 100);
  join(g, { italy: { invite: ['switzerland'] }, switzerland: {} });
  join(g, { switzerland: { accept: ['italy'] } });
  assert.equal(why('spain', offer('switzerland')), 'switzerland is in an alliance and can borrow only from it');
});

test('an alliance can promise the contributions of its members of today and its reserve, less what it has agreed to and offered', () => {
  const g = start();
  assert.equal(lendingLeft(g, ally), 10_000);
  stage2(g, { reserve: 0.5 }); // 10,000 paid, 5,000 kept
  assert.equal(lendingLeft(g, ally), 15_000);
  meet(g, { spain: { offer: [{ to: 'france', amount: 4000 }] }, france: {}, germany: { ask: [{ from: ally, amount: 9000 }] }, italy: { ask: [{ from: ally, amount: 3000 }] } });
  assert.equal(lendingLeft(g, ally), 11_000); // its own offer counts, a request does not
  assert.deepEqual(meet(g, { france: {}, germany: {}, italy: {}, spain: { accept: ['germany', 'italy'] } }),
    ['spain accept germany', `spain accept italy: more than ${ally} can still promise of its contributions and reserve, 2000`]);
  assert.equal(lendingLeft(g, ally), 2000);
});

test('stage 2: contributions, then loans, then the split; repaid money is lent again in the same turn', () => {
  const g = lent({ france: 4000, morocco: 6000 }); // everything the alliance had on turn 3
  assert.deepEqual([own(g).budget, get(g, 'france').debt, get(g, 'morocco').debt], [0, 4000, 6000]);
  assert.deepEqual(own(g).split, { diplomacy: 0, science: 0, reserve: 0 });
  assert.equal(get(g, 'france').money, 100_000 - 2500 + 4000); // nothing came back that turn
  meet(g, { germany: { ask: [{ from: ally, amount: 10_000 }] }, spain: {} });
  meet(g, { germany: {}, spain: { accept: ['germany'] } });
  g.turn = 5;
  stage2(g, { diplomacy: 0.1, reserve: 0.2 }, { morocco: 5000 });
  // Contributions 10,000; France 570 (280 interest), Morocco 855 (420 interest) and 5,000 early; Germany takes 10,000.
  assert.deepEqual([instalmentOf(4000, g.settings), instalmentOf(6000, g.settings)], [570, 855]);
  const available = 10_000 + 290 + 435 + 5000 - 10_000;
  assert.equal(own(g).budget, available + 700);
  assert.deepEqual(last(g, 'allianceBudget')?.inputs, { available, incomeToShare: 700, diplomacyShare: 0.1, scienceShare: 0, reserveShare: 0.2 });
  assert.deepEqual(own(g).split, { diplomacy: 572, science: 0, reserve: 1145 });
  assert.equal(last(g, 'loanPayout')?.inputs.lenderMoney, available + 10_000);
  // The interest is shared equally, Portugal and the borrower France included; the rest goes back by national income.
  const before = ['spain', 'france', 'portugal'].map((id) => get(g, id).money);
  payout(g);
  assert.deepEqual(last(g, 'allianceIncomeShare')?.inputs, { income: 700, members: 3 });
  const got = ['spain', 'france', 'portugal'].map((id, i) => get(g, id).money - before[i]);
  assert.equal(got.reduce((a, b) => a + b, 0), available - 1145 + 700);
  assert.ok(Math.max(...got) - Math.min(...got) <= 2);
  assert.equal(own(g).budget, 1145);
});

test('interest is never lent or split: a loan that would need it lapses, and calculate refuses it', () => {
  const g = lent({ france: 4000 });
  meet(g, { germany: { ask: [{ from: ally, amount: 10_000 }] }, spain: {} });
  meet(g, { germany: {}, spain: { accept: ['germany'] } });
  g.turn = 5;
  sets(g, 'spain.nationalIncome', 8840); // 290 less is paid, exactly what France repays
  const enough = structuredClone(g);
  stage2(enough);
  assert.deepEqual([get(enough, 'germany').debt, own(enough).budget, own(enough).split.diplomacy], [10_000, 280, 0]);
  sets(g, 'spain.nationalIncome', 8836); // one more is missing; with the 280 interest there would be enough
  checked(g, () => contributionStage(g));
  assert.throws(() => calculate(g, { rule: 'loanPayout', section: '35.4', subject: 'germany', inputs: {}, result: {}, moves: payoutMoves(g.loans[`${ally}|germany`]) }), /cannot lend 10000: it has 9709/);
  checked(g, () => loanPaymentStage(g));
  assert.deepEqual([get(g, 'germany').debt, g.loans[`${ally}|germany`]], [0, undefined]);
  assert.match(last(g, 'loanLapse')?.note ?? '', /no longer has the money/);
  assert.equal(last(g, 'loanLapse')?.inputs.lenderMoney, 9999);
  // With the interest in the budget the same payout is still refused.
  const h = lent({ france: 4000 });
  meet(h, { germany: { ask: [{ from: ally, amount: 280 }] }, spain: {} });
  meet(h, { germany: {}, spain: { accept: ['germany'] } });
  h.turn = 5;
  calculate(h, { rule: 'loanInstalment', section: '35.4', subject: 'france', inputs: {}, result: {}, moves: [{ from: 'france.money', to: 'alliance.spain-1.budget', amount: 280, reason: 'loan interest' },
    { from: 'france.money', to: 'alliance.spain-1.budget', amount: 290, reason: 'loan repaid' }, { from: 'france.debt', to: 'outside.credit.debt', amount: 290, reason: 'loan repaid' }] });
  h.loans[`${ally}|germany`].amount = 291;
  assert.throws(() => calculate(h, { rule: 'loanPayout', section: '35.4', subject: 'germany', inputs: {}, result: {}, moves: payoutMoves(h.loans[`${ally}|germany`]) }), /cannot lend 291: it has 570/);
});

test('calculate takes money for a loan from an alliance only as its terms say', () => {
  const g = start();
  meet(g, { spain: { offer: [{ to: 'france', amount: 1000 }] }, france: {} });
  const l = g.loans[`${ally}|france`];
  checked(g, () => contributionStage(g));
  const pays = (moves: ReturnType<typeof payoutMoves>, rule = 'loanPayout') => () => calculate(g, { rule, section: '35.4', subject: 'france', inputs: {}, result: {}, moves });
  assert.throws(pays(payoutMoves(l)), /has no loan for loanPayout/);
  meet(g, { spain: {}, france: { accept: [ally] } });
  assert.throws(pays([{ ...payoutMoves(l)[0], amount: 1001 }, payoutMoves(l)[1]]), /must make exactly these moves/);
  assert.throws(pays([{ ...payoutMoves(l)[0], from: 'spain.money' }, payoutMoves(l)[1]]), /must make exactly these moves/);
  assert.throws(pays(payoutMoves(l), 'gift'), /No rule allows this payment from alliance.spain-1.budget/);
  checked(g, pays(payoutMoves(l)));
  assert.equal(own(g).budget, 9000);
});

test('inflation takes only the reserve; a loan and what is repaid are no income, a share of the interest is', () => {
  const g = lent({ morocco: 10_000 });
  const h = lent({ morocco: 10_000 });
  for (const x of [g, h]) {
    stage2(x);
    payout(x);
    x.turn = 5;
  }
  const from = g.ledger.moves.length;
  checked(g, () => { inflationStage(g); taxStage(g); });
  // Morocco paid 700 interest and 724 of the loan on turn 4: 233 or 234 is income of each member, the 724 is not.
  for (const id of ['spain', 'france', 'portugal']) {
    const tax = g.ledger.moves.slice(from).find((m) => m.to === `${id}.money`)?.amount as number;
    const more = get(g, id).nationalIncome - tax;
    assert.ok(more === 233 || more === 234, `${id}: ${more}`);
  }
  assert.ok(!g.ledger.moves.slice(from).some((m) => m.from === 'alliance.spain-1.budget')); // no reserve, so no inflation on what is lent out
  // With everything kept as reserve: 10,000 + 724 on turn 4, against a GDP of 300,000.
  const k = lent({ morocco: 10_000 });
  stage2(k, { diplomacy: 0, reserve: 1 });
  payout(k);
  assert.equal(own(k).budget, 10_724);
  k.turn = 5;
  checked(k, () => inflationStage(k));
  assert.equal(own(k).budget, 10_724 - Math.floor((10_724 * 10_724) / 300_000));
});

test('a missed payment to an alliance takes nothing in stage 2; what follows is in default.test.ts', () => {
  const g = lent({ france: 4000 });
  sets(g, 'france.nationalIncome', 0);
  get(g, 'france').money = 569;
  stage2(g);
  assert.deepEqual([get(g, 'france').money, get(g, 'france').debt], [569, 4000]);
  assert.match(last(g, 'loanMissed')?.note ?? '', new RegExp(`not enough money for the instalment to ${ally}`));
});

test('until step 4 a loan goes on when the borrower leaves, is expelled or joins, and its alliance does not end', () => {
  const g = lent({ france: 4000, morocco: 3000 });
  sets(g, 'world.relations.morocco|spain', 100);
  sets(g, 'world.relations.france|germany', 100);
  assert.deepEqual(join(g, { france: { leave: true }, germany: { invite: ['france'] } }), ['', 'france has an open loan and can join only the alliance of its lender, ' + ally]);
  // Nor can it join an alliance that exists already and has not lent it anything.
  const h = structuredClone(g);
  sets(h, 'world.relations.germany|switzerland', 100);
  join(h, { germany: { invite: ['switzerland'] }, switzerland: {} });
  assert.deepEqual(join(h, { switzerland: { accept: ['germany'] }, france: {} }), ['']);
  assert.deepEqual(join(h, { germany: { invite: ['france'] } }), ['france has an open loan and can join only the alliance of its lender, ' + ally]);
  assert.deepEqual(join(g, { spain: { invite: ['morocco'] }, morocco: {} }), ['']);
  assert.deepEqual(join(g, { morocco: { accept: ['spain'] } }), ['']);
  stage2(g);
  assert.deepEqual([get(g, 'france').debt, get(g, 'morocco').debt], [4000 - 290, 3000 - 218]);
  // Expelled, all gone, and still the alliance stays while it is owed money.
  join(g, { spain: { expel: ['morocco', 'portugal'] } });
  assert.deepEqual(own(g).members.map((m) => m.countryId), ['spain']);
  assert.deepEqual(join(g, { spain: { dissolve: true } }), ['the alliance has lent money that is not repaid yet']);
  g.turn = 5;
  stage2(g, null, { france: 4000, morocco: 4000 });
  payout(g);
  assert.deepEqual([get(g, 'france').debt, get(g, 'morocco').debt, own(g).budget], [0, 0, 0]);
  join(g);
  assert.deepEqual(g.alliances, []);
});

test('open offers of an alliance that is gone end at once, and checkLoans misses a lender that does not exist', () => {
  const g = start();
  sets(g, 'portugal.membership.spain-1', 1);
  meet(g, { spain: { offer: [{ to: 'germany', amount: 1000 }] }, germany: {} });
  allianceStage(g, (id) => (id === 'spain' ? { dissolve: true } : null)); // an offer does not keep it alive
  assert.deepEqual(g.alliances, []);
  assert.deepEqual(checkLoans(g), [`The lender of the loan ${ally}|germany is gone`]);
  const end = g.calcLog.entries.length;
  assert.deepEqual(meet(g, { germany: { accept: [ally] } }), [`germany accept ${ally}: there is no open offer or request between it and ${ally}`]);
  assert.match(g.calcLog.entries.slice(end).find((e) => e.rule === 'loanLapse')?.note ?? '', /^the alliance is gone/);
  assert.deepEqual(g.loans, {});
});

test('the yearly report shows a loan to the borrower and to every member', () => {
  const g = lent({ morocco: 4000 });
  stage2(g);
  for (const id of ['morocco', 'spain', 'portugal']) assert.match(reportText(yearlyReport(g, 4, id)).join('\n'), /alliance:spain-1\|morocco\.owed/, id);
  assert.doesNotMatch(reportText(yearlyReport(g, 4, 'germany')).join('\n'), /alliance:spain-1\|morocco/);
});
