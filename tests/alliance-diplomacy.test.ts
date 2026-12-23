// Diplomacy and relations of alliances (Phase 9 step 3): who pays, for whom it counts, the leader's order, a member's own share, the
// turn of a change, free points between voluntary allies, and what calculate refuses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type AllianceState, type GameState } from '../src/game/state.ts';
import { departmentKeys, type CountryState } from '../src/game/world-turn1.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { allianceBudgetStage, alliancePayoutStage, contributionStage } from '../src/game/alliance-budget.ts';
import { allianceStage, type AllianceOrder } from '../src/game/alliances.ts';
import { departmentStage, setShares } from '../src/game/departments.ts';
import { diplomacyShareStage, diplomacyStage, pairKey, type DiplomacyOrder, type DiplomacyResult } from '../src/game/diplomacy.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { relationsStage } from '../src/game/relations.ts';
import { yearlyReport } from '../src/game/report.ts';
import { nextTurn } from '../src/game/turn.ts';
import { playedGame, testSeed } from '../src/dev/planned-turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const only = (g: GameState): AllianceState => { assert.equal(g.alliances.length, 1); return g.alliances[0]; };
const entries = (g: GameState, rule: string, turn = g.turn): CalcEntry[] => g.calcLog.entries.filter((e) => e.rule === rule && e.turn === turn);
const near = (a: number, b: number, by = 1e-9): void => assert.ok(Math.abs(a - b) <= by, `${a}, expected ${b}`);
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
const pay = (g: GameState, to: string, amount: number): void => {
  calculate(g, { rule: 'testPay', section: 'test', subject: 'world', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to, amount, reason: 'test' }] });
};
const meet = (g: GameState, orders: Record<string, AllianceOrder> = {}): void => { checked(g, () => allianceStage(g, (id) => orders[id] ?? null)); };
const order = (g: GameState, orders: Record<string, DiplomacyOrder>): DiplomacyResult[] => checked(g, () => diplomacyShareStage(g, (id) => orders[id] ?? null));
const spend = (g: GameState): void => { checked(g, () => diplomacyStage(g)); };
const relate = (g: GameState): void => { checked(g, () => relationsStage(g)); };
const payment = (g: GameState, subject: string): CalcEntry | undefined => entries(g, 'diplomacyPayment').find((e) => e.subject === subject);
/** The result of the pair's relation this turn. */
const pair = (g: GameState, a: string, b: string): CalcEntry | undefined => entries(g, 'relation').find((e) => e.note === pairKey(a, b).replace('|', ' and '));

/** National income 1,000,000 everywhere, no money and full efficiency; turn 2. The first of each group leads the others. */
function world(...groups: string[][]): GameState {
  const g = newGame(1);
  for (const c of g.countries) { c.nationalIncome = 1_000_000; c.budgetEfficiency = 1; }
  for (const [leader, ...others] of groups) for (const o of others) {
    sets(g, `world.relations.${pairKey(leader, o)}`, 100);
    meet(g, { [leader]: { invite: [o] } });
  }
  for (const k of Object.keys(g.relations)) sets(g, `world.relations.${k}`, 0);
  g.turn = 2;
  assert.deepEqual(g.alliances.map((a) => a.members.length), groups.map((x) => x.length));
  return g;
}
/** Gives an alliance money that is all for diplomacy, as after stage 2. */
function fund(g: GameState, allianceId: string, amount: number): void {
  pay(g, `alliance.${allianceId}.budget`, amount);
  sets(g, `alliance.${allianceId}.split.diplomacy`, amount);
}
function fundCountry(g: GameState, id: string, amount: number): void {
  pay(g, `${id}.money`, amount);
  sets(g, `${id}.budget.diplomacy`, amount);
}

