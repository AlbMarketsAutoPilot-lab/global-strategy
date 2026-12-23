// The money of an alliance (Phase 9 step 2): contributions, the leader's split, money that goes back, income shares, leaving,
// expulsion and endings, inflation on its reserve, the security score, and what calculate refuses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type AllianceState, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { allianceBudgetStage, alliancePayoutStage, contributionStage, type AllianceShareOrder } from '../src/game/alliance-budget.ts';
import { allianceStage, type AllianceOrder } from '../src/game/alliances.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { departmentStage } from '../src/game/departments.ts';
import { happinessScores, happinessStage, worldAverages } from '../src/game/happiness.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { yearlyReport } from '../src/game/report.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { position } from '../src/dev/fingerprint.ts';
import { playedGame, testSeed } from '../src/dev/planned-turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const only = (g: GameState): AllianceState => { assert.equal(g.alliances.length, 1); return g.alliances[0]; };
const entries = (g: GameState, rule: string, turn = g.turn): CalcEntry[] => g.calcLog.entries.filter((e) => e.rule === rule && e.turn === turn);
/** Runs something and checks the accounts and the log. */
function checked<T>(g: GameState, f: () => T): T {
  const [l, v] = [snapshot(g), calcSnapshot(g)];
  const out = f();
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return out;
}
const sets = (g: GameState, address: string, value: number): void => {
  calculate(g, { rule: 'testSet', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address, value }] });
};
const pay = (g: GameState, to: string, amount: number, reason = 'test'): void => {
  calculate(g, { rule: 'testPay', section: 'test', subject: 'world', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to, amount, reason }] });
};
const meet = (g: GameState, orders: Record<string, AllianceOrder> = {}): void => { checked(g, () => allianceStage(g, (id) => orders[id] ?? null)); };
const budget = (g: GameState, orders: Record<string, AllianceShareOrder> = {}) => checked(g, () => { contributionStage(g); return allianceBudgetStage(g, (id) => orders[id] ?? null); });
const payout = (g: GameState): void => { checked(g, () => alliancePayoutStage(g)); };

/** Spain leads these countries. Turn 2, before anybody paid; each member has money and national income as given. */
function spainWith(incomes: Record<string, number>, forced: string[] = []): GameState {
  const g = newGame(1);
  for (const o of Object.keys(incomes)) if (o !== 'spain') {
    sets(g, `world.relations.${['spain', o].sort().join('|')}`, 100);
    meet(g, { spain: { invite: [o] } });
  }
  for (const f of forced) sets(g, `${f}.membership.spain-1`, 2);
  for (const [id, n] of Object.entries(incomes)) {
    pay(g, `${id}.money`, n);
    sets(g, `${id}.nationalIncome`, n);
  }
  g.turn = 2;
  assert.deepEqual(only(g).members.map((m) => m.countryId).sort(), Object.keys(incomes).sort());
  return g;
}

test('members pay 25% or 50% of their national income before the departments split the money, not of their reserve', () => {
  const g = spainWith({ spain: 1003, france: 2000, portugal: 400 }, ['portugal']);
  pay(g, 'france.money', 5000); // a reserve
  budget(g);
  assert.deepEqual([get(g, 'spain').money, get(g, 'france').money, get(g, 'portugal').money, only(g).budget], [1003 - 250, 7000 - 500, 200, 950]);
  assert.deepEqual(entries(g, 'allianceContribution').map((e) => [e.subject, e.inputs, e.result]), [
    ['spain', { nationalIncome: 1003, share: 0.25 }, { paid: 250 }], ['france', { nationalIncome: 2000, share: 0.25 }, { paid: 500 }], ['portugal', { nationalIncome: 400, share: 0.5 }, { paid: 200 }]]);
  assert.deepEqual(only(g).split, { diplomacy: 114, science: 0, reserve: 0 });
  assert.match(String(stages.taxesAndBudget), /inflationStage.*systemStage.*taxStage.*contributionStage.*allianceBudgetStage.*departmentStage/);
  assert.match(String(stages.worldSimulation), /tradeFood.*alliancePayoutStage/);
  checked(g, () => departmentStage(g));
  assert.equal(get(g, 'spain').budget.economy, Math.floor((753 * 0.4) / 0.97)); // its 3% for diplomacy goes to the others (Phase 9 step 3)
});

