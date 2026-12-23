import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, roundDown, snapshot } from '../src/game/ledger.ts';
import { inflationStage, labourOnlyGdp, taxStage } from '../src/game/budget.ts';
import { tradeResources } from '../src/game/trade.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { yearlyReport } from '../src/game/report.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const withRate = (taxRate: number): Settings => ({ ...settings, taxRate }) as unknown as Settings;

test('the first budget of section 6: 20% of the labour-only GDP of 5.11 billion = 1.02 billion', () => {
  const g = newGame(1);
  const c = g.countries[0];
  c.workers = { unskilled: 4063656, skilled: 456591, expert: 45659 };
  assert.equal(labourOnlyGdp(c, settings), 5113815000);
  taxStage(g);
  assert.equal(c.money, 1022763000);
  assert.equal(c.peopleMoney, 4091052000);
  assert.equal(c.gdp, 0, 'GDP itself is counted in stage 9');
});

test('from turn 2: last turn’s GDP without the resource sales the budget already has; the reserve stays', () => {
  const g = newGame(1);
  g.turn = 2;
  const c = get(g, 'spain');
  Object.assign(c, { gdp: 1003, resourceSales: 100, money: 150 });
  taxStage(g);
  assert.equal(c.money, 150 + 180, '20% of 903, rounded down');
  assert.equal(c.peopleMoney, 723);
  assert.deepEqual(g.calcLog.entries.map((e) => [e.rule, e.subject, e.inputs, e.result]), [['taxes', 'spain',
    { taxRate: 0.2, reserve: 150, lastGdp: 1003, lastResourceSales: 100, lateIncome: 0 }, { tax: 180, available: 330, peopleMoney: 723, nationalIncome: 180 }]], 'countries without income are not logged');
  c.gdp = c.resourceSales = 0;
  taxStage(g);
  assert.deepEqual([c.money, c.peopleMoney], [330, 0], 'no GDP: no tax, and the people have nothing left');
});

test('tax rates 0 and 50%, the highest of an autocracy, work, others are refused', () => {
  for (const [rate, share] of [[0, 0], [0.5, 0.5]]) {
    const g = newGame(1, withRate(rate));
    taxStage(g);
    for (const c of g.countries) {
      const all = labourOnlyGdp(c, settings);
      assert.deepEqual([c.money, c.peopleMoney], [Math.floor(all * share), all - Math.floor(all * share)]);
    }
  }
  for (const bad of [-0.1, 0.51, 1.1, NaN]) assert.throws(() => taxStage(newGame(1, withRate(bad))), /taxRate/);
});

test('20 turns without orders: money = all taxes so far less what the departments spent and inflation took, each 20% of the GDP before; the people never spend more than they have', () => {
  const g = newGame(1);
  const sum = new Map<string, number>();
  const spent = new Map<string, number>();
  let seen = 0;
  for (let t = 1; t <= 20; t++) {
    const base = new Map(g.countries.map((c) => [c.data.id, t === 1 ? labourOnlyGdp(c, settings) : c.gdp]));
    nextTurn(g);
    for (; seen < g.ledger.moves.length; seen++) {
      const m = g.ledger.moves[seen];
      if (m.kind === 'money' && !m.from.startsWith('outside.')) spent.set(m.from.split('.')[0], (spent.get(m.from.split('.')[0]) ?? 0) + m.amount);
    }
    const food = new Map<string, number>();
    for (let i = g.calcLog.entries.length - 1; i >= 0 && g.calcLog.entries[i].turn === t; i--) {
      const e = g.calcLog.entries[i];
      if (e.rule === 'foodTrade') food.set(e.subject, (food.get(e.subject) ?? 0) + e.result.paid + e.result.transport);
    }
    for (const c of g.countries) {
      const id = c.data.id;
      const income = base.get(id) as number;
      const tax = roundDown(income * 0.2, 1);
      assert.ok(Math.abs(tax - income / 5) < 1);
      sum.set(id, (sum.get(id) ?? 0) + tax);
      assert.equal(c.money, (sum.get(id) as number) - (spent.get(id) ?? 0), `turn ${t} ${id}`);
      assert.equal(c.peopleMoney, income - tax);
      assert.ok((food.get(id) ?? 0) <= c.peopleMoney, id);
    }
  }
  const line = yearlyReport(g, 20, 'spain').significant.find((l) => l.address === 'spain.money');
  assert.deepEqual(line?.reasons.map((r) => r.rule).sort(), ['defaultEnrolment', 'diplomacyPayment', 'infrastructure', 'reserveInflation', 'services', 'spyingPayment', 'studentPlaces', 'taxes'], 'the report explains the budget');
});