test('the alliance pays at the efficiency of its leader; the loss is a move of its own and the split goes down', () => {
  const g = world(['spain', 'france', 'portugal']);
  get(g, 'spain').budgetEfficiency = 0.8;
  get(g, 'france').budgetEfficiency = 0.5;
  order(g, { spain: { peru: 1 } });
  fund(g, 'spain-1', 5000);
  spend(g);
  const e = payment(g, 'alliance.spain-1') as CalcEntry;
  assert.deepEqual([e.inputs, e.result], [{ diplomacyBudget: 5000, efficiency: 0.8, ownOrder: 1 }, { effective: 4000, lost: 1000, cut: 0, 'to.peru': 4000 }]);
  assert.deepEqual(g.ledger.moves.filter((m) => m.calcId === e.id).map((m) => [m.from, m.to, m.amount, m.reason]),
    [['alliance.spain-1.budget', 'outside.economy.money', 4000, 'diplomacy'], ['alliance.spain-1.budget', 'outside.economy.money', 1000, 'lost to budget efficiency']]);
  assert.deepEqual([only(g).budget, only(g).split.diplomacy, get(g, 'peru').money], [0, 0, 0]);
});

test('the money counts for every member; what targets cannot use goes back to the members', () => {
  const g = world(['spain', 'france', 'portugal']);
  order(g, { spain: { peru: 1, chile: 1 } });
  for (const id of ['spain', 'france', 'portugal']) pay(g, `${id}.money`, 1_000_000);
  checked(g, () => { contributionStage(g); return allianceBudgetStage(g, (id) => (id === 'spain' ? { diplomacy: 0.5 } : null)); }); // 750,000 paid, 375,000 for diplomacy
  spend(g);
  assert.deepEqual(payment(g, 'alliance.spain-1')?.result, { effective: 20_000, lost: 0, cut: 0, 'to.peru': 10_000, 'to.chile': 10_000 });
  assert.equal(only(g).split.diplomacy, 355_000);
  relate(g);
  for (const m of ['spain', 'france', 'portugal']) for (const t of ['peru', 'chile']) {
    assert.deepEqual([pair(g, m, t)?.result.diplomacy, g.relations[pairKey(m, t)]], [40, 8], `${m} and ${t}`);
  }
  checked(g, () => alliancePayoutStage(g));
  assert.deepEqual([only(g).budget, ['spain', 'france', 'portugal'].map((id) => get(g, id).money)], [0, [993_334, 993_333, 993_333]]);
});

test('a country against an alliance: naming any member spends on the whole alliance, against the income of all members', () => {
  const g = world(['spain', 'france', 'portugal']);
  order(g, { peru: { france: 1, portugal: 1, chile: 2 } });
  fundCountry(g, 'peru', 30_000);
  spend(g);
  assert.deepEqual(payment(g, 'peru')?.result, { effective: 30_000, lost: 0, cut: 0, 'to.chile': 10_000, 'to.spain-1': 20_000 });
});

test('two alliances: both sides count, against the income of the other, and together at most 40', () => {
  const g = world(['spain', 'france'], ['peru', 'chile', 'bolivia']);
  order(g, { spain: { bolivia: 1 }, peru: { spain: 1 } });
  fund(g, 'spain-1', 15_000); // half of what the 3 million need
  fund(g, 'peru-1', 5000); // a quarter of what the 2 million need
  spend(g);
  relate(g);
  for (const a of ['spain', 'france']) for (const b of ['peru', 'chile', 'bolivia']) {
    const e = pair(g, a, b) as CalcEntry;
    near(e.result.diplomacy, 4000 * (15_000 / 3e6 + 5000 / 2e6)); // 30
    assert.deepEqual([e.inputs['spentBy.spain-1'], e.inputs['budgetOf.peru-1'], e.inputs['spentBy.peru-1'], e.inputs['budgetOf.spain-1']], [15_000, 3e6, 5000, 2e6]);
  }
  g.turn = 3;
  fund(g, 'spain-1', 30_000);
  fund(g, 'peru-1', 20_000);
  spend(g);
  assert.deepEqual([payment(g, 'alliance.spain-1')?.result, payment(g, 'alliance.peru-1')?.result],
    [{ effective: 15_000, lost: 0, cut: 15_000, 'to.peru-1': 15_000 }, { effective: 10_000, lost: 0, cut: 10_000, 'to.spain-1': 10_000 }]);
  relate(g);
  near((pair(g, 'france', 'chile') as CalcEntry).result.diplomacy, 40);
});

