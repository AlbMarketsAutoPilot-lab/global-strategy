// Departments (Phase 6 step 3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { departmentKeys, type CountryState } from '../src/game/world-turn1.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, move, snapshot } from '../src/game/ledger.ts';
import { closedDepartments, departmentStage, setShares, type ShareOrder } from '../src/game/departments.ts';
import { investPublic } from '../src/game/investment.ts';
import { capacityOrderCost, orderCapacity } from '../src/game/extraction.ts';
import { tradeResources } from '../src/game/trade.ts';
import { tourismStage } from '../src/game/tourism.ts';
import { servicesStage } from '../src/game/services.ts';
import { nextTurn, stages } from '../src/game/turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
/** A game in which one country has this much money, split between its departments. */
function withMoney(money: number, efficiency = 1, id = 'spain'): { g: GameState; c: CountryState } {
  const g = newGame(1);
  const c = get(g, id);
  move(g, { from: 'outside.economy.money', to: `${id}.money`, amount: money, reason: 'test' });
  c.budgetEfficiency = efficiency;
  departmentStage(g);
  return { g, c };
}

test('the available money is split 40/16/20/15/5/3/1, rounded down, and stays in the national account', () => {
  const { g, c } = withMoney(1003);
  assert.deepEqual(c.budget, { economy: 401, health: 160, infrastructure: 200, education: 150, science: 50, diplomacy: 30, spying: 10, defence: 0 });
  assert.equal(c.money, 1003);
  const e = g.calcLog.entries[0];
  assert.deepEqual([e.rule, e.inputs.available, e.result.reserve], ['departmentBudget', 1003, 2]);
  assert.equal(g.calcLog.entries.length, 1, 'countries without money are not logged');
});

test('what is not spent is reserve and is split again next turn', () => {
  const { g, c } = withMoney(1000);
  investPublic(g, c, [{ sector: 'trade', amount: 300 }]);
  assert.deepEqual([c.money, c.budget.economy, c.budget.health], [700, 100, 160]);
  departmentStage(g);
  assert.deepEqual(c.budget, { economy: 280, health: 112, infrastructure: 140, education: 105, science: 35, diplomacy: 21, spying: 7, defence: 0 });
});

test('no department spends more than its share, even with money left in the account', () => {
  const { g, c } = withMoney(1000);
  const r = investPublic(g, c, [{ sector: 'trade', amount: 401 }, { sector: 'trade', amount: 400 }, { sector: 'trade', amount: 2 }]);
  assert.deepEqual(r.map((x) => x.done), [false, true, false]);
  assert.match(r[0].reason, /^not enough money: the order costs 401, the economy department has 400$/);
  assert.equal(c.money, 600);
});