test('what is not kept goes back in proportion to national income, so a forced member loses most of its extra 25%', () => {
  const g = spainWith({ spain: 1000, france: 2000, portugal: 400 }, ['portugal']);
  budget(g);
  payout(g);
  // 950 in the budget; national incomes 1000 : 2000 : 400
  assert.deepEqual([get(g, 'spain').money, get(g, 'france').money, get(g, 'portugal').money], [750 + 279, 1500 + 559, 200 + 112]);
  assert.deepEqual([only(g).budget, only(g).split], [0, { diplomacy: 0, science: 0, reserve: 0 }]);
  const v = spainWith({ spain: 1000, france: 2000 }); // only voluntary members: everybody gets back what it paid
  budget(v);
  payout(v);
  assert.deepEqual([get(v, 'spain').money, get(v, 'france').money], [1000, 2000]);
});

test('money that came back is no income: no tax, no second contribution, not in GDP; for inflation it is late money', () => {
  const g = spainWith({ spain: 1000, france: 2000 });
  budget(g);
  payout(g);
  pay(g, 'spain.money', 80, 'tourist fees');
  sets(g, 'spain.gdp', 10_000);
  g.turn = 3;
  checked(g, () => inflationStage(g));
  // late: 250 back and 80 fees; the reserve is the 750 that was there before
  assert.deepEqual(entries(g, 'reserveInflation').find((e) => e.subject === 'spain')?.inputs, { reserve: 750, lateIncome: 330, lastGdp: 10_000, highest: 0.5 });
  checked(g, () => taxStage(g));
  const e = entries(g, 'taxes').find((x) => x.subject === 'spain') as CalcEntry;
  assert.deepEqual([e.inputs.lateIncome, e.inputs.returnedContribution, e.result.tax, e.result.nationalIncome], [80, 250, 2000, 2080]);
  budget(g);
  assert.equal(entries(g, 'allianceContribution').find((x) => x.subject === 'spain')?.result.paid, 520);
});

test('the leader orders the split; it stands, unnamed parts stay, and the reserve is kept and loses to inflation', () => {
  const g = spainWith({ spain: 1000, france: 3000 });
  assert.deepEqual(only(g).shares, settings.allianceShares);
  const res = budget(g, { spain: { science: 0.1, reserve: 0.5 } });
  assert.deepEqual(res.map((r) => [r.countryId, r.refusal]), [['spain', '']]);
  assert.deepEqual([only(g).shares, only(g).split], [{ diplomacy: 0.12, science: 0.1, reserve: 0.5 }, { diplomacy: 120, science: 100, reserve: 500 }]);
  payout(g);
  assert.equal(only(g).budget, 500);
  assert.deepEqual([get(g, 'spain').money, get(g, 'france').money], [750 + 125, 2250 + 375]);
  sets(g, 'spain.gdp', 2000);
  sets(g, 'france.gdp', 3000);
  g.turn = 3;
  checked(g, () => inflationStage(g));
  assert.equal(only(g).budget, 450); // 500 ÷ 5000 = 10%
  assert.deepEqual(entries(g, 'reserveInflation').find((e) => e.subject === 'alliance.spain-1')?.result, { rate: 0.1, lost: 50 });
  budget(g); // the shares stand and count for the whole budget
  assert.deepEqual([only(g).budget, only(g).split], [1450, { diplomacy: 174, science: 145, reserve: 725 }]);
  const none = spainWith({ spain: 1000, france: 3000 });
  budget(none, { spain: { reserve: 1, diplomacy: 0 } });
  none.turn = 3; // GDP 0: the highest loss
  checked(none, () => inflationStage(none));
  assert.equal(only(none).budget, 500);
});