test('without an order the money goes to the neighbours of all members, never to a member or a sanctioned country', () => {
  const g = world(['spain', 'france', 'portugal']);
  const neighbours = new Set(['spain', 'france', 'portugal'].flatMap((id) => [...get(g, id).landNeighbours, ...get(g, id).seaNeighbours].map((n) => n.id)));
  for (const id of ['spain', 'france', 'portugal']) neighbours.delete(id);
  fund(g, 'spain-1', 1_000_000);
  spend(g);
  const targets = (): string[] => Object.keys(payment(g, 'alliance.spain-1')?.result ?? {}).filter((k) => k.startsWith('to.')).map((k) => k.slice(3)).sort();
  assert.deepEqual(targets(), [...neighbours].sort());
  g.turn = 3;
  assert.ok(neighbours.delete('germany'));
  g.sanctions['spain-1|country:germany'] = { allianceId: 'spain-1', against: 'country', target: 'germany', sinceTurn: 3, status: 1 };
  fund(g, 'spain-1', 1_000_000);
  spend(g);
  assert.deepEqual(targets(), [...neighbours].sort());
});

test('the leader orders for the alliance; members are refused and their own old order waits', () => {
  const g = world(['spain', 'france', 'portugal']);
  get(g, 'france').diplomacyShares = { japan: 1 };
  const done = order(g, { spain: { peru: 3, chile: 1 }, france: { peru: 1 } });
  const [france, spain] = ['france', 'spain'].map((id) => done.find((x) => x.countryId === id) as DiplomacyResult);
  assert.deepEqual([france.countryId, france.reason], ['france', 'its alliance decides on diplomacy, and only the leader gives orders']);
  assert.ok(spain.done);
  assert.deepEqual([only(g).diplomacyShares, get(g, 'spain').diplomacyShares], [{ peru: 0.75, chile: 0.25 }, {}]);
  assert.deepEqual(order(g, { spain: { portugal: 1 } })[0].reason, 'portugal is a member of its own alliance');
  assert.deepEqual(order(g, { spain: { atlantis: 1 } })[0].reason, 'unknown country: atlantis');
  order(g, { spain: { chile: 1 } });
  assert.deepEqual(only(g).diplomacyShares, { chile: 1 });
  assert.ok(yearlyReport(g, 2, 'portugal').significant.some((x) => x.address === 'alliance.spain-1.diplomacyShares.chile'));
  fund(g, 'spain-1', 100);
  spend(g);
  assert.equal(payment(g, 'alliance.spain-1')?.result['to.japan'], undefined);
  meet(g, { france: { leave: true } });
  g.turn = 3;
  fundCountry(g, 'france', 100);
  spend(g);
  assert.equal(payment(g, 'france')?.result['to.japan'], 100);
  meet(g, { spain: { dissolve: true } });
  assert.deepEqual(g.alliances, []);
});

test('a named country that has become a member is left out, and one that joined another alliance stands for all of it', () => {
  const g = world(['spain', 'france']);
  order(g, { spain: { portugal: 1, peru: 1 } });
  sets(g, 'world.relations.portugal|spain', 100);
  sets(g, 'world.relations.chile|peru', 100);
  meet(g, { spain: { invite: ['portugal'] }, peru: { invite: ['chile'] } });
  fund(g, 'spain-1', 1000);
  spend(g);
  assert.deepEqual(payment(g, 'alliance.spain-1')?.result, { effective: 1000, lost: 0, cut: 0, 'to.peru-2': 1000 });
});

