import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { diplomacyPoints, nextRelation, relation, relationsStage, tradeScore } from '../src/game/relations.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { yearlyReport } from '../src/game/report.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a}, expected ${b}`);

/** Records diplomacy money as the payment stage does. */
const spend = (g: GameState, from: string, to: Record<string, number>): void => {
  calculate(g, { rule: 'diplomacyPayment', section: '49', subject: from, inputs: {}, result: { effective: 1, lost: 0, cut: 0, ...Object.fromEntries(Object.entries(to).map(([k, v]) => [`to.${k}`, v])) } });
};
/** Records a sale of one unit as the market does. */
const sell = (g: GameState, seller: string, buyer: string, paid: number, rule = 'trade'): void => {
  calculate(g, { rule: 'testStock', section: 'test', subject: seller, inputs: {}, result: {}, moves: [{ from: 'outside.nature.coalKt', to: `${seller}.stocks.coalKt`, amount: 1 }] });
  calculate(g, { rule, section: '53', subject: buyer, inputs: {}, result: { paid, transport: 9 }, moves: [{ from: `${seller}.stocks.coalKt`, to: `${buyer}.stocks.coalKt`, amount: 1 }] });
};

test('the example of section 49: diplomacy 20 + trade 15 + culture 12 = 47, and R moves from 10 to 17.4', () => {
  const d = diplomacyPoints(500_000, 100_000_000, settings);
  const t = tradeScore(5, 100, settings);
  assert.deepEqual([d, t], [20, 15]);
  near(nextRelation(10, d + t + 12, settings), 17.4, 'R'); // culture comes with its phase
});

test('limits: 40 for the money of both sides together, 30 for trade, full scores for a budget or a GDP of 0, −100 to 100', () => {
  const g = newGame(1);
  for (const id of ['spain', 'peru', 'japan', 'chile', 'france']) Object.assign(get(g, id), { nationalIncome: 1_000_000, gdp: 1000 });
  get(g, 'chile').nationalIncome = 0;
  get(g, 'france').gdp = 0;
  spend(g, 'spain', { peru: 5000, japan: 9000, chile: 1 });
  spend(g, 'peru', { spain: 2500 });
  spend(g, 'japan', { spain: 9000 });
  sell(g, 'peru', 'japan', 30);
  sell(g, 'japan', 'peru', 20, 'foodTrade');
  sell(g, 'chile', 'japan', 500);
  sell(g, 'france', 'japan', 1);
  const before = calcSnapshot(g);
  relationsStage(g);
  const all = Object.fromEntries(g.calcLog.entries.filter((e) => e.rule === 'relation').map((e) => [e.note, e.result]));
  const part = (k: string): number[] => [all[k].diplomacy, all[k].trade];
  assert.deepEqual(part('peru and spain'), [30, 0]);
  assert.deepEqual(part('japan and spain'), [40, 0], '36 + 36 points');
  assert.deepEqual(part('chile and spain'), [40, 0], 'no national budget');
  assert.deepEqual(part('japan and peru'), [0, 15], 'both directions, without transport');
  assert.deepEqual(part('chile and japan'), [0, 30]);
  assert.deepEqual(part('france and japan'), [0, 30], 'no GDP');
  assert.equal(Object.keys(all).length, 6);
  near(relation(g, 'spain', 'peru'), 6, 'R');
  assert.equal(relation(g, 'peru', 'spain'), relation(g, 'spain', 'peru'));
  assert.equal(relation(g, 'peru', 'france'), 0);
  assert.deepEqual(g.calcLog.entries.find((e) => e.note === 'peru and spain')?.inputs, { before: 0, 'spentBy.peru': 2500, 'budgetOf.spain': 1_000_000, 'spentBy.spain': 5000, 'budgetOf.peru': 1_000_000 });
  assert.deepEqual(checkCalcLog(before, g), []);
  assert.deepEqual([nextRelation(100, 500, settings), nextRelation(-100, -500, settings)], [100, -100]);
  assert.equal(yearlyReport(g, 1, 'spain').significant.filter((l) => l.address.startsWith('world.relations.')).length, 3, 'the report shows the country’s own relations');
});

test('without money and trade a relation fades to exactly 0, from above and below, and is then neither stored nor logged; very small targets start nothing', () => {
  const g = newGame(1);
  Object.assign(g.relations, { 'peru|spain': 40, 'france|japan': -40 });
  let turns = 0;
  while (Object.keys(g.relations).length > 0) {
    const was = relation(g, 'spain', 'peru');
    relationsStage(g);
    turns++;
    near(relation(g, 'spain', 'peru'), was * 0.8 < 0.1 ? 0 : was * 0.8, 'R');
    near(relation(g, 'japan', 'france'), -relation(g, 'spain', 'peru'), 'below 0');
  }
  assert.equal(turns, 27, '40 × 0.8^27 is the first below 0.1');
  const logged = g.calcLog.entries.length;
  get(g, 'japan').gdp = get(g, 'peru').gdp = 100_000;
  sell(g, 'peru', 'japan', 160); // target 0.48, first step 0.096
  relationsStage(g);
  assert.deepEqual([g.relations, g.calcLog.entries.length], [{}, logged + 2]);
});

test('a relation is refused outside −100 to 100 and for pairs that do not exist; wrong settings are refused', () => {
  const g = newGame(1);
  const set = (pair: string, value: number) => () => calculate(g, { rule: 'r', section: '49', subject: 'world', inputs: {}, result: {}, sets: [{ address: `world.relations.${pair}`, value }] });
  for (const v of [101, -101, NaN]) assert.throws(set('peru|spain', v), /from -100 to 100/);
  for (const p of ['spain|peru', 'spain|spain', 'spain', 'peru|spain|usa']) assert.throws(set(p, 1), /Unknown value address/);
  assert.throws(set('atlantis|spain', 1), /Unknown country/);
  assert.deepEqual(g.relations, {});
  for (const [k, v] of [['move', 1.1], ['tradePerGdp', -1], ['highestTradeScore', NaN], ['smallest', -1]] as const) {
    assert.throws(() => relationsStage(newGame(1, { ...settings, relations: { ...settings.relations, [k]: v } } as unknown as Settings)), new RegExp(k));
  }
});

test('20 turns: every relation follows the formula, pairs without money or trade stay at 0, and no other value changes', () => {
  const g = newGame(5);
  const without = newGame(5);
  const off = { ...stages, annualResults: (s: GameState): void => {
    const real = s.settings;
    s.settings = { ...real, relations: { ...real.relations, move: 0 } } as unknown as Settings; // relations never start
    stages.annualResults(s);
    s.settings = real;
  } };
  let expected = new Map<string, number>();
  const touched = new Set<string>();
  for (let t = 1; t <= 20; t++) {
    const from = g.calcLog.entries.length;
    nextTurn(g);
    nextTurn(without, { stages: off });
    const points = new Map<string, number>();
    const traded = new Map<string, number>();
    const add = (m: Map<string, number>, a: string, b: string, n: number): void => { const k = [a, b].sort().join('|'); m.set(k, (m.get(k) ?? 0) + n); touched.add(k); };
    let logged = 0;
    for (const e of g.calcLog.entries.slice(from)) {
      if (e.rule === 'diplomacyPayment') for (const [k, n] of Object.entries(e.result)) { if (k.startsWith('to.')) add(points, e.subject, k.slice(3), 4000 * n / get(g, k.slice(3)).nationalIncome); }
      if (e.rule === 'trade' || e.rule === 'foodTrade') add(traded, e.subject, (e.note as string).replace(/^bought from ([\w-]+).*$/, '$1'), e.result.paid);
      if (e.rule === 'relation') logged++;
    }
    const next = new Map<string, number>();
    let had = 0;
    for (const k of new Set([...expected.keys(), ...points.keys(), ...traded.keys()])) {
      const [a, b] = k.split('|');
      const target = Math.min(40, points.get(k) ?? 0) + Math.min(30, 300 * (traded.get(k) ?? 0) / Math.min(get(g, a).gdp, get(g, b).gdp));
      const r = 0.8 * (expected.get(k) ?? 0) + 0.2 * target;
      if (r >= 0.1) next.set(k, r);
      if (r >= 0.1 || expected.has(k)) had++;
    }
    expected = next;
    assert.deepEqual(Object.keys(g.relations).sort(), [...expected.keys()].sort(), `turn ${t}`);
    for (const [k, r] of expected) near(g.relations[k], r, `turn ${t} ${k}`);
    assert.equal(logged, had);
  }
  assert.ok(expected.size > 300 && touched.size < 140 * 139 / 2);
  for (const c of g.countries) for (const o of g.countries) if (c !== o && !touched.has([c.data.id, o.data.id].sort().join('|'))) assert.equal(relation(g, c.data.id, o.data.id), 0);
  assert.deepEqual(without.relations, {});
  assert.equal(JSON.stringify(g.countries), JSON.stringify(without.countries));
  assert.equal(JSON.stringify(g.prices), JSON.stringify(without.prices));
  assert.equal(g.ledger.moves.length, without.ledger.moves.length);
});