test('impossible orders for the split are refused in full with a reason', () => {
  const g = spainWith({ spain: 1000, france: 3000 });
  const cases: [string, AllianceShareOrder, RegExp][] = [
    ['peru', { reserve: 0.1 }, /in no alliance$/], ['france', { reserve: 0.1 }, /only the leader/], ['spain', {}, /names no part/],
    ['spain', { reserve: 0.9 }, /more than 100%: 102%$/], ['spain', { reserve: -0.1 }, /from 0 to 1: -0.1$/], ['spain', { reserve: NaN }, /from 0 to 1/],
    ['spain', { defence: 0.1 } as AllianceShareOrder, /unknown part of the budget: defence$/], ['spain', { science: 0.1, reserve: 0.9 }, /more than 100%/],
  ];
  for (const [id, order, reason] of cases) {
    const h = structuredClone(g);
    const [r] = budget(h, { [id]: order });
    assert.match(r.refusal, reason);
    assert.deepEqual(only(h).shares, settings.allianceShares);
    const e = h.calcLog.entries.find((x) => x.id === r.calcId) as CalcEntry;
    assert.deepEqual([e.rule, e.subject, e.result.refused, e.note?.endsWith(r.refusal)], ['allianceShares', id, 1, true]);
  }
});

test('who leaves loses what it paid; who is expelled gets its part at once, reserve included', () => {
  const start = (): GameState => {
    const g = spainWith({ spain: 1000, france: 2000, portugal: 1000 });
    pay(g, 'alliance.spain-1.budget', 1000); // an old reserve
    budget(g, { spain: { reserve: 0.5 } });
    assert.deepEqual([only(g).budget, only(g).split], [2000, { diplomacy: 240, science: 0, reserve: 1000 }]);
    return g;
  };
  const g = start();
  meet(g, { france: { leave: true } });
  assert.deepEqual([get(g, 'france').money, only(g).budget], [1500, 2000]);
  payout(g);
  assert.deepEqual([get(g, 'france').money, get(g, 'spain').money, get(g, 'portugal').money, only(g).budget], [1500, 750 + 500, 750 + 500, 1000]);
  const h = start();
  meet(h, { spain: { expel: ['france'] } });
  assert.deepEqual([get(h, 'france').money, only(h).budget, only(h).split], [1500 + 1000, 1000, { diplomacy: 120, science: 0, reserve: 500 }]);
  payout(h);
  assert.deepEqual([get(h, 'france').money, get(h, 'spain').money, get(h, 'portugal').money, only(h).budget], [2500, 750 + 250, 750 + 250, 500]);
});

test('dissolving pays out the whole budget; with forced members only the freed ones get their part', () => {
  const g = spainWith({ spain: 1000, france: 2000, portugal: 1000 });
  pay(g, 'alliance.spain-1.budget', 1000);
  budget(g, { spain: { reserve: 0.5 } });
  const f = structuredClone(g);
  meet(g, { spain: { dissolve: true } });
  assert.deepEqual([g.alliances, get(g, 'spain').money, get(g, 'france').money, get(g, 'portugal').money], [[], 750 + 500, 1500 + 1000, 750 + 500]);
  sets(f, 'portugal.membership.spain-1', 2);
  meet(f, { spain: { dissolve: true } });
  assert.deepEqual([only(f).members.map((m) => m.countryId), get(f, 'france').money, get(f, 'spain').money, only(f).budget], [['spain', 'portugal'], 2500, 750, 1000]);
  assert.ok(yearlyReport(g, 2, 'france').significant.some((x) => x.address === 'alliance.spain-1.shares.reserve' || x.address === 'france.membership.spain-1'));
});

test('when only the leader is left it gets the whole budget, also what the last member paid', () => {
  const g = spainWith({ spain: 1000, france: 2000 });
  budget(g, { spain: { reserve: 0.5 } });
  meet(g, { france: { leave: true } });
  assert.deepEqual([g.alliances, get(g, 'spain').money, get(g, 'france').money], [[], 750 + 750, 1500]);
  const h = spainWith({ spain: 1000, france: 2000 }); // nobody paid this turn: all members alike, nothing is lost
  pay(h, 'alliance.spain-1.budget', 101);
  meet(h, { spain: { dissolve: true } });
  assert.deepEqual([h.alliances, get(h, 'spain').money + get(h, 'france').money], [[], 3101]);
});