test("a member's diplomacy share goes to its other departments in proportion and comes back by itself", () => {
  const g = world(['spain', 'france', 'portugal']);
  setShares(g, get(g, 'spain'), { economy: 0.3 }); // together 90%
  for (const id of ['spain', 'france', 'peru']) pay(g, `${id}.money`, 1_000_000);
  checked(g, () => departmentStage(g));
  const of = (id: string): number[] => departmentKeys.map((k) => get(g, id).budget[k]);
  const shares = get(g, 'spain').departmentShares;
  assert.equal(shares.diplomacy, 0.03);
  for (const k of departmentKeys) near(get(g, 'spain').budget[k], k === 'diplomacy' ? 0 : 1_000_000 * shares[k] * (0.9 / 0.87), 1);
  near(of('spain').reduce((a, b) => a + b, 0), 900_000, departmentKeys.length); // the reserve stays 10%
  assert.equal(get(g, 'france').budget.diplomacy, 0);
  assert.equal(get(g, 'peru').budget.diplomacy, 30_000);
  assert.equal(entries(g, 'departmentBudget').find((e) => e.subject === 'france')?.inputs.diplomacyShareOfAllianceMember, 0.03);
  meet(g, { france: { leave: true } });
  g.turn = 3;
  checked(g, () => departmentStage(g));
  assert.equal(get(g, 'france').budget.diplomacy, 30_000);
  setShares(g, get(g, 'spain'), { economy: 0, health: 0, infrastructure: 0, education: 0, science: 0, diplomacy: 1 });
  checked(g, () => departmentStage(g));
  assert.deepEqual(of('spain'), departmentKeys.map(() => 0), 'nothing else has a share, so all is reserve');
});

test('the turn a country joins: its department still pays, for the whole new side; who leaves has no diplomacy money that turn', () => {
  const g = world(['spain', 'france']);
  order(g, { spain: { peru: 1 } });
  get(g, 'portugal').budgetEfficiency = 0.9;
  fund(g, 'spain-1', 3000);
  fundCountry(g, 'portugal', 1000);
  sets(g, 'world.relations.portugal|spain', 100);
  meet(g, { spain: { invite: ['portugal'] } });
  spend(g);
  assert.deepEqual(payment(g, 'alliance.spain-1')?.result, { effective: 3000, lost: 0, cut: 0, 'to.peru': 3000 });
  assert.deepEqual(payment(g, 'portugal')?.result, { effective: 900, lost: 100, cut: 0, 'to.peru': 900 });
  relate(g);
  for (const m of ['spain', 'france', 'portugal']) near((pair(g, m, 'peru') as CalcEntry).result.diplomacy, 15.6);
  g.turn = 3;
  for (const id of ['spain', 'france', 'portugal']) pay(g, `${id}.money`, 1_000_000);
  checked(g, () => { contributionStage(g); allianceBudgetStage(g); departmentStage(g); });
  meet(g, { portugal: { leave: true } });
  spend(g);
  assert.equal(payment(g, 'portugal'), undefined);
  relate(g);
  assert.equal(pair(g, 'portugal', 'peru')?.result.diplomacy, 0);
  assert.ok((pair(g, 'france', 'peru') as CalcEntry).result.diplomacy > 0);
});

test('the turn an alliance is founded both members still pay, for one side', () => {
  const g = world();
  for (const id of ['spain', 'portugal']) { get(g, id).diplomacyShares = { japan: 1 }; fundCountry(g, id, 1000); }
  sets(g, 'world.relations.portugal|spain', 100);
  meet(g, { spain: { invite: ['portugal'] } });
  spend(g); // the alliance has no order, so the neighbours of both are the targets, not Japan
  relate(g);
  const [s, p] = [payment(g, 'spain') as CalcEntry, payment(g, 'portugal') as CalcEntry];
  assert.deepEqual([s.result, s.result['to.japan'], s.result['to.portugal']], [p.result, undefined, undefined]);
  const france = pair(g, 'portugal', 'france') as CalcEntry;
  assert.equal(france.inputs['spentBy.spain-2'], s.result['to.france'] + p.result['to.france']);
});

test('voluntary allies get 40 points for free until one leaves; forced members get none with their allies', () => {
  const g = world(['spain', 'france', 'portugal', 'morocco']);
  sets(g, 'morocco.membership.spain-1', 2);
  relate(g);
  for (const [a, b] of [['spain', 'france'], ['france', 'portugal']]) {
    assert.deepEqual([pair(g, a, b)?.inputs, pair(g, a, b)?.result], [{ before: 0, voluntaryAllies: 1 }, { diplomacy: 40, trade: 0, target: 40, relation: 8 }]);
  }
  assert.equal(pair(g, 'spain', 'morocco'), undefined);
  meet(g, { france: { leave: true } });
  g.turn = 3;
  relate(g);
  near(g.relations['france|spain'], 6.4);
  near(g.relations['portugal|spain'], 14.4);
  assert.deepEqual(entries(g, 'diplomacyPayment'), []);
});