test('a payment without a department, or above what it may spend, is refused and changes nothing', () => {
  const { g } = withMoney(1000);
  const pay = (amount: number, department?: string) => ({ from: 'spain.money', to: 'outside.economy.money', amount, department });
  const bad: [unknown[], RegExp][] = [
    [[pay(1)], /must name its department/],
    [[pay(1, 'culture')], /must name its department/],
    [[pay(1, 'defence')], /defence would go below 0/],
    [[pay(401, 'economy')], /economy would go below 0/],
    [[pay(300, 'economy'), pay(101, 'economy')], /economy would go below 0/],
    [[{ from: 'outside.economy.money', to: 'spain.money', amount: 1, department: 'economy' }], /Only a payment from a country's money/],
  ];
  const before = structuredClone(g);
  for (const [moves, why] of bad) assert.throws(() => calculate(g, { rule: 'r', section: '11', subject: 'spain', inputs: {}, result: {}, moves } as never), why);
  assert.deepEqual(g, before);
  const e = calculate(g, { rule: 'r', section: '11', subject: 'spain', inputs: {}, result: {}, moves: [pay(300, 'economy'), pay(50, 'health')] } as never);
  assert.deepEqual([get(g, 'spain').budget.economy, get(g, 'spain').budget.health], [100, 110]);
  assert.deepEqual(e.moveIds.map((id) => g.ledger.moves[id - 1].department), ['economy', 'health']);
});

test('a share order stands until changed; impossible and closed ones are refused with a logged reason and change nothing', () => {
  const { g, c } = withMoney(1000);
  assert.equal(setShares(g, c, { economy: 0.5, health: 0.06 }).done, true);
  departmentStage(g);
  departmentStage(g);
  assert.deepEqual(c.budget, { economy: 500, health: 60, infrastructure: 200, education: 150, science: 50, diplomacy: 30, spying: 10, defence: 0 });
  assert.equal(g.calcLog.entries.filter((e) => e.rule === 'departmentBudget').at(-1)?.result.reserve, 0);
  const bad: [Record<string, number>, RegExp][] = [
    [{ economy: 0.51 }, /more than 100%: 101%$/], [{ economy: -0.1 }, /must be from 0 to 1/], [{ health: NaN }, /must be from 0 to 1/],
    [{ economy: 1.5 }, /must be from 0 to 1/], [{ circus: 0.1 }, /^unknown department: circus/], [{}, /names no department/]];
  for (const k of ['culture']) bad.push([{ economy: 0.1, [k]: 0.01 }, new RegExp(`^${k} is not open until the .* phase$`)]);
  assert.equal(Object.keys(closedDepartments).length, 1);
  const shares = { ...c.departmentShares };
  for (const [order, why] of bad) {
    const r = setShares(g, c, order as ShareOrder);
    assert.match(r.reason, why);
    const e = g.calcLog.entries.find((x) => x.id === r.calcId);
    assert.ok(!r.done && e?.result.refused === 1 && e.changes.length === 0 && e.note?.endsWith(r.reason));
    assert.deepEqual(c.departmentShares, shares);
  }
  assert.throws(() => departmentStage((() => { const h = newGame(1, { ...settings, departmentShares: { ...settings.departmentShares, economy: 0.5 } } as unknown as Settings); get(h, 'spain').money = 10; return h; })()), /more than 100%/);
});

test('budget efficiency: investment arrives × efficiency, mines cost ÷ efficiency, the loss is logged; purchases lose nothing', () => {
  const { g, c } = withMoney(10_000, 0.9, 'chile');
  const before = [snapshot(g), calcSnapshot(g)] as const;
  const [r, small] = investPublic(g, c, [{ sector: 'trade', amount: 1005 }, { sector: 'trade', amount: 1 }]);
  assert.equal(c.capital.trade, 904);
  const e = g.calcLog.entries.find((x) => x.id === r.calcId);
  assert.deepEqual(e?.result, { invested: 904, lost: 101, refused: 0 });
  assert.deepEqual(e?.moveIds.map((id) => [g.ledger.moves[id - 1].reason, g.ledger.moves[id - 1].amount]), [['public investment', 904], ['lost to budget efficiency', 101]]);
  assert.match(small.reason, /^too small/);

  const cost = capacityOrderCost(g, 'copperKt', 5);
  const price = Math.ceil(cost / 0.9);
  const [m] = orderCapacity(g, 'chile', [{ resource: 'copperKt', amount: 5 }]);
  assert.deepEqual(g.calcLog.entries.find((x) => x.id === m.calcId)?.result, { ordered: 5, cost, paid: price, lost: price - cost, refused: 0 });
  assert.equal(c.money, 10_000 - 1005 - price);
  assert.equal(c.budget.economy, 4000 - 1005 - price);

  const left = c.budget.economy;
  move(g, { from: 'outside.nature.coalKt', to: 'peru.stocks.coalKt', amount: 100, reason: 'test' });
  g.ledger.moves[g.ledger.moves.length - 1].calcId = r.calcId; // not made by a calculation, but this test checks payments
  const { trades } = tradeResources(g, [{ countryId: 'chile', resource: 'coalKt', amount: 2 }]);
  assert.equal(trades.length, 1);
  assert.equal(left - c.budget.economy, trades[0].paid + trades[0].transport);
  assert.equal(trades[0].paid, 2 * (g.prices.coalKt as number));
  assert.equal(get(g, 'peru').budget.economy, 0, 'income can be spent after the next split');
  assert.deepEqual(checkLedger(before[0], g), []);
  assert.deepEqual(checkCalcLog(before[1], g).filter((x) => !x.includes('Calculation')), []);
});

test('tourist money: the fee can be spent after the next split, and the infrastructure part needs no department and loses nothing', () => {
  const { g, c } = withMoney(1000, 0.8);
  c.output.tourism = 1000;
  c.budget.infrastructure = 0;
  tourismStage(g);
  servicesStage(g);
  // Health spent 160 and education 150.
  assert.deepEqual([c.money, c.infrastructure, c.budget.economy], [740, 50, 400]);
  departmentStage(g);
  assert.deepEqual([c.budget.economy, c.budget.infrastructure], [296, 148]);
});

test('20 turns without orders: every split adds up and every department except economy, science (no metals yet) and diplomacy (only what it needs) spends all it has', () => {
  const g = newGame(3);
  const run = { ...stages, taxesAndBudget: (s: GameState): void => {
    stages.taxesAndBudget(s);
    for (const x of s.countries) for (const k of departmentKeys) assert.ok(Math.abs(x.budget[k] - x.money * settings.departmentShares[k]) <= 1, `${x.data.id} ${k}`);
  } };
  for (let t = 1; t <= 20; t++) nextTurn(g, { stages: run });
  assert.ok(g.ledger.moves.every((m) => m.kind !== 'money' || m.from.startsWith('outside.') || m.department !== undefined || m.reason === 'inflation on the reserve'));
  for (const c of g.countries) assert.deepEqual([c.budget.health, c.budget.infrastructure, c.budget.education], [0, 0, 0]);
  assert.ok(g.ledger.moves.every((m) => m.department !== 'economy' && m.department !== 'science'));
});