test('a new member pays from the next turn and gets nothing back before', () => {
  const g = spainWith({ spain: 1000, france: 2000 });
  budget(g);
  sets(g, 'world.relations.portugal|spain', 100);
  meet(g, { spain: { invite: ['portugal'] } });
  payout(g);
  assert.deepEqual([get(g, 'portugal').money, get(g, 'spain').money, get(g, 'france').money], [0, 1000, 2000]);
});

test('real income is split equally, once, and counts as national income next turn', () => {
  const g = spainWith({ spain: 1000, france: 3000, portugal: 400 });
  budget(g);
  pay(g, 'alliance.spain-1.budget', 100, 'loan interest');
  meet(g, { spain: { expel: ['portugal'] } }); // the income is shared out first, Portugal included
  payout(g);
  const e = entries(g, 'allianceIncomeShare');
  assert.deepEqual(e.map((x) => x.inputs), [{ income: 100, members: 3 }]);
  assert.deepEqual([get(g, 'spain').money, get(g, 'france').money, get(g, 'portugal').money], [1034, 3033, 433]);
  assert.equal(only(g).budget, 0);
  g.turn = 3;
  checked(g, () => taxStage(g));
  assert.deepEqual([get(g, 'spain').nationalIncome, get(g, 'france').nationalIncome], [34, 33]);
  budget(g);
  assert.deepEqual(entries(g, 'allianceContribution').map((x) => x.result.paid), [8, 8]);
  const l = spainWith({ spain: 1000, france: 3000, portugal: 400 }); // who left gets no share
  budget(l);
  pay(l, 'alliance.spain-1.budget', 100, 'tribute');
  meet(l, { portugal: { leave: true } });
  payout(l);
  assert.deepEqual([entries(l, 'allianceIncomeShare')[0].inputs.members, get(l, 'portugal').money], [2, 300]);
});

test('calculate allows a contribution only as it should be, and no other payment from an alliance', () => {
  const g = spainWith({ spain: 1000, france: 3000 });
  pay(g, 'alliance.spain-1.budget', 1000);
  const good = { from: 'spain.money', to: 'alliance.spain-1.budget', amount: 250, reason: 'alliance contribution' };
  const back = { from: 'alliance.spain-1.budget', to: 'spain.money', amount: 10, reason: 'alliance contribution returned' };
  const make = (rule: string, subject: string, ...moves: object[]) => () => calculate(g, { rule, section: '11', subject, inputs: {}, result: {}, moves: moves as never });
  const before = structuredClone(g);
  const bad: [() => unknown, RegExp][] = [
    [make('allianceContribution', 'spain', { ...good, amount: 251 }), /above 250: 251/],
    [make('allianceContribution', 'spain', { ...good, reason: 'gift' }), /must be one move/],
    [make('allianceContribution', 'spain', { ...good, to: 'france.money' }), /must be one move/],
    [make('allianceContribution', 'spain', { ...good, department: 'economy' }), /must be one move/],
    [make('allianceContribution', 'spain', { ...good, from: 'france.money' }), /must be one move/],
    [make('allianceContribution', 'spain', good, { ...good, amount: 1 }), /must be one move/],
    [make('allianceContribution', 'spain'), /must be one move/],
    [make('allianceContribution', 'peru', { ...good, from: 'peru.money' }), /in no alliance/],
    [make('gift', 'spain', good), /must name its department/],
    [make('gift', 'alliance.spain-1', back), /No rule allows/],
    [make('allianceReturn', 'alliance.spain-1', { ...back, reason: 'gift' }), /No rule allows/],
    [make('allianceReturn', 'alliance.spain-1', { ...back, to: 'peru.money' }), /No rule allows/],
    [make('allianceReturn', 'alliance.spain-1', { ...back, to: 'outside.economy.money' }), /No rule allows/],
    [make('allianceReturn', 'spain', back), /No rule allows/],
    [make('allianceIncomeShare', 'alliance.spain-1', back), /No rule allows/],
    [make('reserveInflation', 'alliance.spain-1', back), /must be one move/],
  ];
  for (const [f, why] of bad) {
    assert.throws(f, why);
    assert.deepEqual(g, before);
  }
  checked(g, () => { make('allianceContribution', 'spain', good)(); make('allianceReturn', 'alliance.spain-1', back)(); });
});