test('calculate lets out of an alliance only diplomacy within its part, to nobody, by its own rule', () => {
  const g = world(['spain', 'france']);
  fund(g, 'spain-1', 1000);
  pay(g, 'alliance.spain-1.budget', 1000);
  const before = JSON.stringify([g.alliances, g.ledger, g.calcLog]);
  const good = { from: 'alliance.spain-1.budget', to: 'outside.economy.money', amount: 10, reason: 'diplomacy' };
  const attempt = (move: Partial<typeof good>, rule = 'diplomacyPayment', subject = 'alliance.spain-1') =>
    () => calculate(g, { rule, section: '49', subject, inputs: {}, result: {}, moves: [{ ...good, ...move }] });
  assert.throws(attempt({ amount: 1001 }), /would go below 0/);
  assert.throws(() => calculate(g, { rule: 'diplomacyPayment', section: '49', subject: 'alliance.spain-1', inputs: {}, result: {}, moves: [{ ...good, amount: 600 }, { ...good, amount: 600, reason: 'lost to budget efficiency' }] }), /would go below 0/);
  assert.throws(attempt({ to: 'france.money' }), /No rule allows/);
  assert.throws(attempt({ reason: 'gift' }), /No rule allows/);
  assert.throws(attempt({}, 'other'), /No rule allows/);
  assert.throws(attempt({}, 'diplomacyPayment', 'spain'), /No rule allows/);
  assert.equal(JSON.stringify([g.alliances, g.ledger, g.calcLog]), before);
  attempt({})();
  assert.deepEqual([only(g).split.diplomacy, only(g).budget], [990, 1990]);
});

test('a game with the test alliances: every diplomacy score follows from the payments of the two sides', () => {
  const p = playedGame(testSeed, true, null, true);
  let between = 0;
  for (let t = 1; t <= 12; t++) {
    const paying = new Set(p.state.alliances.flatMap((a) => a.members.map((m) => m.countryId)));
    p.play();
    const g = p.state;
    const sideOf = (id: string): string => get(g, id).allianceId ?? id;
    const income = new Map<string, number>();
    for (const c of g.countries) income.set(sideOf(c.data.id), (income.get(sideOf(c.data.id)) ?? 0) + c.nationalIncome);
    const spent = new Map<string, number>();
    for (const e of entries(g, 'diplomacyPayment', t)) {
      assert.ok(!paying.has(e.subject), `${e.subject} was a member at the split and pays nothing itself`);
      const by = e.subject.startsWith('alliance.') ? e.subject.slice(9) : sideOf(e.subject);
      for (const [k, n] of Object.entries(e.result)) if (k.startsWith('to.')) spent.set(`${by}>${k.slice(3)}`, (spent.get(`${by}>${k.slice(3)}`) ?? 0) + n);
    }
    const seen = new Set<string>();
    for (const e of entries(g, 'relation', t)) {
      const [a, b] = (e.note as string).split(' and ').map(sideOf);
      seen.add(`${a}>${b}`).add(`${b}>${a}`);
      const points = (x: string, y: string): number => { const n = spent.get(`${x}>${y}`) ?? 0; return n === 0 ? 0 : income.get(y) === 0 ? 40 : (4000 * n) / (income.get(y) as number); };
      near(e.result.diplomacy, a === b ? 40 : Math.min(40, points(a, b) + points(b, a)));
      if (a !== b && g.alliances.some((x) => x.id === a) && g.alliances.some((x) => x.id === b)) between++;
    }
    for (const a of g.alliances) for (const x of a.members) for (const y of a.members) if (x.countryId < y.countryId) assert.ok(g.relations[`${x.countryId}|${y.countryId}`] >= 8);
  }
  assert.ok(between > 0, 'two alliances met');
});

test('nextTurn spends the alliance money in a normal turn', () => {
  const g = world(['spain', 'france']);
  nextTurn(g); // the checks of the accounts and the log run inside
  nextTurn(g);
  assert.ok(entries(g, 'diplomacyPayment', g.turn - 1).some((e) => e.subject === 'alliance.spain-1'));
  assert.equal(only(g).budget, 0);
});