test('tax money buys resources; the seller’s budget gets the full price once and no tax on it next turn', () => {
  const g = newGame(1, { ...settings, departmentShares: { ...settings.departmentShares, health: 0, infrastructure: 0, education: 0, diplomacy: 0, spying: 0 }, reserveInflation: { highest: 0 } } as unknown as Settings);
  const c = get(g, 'spain');
  nextTurn(g, { stages: { ...stages, worldSimulation: (s) => {
    calculate(s, { rule: 'testMine', section: 'test', subject: 'spain', inputs: {}, result: {}, moves: [{ from: 'outside.nature.coalKt', to: 'spain.stocks.coalKt', amount: 1000, reason: 'test' }] });
    const r = tradeResources(s, [{ countryId: 'portugal', resource: 'coalKt', amount: 1000 }]);
    assert.equal(r.orders[0].bought, 1000);
    stages.worldSimulation(s);
  } } });
  const price = g.calcLog.entries.find((e) => e.rule === 'trade')?.inputs.price as number;
  const first = Math.floor(labourOnlyGdp(get(newGame(1), 'spain'), settings) * 0.2);
  assert.equal(c.resourceSales, 1000 * price);
  assert.equal(c.money, first + 1000 * price);
  const expected = c.money + Math.floor((c.gdp - 1000 * price) * 0.2);
  nextTurn(g);
  assert.equal(c.money, expected);
});

/** Turn 2: spain had this much money in turn 1 already, and got `late` after the split. */
function withReserve(reserve: number, late: number, gdp: number): { g: GameState; c: CountryState } {
  const g = newGame(1);
  const c = get(g, 'spain');
  const put = (amount: number, reason: string): void => {
    if (amount > 0) calculate(g, { rule: 'test', section: 'test', subject: 'spain', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: 'spain.money', amount, reason }] });
  };
  put(reserve, 'taxes');
  put(late, 'tourist fees');
  calculate(g, { rule: 'test', section: 'test', subject: 'spain', inputs: {}, result: {}, sets: [{ address: 'spain.gdp', value: gdp }] });
  g.turn = 2;
  return { g, c };
}

test('inflation: the reserve loses reserve ÷ last GDP, at most half; late income is safe and does not raise the loss', () => {
  for (const [reserve, late, gdp, left] of [[1000, 0, 10000, 900], [4000, 0, 10000, 2400], [50000, 0, 10000, 25000], [1000, 500, 10000, 1400], [0, 500, 10000, 500], [1000, 0, 0, 500], [1, 0, 10000, 1]]) {
    const { g, c } = withReserve(reserve, late, gdp);
    const before = [snapshot(g), calcSnapshot(g)] as const;
    inflationStage(g);
    assert.equal(c.money, left, `${reserve} + ${late} at GDP ${gdp}`);
    assert.deepEqual(checkLedger(before[0], g), []);
    assert.deepEqual(checkCalcLog(before[1], g), []);
    assert.equal(g.ledger.moves.filter((m) => m.reason === 'inflation on the reserve' && m.department === undefined).length, left < reserve + late ? 1 : 0);
  }
  const first = newGame(1);
  inflationStage(first);
  assert.equal(first.calcLog.entries.length, 0, 'no reserve on turn 1');
});

test('only inflation on the reserve may take money without a department', () => {
  const { g, c } = withReserve(1000, 0, 10000);
  const loss = { from: 'spain.money', to: 'outside.economy.money', amount: 10, reason: 'inflation on the reserve' };
  const calc = { rule: 'reserveInflation', section: '11', subject: 'spain', inputs: {}, result: {} };
  assert.throws(() => calculate(g, { ...calc, rule: 'services', moves: [loss] }), /must name its department/);
  for (const moves of [[{ ...loss, reason: 'gift' }], [loss, loss], [], [{ ...loss, from: 'france.money' }], [{ ...loss, to: 'france.money' }], [{ ...loss, department: 'economy' as const }]]) {
    assert.throws(() => calculate(g, { ...calc, moves }), /must be one move/);
  }
  assert.equal(c.money, 1000);
  calculate(g, { ...calc, moves: [loss] });
  assert.equal(c.money, 990);
});