test('security: +20, +30 for a voluntary member and the leader, −10 for a forced one', () => {
  const g = spainWith({ spain: 1000, france: 3000, portugal: 400 }, ['portugal']);
  checked(g, () => happinessStage(g));
  const score = (id: string): number => entries(g, 'happiness').find((e) => e.subject === id)?.inputs.security as number;
  assert.deepEqual(['spain', 'france', 'portugal', 'italy'].map(score), [30, 30, -10, 20]);
  assert.equal(happinessScores(get(g, 'spain'), worldAverages(g), g.settings).security, 20);
});

test('without alliances the stages log nothing and change nothing', () => {
  const g = newGame(1);
  const before = position(g);
  contributionStage(g);
  allianceBudgetStage(g);
  alliancePayoutStage(g);
  assert.equal(position(g), before);
});

test('the yearly report shows the money of the own alliance', () => {
  const g = spainWith({ spain: 1000, france: 3000 });
  budget(g, { spain: { reserve: 0.5 } });
  payout(g);
  const line = yearlyReport(g, 2, 'france').significant.find((x) => x.address === 'alliance.spain-1.budget');
  assert.deepEqual([line?.end, line?.reasons.map((r) => r.rule)], [500, ['allianceContribution', 'allianceContribution', 'allianceReturn']]);
  assert.ok(!yearlyReport(g, 2, 'peru').significant.some((x) => x.address.startsWith('alliance.')));
  meet(g, { spain: { dissolve: true } });
  assert.doesNotThrow(() => yearlyReport(g, 2, 'france'));
});

test('a game with the test alliances: every contribution is paid once by the rule and nothing is left over', () => {
  const p = playedGame(testSeed, true, null, true);
  for (let t = 1; t <= 12; t++) {
    const members = new Map(p.state.alliances.flatMap((a) => a.members.map((m) => [m.countryId, a.id] as const)));
    p.play();
    const g = p.state;
    const paid = entries(g, 'allianceContribution', t);
    assert.deepEqual(paid.map((e) => e.subject).sort(), [...members.keys()].sort());
    let [put, back, diplomacy] = [0, 0, 0];
    for (const m of g.ledger.moves) if (m.turn === t) {
      if (m.reason === 'alliance contribution') { put += m.amount; assert.equal(m.amount, Math.floor((get(g, m.from.split('.')[0]).nationalIncome) / 4)); }
      if (m.reason === 'alliance contribution returned') { back += m.amount; assert.ok(members.has(m.to.split('.')[0])); }
      if (m.from.startsWith('alliance.') && m.reason !== 'alliance contribution returned') {
        assert.ok(m.reason === 'diplomacy' || m.reason === 'lost to budget efficiency', m.reason);
        diplomacy += m.amount;
      }
    }
    assert.equal(put, back + diplomacy); // reserve share 0, and step 4 does not spend yet
    assert.ok(diplomacy <= put * 0.12);
    for (const a of g.alliances) assert.deepEqual([a.budget, a.split], [0, { diplomacy: 0, science: 0, reserve: 0 }]);
  }
  assert.ok(entries(p.state, 'allianceContribution', 12).length > 5);
});

test('nextTurn takes the contributions in a normal turn', () => {
  const g = spainWith({ spain: 1000, france: 3000 });
  nextTurn(g); // the checks of the accounts and the log run inside
  assert.equal(entries(g, 'allianceContribution', 2).length + entries(g, 'allianceBudget', 2).length > 0, get(g, 'spain').nationalIncome > 0);
  assert.equal(only(g).budget, 0);
});
