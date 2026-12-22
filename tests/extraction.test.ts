import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { capacityInBuild, capacityOrderCost, orderCapacity, type CapacityOrder } from '../src/game/extraction.ts';
import { fullMinesStage } from './full-mines.ts';
import { populationStage } from '../src/game/population.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { openEconomy } from './open-budget.ts';

const get = (g: GameState, id: string): CountryState => {
  const c = g.countries.find((x) => x.data.id === id);
  assert.ok(c, id);
  return c;
};
/** Nobody pays for capacity: these tests are about building, not money (the default until Phase 5 step 7). */
const free = { capacityPayer: 'nobody' };
const withSettings = (o: object): Settings => ({ ...settings, ...o }) as Settings;
/** No cap on stocks, so they add up everything extracted so far (the end-of-turn rule is tested in carryover.test.ts). */
const keepAll = { stockCarryOver: Object.fromEntries(resourceKeys.map((r) => [r, null])) };

test('an order is built, not working yet, and its cost is only logged when nobody pays', () => {
  const g = newGame(1, withSettings(free));
  const c = get(g, 'chile');
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const [r] = orderCapacity(g, 'chile', [{ resource: 'copperKt', amount: 500 }]);
  assert.equal(r.done, true);
  assert.equal(c.extractionCapacity.copperKt, 0);
  assert.deepEqual(c.capacityBuilds.copperKt, { 2: 500 });
  assert.deepEqual(g.calcLog.entries[0].result, { ordered: 500, cost: 156_616, paid: 0, lost: 0, refused: 0 });
  assert.equal(g.ledger.moves.length, 0);
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
});

test('the limit counts capacity and builds together; exactly the limit is allowed, one more is refused', () => {
  const g = newGame(1, withSettings(free));
  const c = get(g, 'chile');
  const limit = yearlyLimit(c, 'copperKt');
  c.extractionCapacity.copperKt = 100;
  const r = orderCapacity(g, 'chile', [
    { resource: 'copperKt', amount: limit - 99 },
    { resource: 'copperKt', amount: limit - 150 },
    { resource: 'copperKt', amount: 51 },
    { resource: 'copperKt', amount: 50 },
    { resource: 'copperKt', amount: 1 },
  ]);
  assert.deepEqual(r.map((x) => x.done), [false, true, false, true, false]);
  assert.match(r[2].reason, /over the yearly limit: 51 asked, at most 50 more/);
  assert.match(r[4].reason, /at most 0 more/);
  assert.equal(capacityInBuild(c, 'copperKt') + 100, limit);
});

test('impossible orders are refused with a logged reason and change nothing', () => {
  const g = newGame(1);
  const before = calcSnapshot(g).values;
  const bad: [string, string, number, RegExp][] = [
    ['chile', 'gold', 1, /unknown resource/],
    ['chile', 'copperKt', 0, /amount must be/],
    ['chile', 'copperKt', -5, /amount must be/],
    ['chile', 'copperKt', 1.5, /amount must be/],
    ['chile', 'copperKt', NaN, /amount must be/],
    ['chile', 'farmlandHa', 1, /needs no extraction capacity/],
    ['chile', 'waterKm3', 1, /needs no extraction capacity/],
    ['switzerland', 'fishT', 1, /has no fishT/],
  ];
  for (const [id, resource, amount, why] of bad) {
    const [r] = orderCapacity(g, id, [{ resource: resource as ResourceKey, amount }]);
    assert.equal(r.done, false);
    assert.match(r.reason, why);
    const e = g.calcLog.entries[g.calcLog.entries.length - 1];
    assert.equal(e.id, r.calcId);
    assert.equal(e.result.refused, 1);
    assert.ok(e.note?.includes(r.reason));
  }
  assert.deepEqual(calcSnapshot(g).values, before);
  assert.throws(() => orderCapacity(g, 'atlantis', []), /Unknown country/);
});

test('payer "country": the budget pays into outside.economy; an order it cannot pay is refused', () => {
  const g = newGame(1, withSettings({ capacityPayer: 'country' }));
  const c = get(g, 'chile');
  c.money = 500;
  openEconomy(g, 'chile');
  const r = orderCapacity(g, 'chile', [{ resource: 'copperKt', amount: 1 }, { resource: 'copperKt', amount: 1 }]);
  assert.deepEqual(r.map((x) => x.done), [true, false]);
  assert.match(r[1].reason, /not enough money: the order costs 313, the economy department has 187/);
  assert.equal(c.money, 187);
  assert.equal(g.ledger.outside['outside.economy.money'], 313);
});

test('capacity costs 3 years of output at base price, whatever the current price', () => {
  const g = newGame(1);
  assert.equal(capacityOrderCost(g, 'bauxiteKt', 10), 3_000);
  assert.equal(capacityOrderCost(g, 'uraniumTu', 1), 9_892);
  g.prices.bauxiteKt = 3000;
  assert.equal(capacityOrderCost(g, 'bauxiteKt', 10), 3_000);
  for (const r of resourceKeys) if (settings.extractionNeedsCapacity[r]) assert.ok(capacityOrderCost(g, r, 1) > 0, r);
  const bad = newGame(1, withSettings({ capacityCostYears: -1 }));
  assert.throws(() => capacityOrderCost(bad, 'bauxiteKt', 1), /capacityCostYears/);
  const noPrice = newGame(1, withSettings({ pricedResources: { ...settings.pricedResources, oilKbd: false } }));
  assert.throws(() => capacityOrderCost(noPrice, 'oilKbd', 1), /needs a price/);
});

test('every resource says whether it needs capacity; bad settings stop with an error', () => {
  assert.deepEqual(Object.keys(settings.extractionNeedsCapacity).sort(), [...resourceKeys].sort());
  for (const t of [0, 1.5]) {
    assert.throws(() => orderCapacity(newGame(1, withSettings({ capacityBuildTurns: t })), 'chile', []), /capacityBuildTurns/);
  }
  assert.throws(() => orderCapacity(newGame(1, withSettings({ capacityPayer: 'x' })), 'chile', []), /capacityPayer/);
});

/** The real stages, with every mine running in full and test orders on given turns. */
const play = (g: GameState, turns: number, ordersOf: (turn: number, id: string) => CapacityOrder[]): void => {
  const run = { ...stages, nationalDevelopment: (s: GameState) => {
    fullMinesStage(s, (id) => ordersOf(s.turn, id));
    populationStage(s);
  } };
  for (let i = 0; i < turns; i++) nextTurn(g, { stages: run });
};

test('without orders only farmland and water are extracted, up to the limit', () => {
  const g = newGame(1, withSettings(keepAll));
  nextTurn(g);
  const usedBy = new Map<string, number[]>();
  for (const m of g.ledger.moves) if (m.to.startsWith('outside.use.')) usedBy.set(m.from, [...(usedBy.get(m.from) ?? []), m.amount]);
  for (const c of g.countries) for (const r of resourceKeys) {
    const free = r === 'farmlandHa' || r === 'waterKm3';
    let used = 0; // farming uses part of both (Phase 5 step 4)
    for (const m of usedBy.get(`${c.data.id}.stocks.${r}`) ?? []) used += m;
    assert.equal(used > 0, free, `${c.data.id} ${r}`);
    assert.equal(c.stocks[r] + used, free ? yearlyLimit(c, r) : 0, `${c.data.id} ${r}`);
    assert.equal(c.extractionCapacity[r], 0);
  }
});

test('ordered on turn 1: works on turn 2, then wears 5% a turn', () => {
  const g = newGame(1, withSettings(keepAll));
  const c = get(g, 'chile');
  const order = (t: number, id: string): CapacityOrder[] => (t === 1 && id === 'chile' ? [{ resource: 'copperKt', amount: 1000 }] : []);
  play(g, 1, order);
  assert.equal(c.stocks.copperKt, 0);
  play(g, 1, order);
  assert.equal(c.stocks.copperKt, 1000);
  assert.equal(c.extractionCapacity.copperKt, 950);
  assert.deepEqual(c.capacityBuilds.copperKt, {});
  play(g, 1, order);
  assert.equal(c.stocks.copperKt, 1950);
  assert.equal(c.extractionCapacity.copperKt, 902); // 950 − 48 (47.5 to the nearest whole unit)
});

test('capacityBuildTurns 3: ordered on turn 1, first extracted on turn 4', () => {
  const g = newGame(1, withSettings({ capacityBuildTurns: 3, ...keepAll }));
  const c = get(g, 'chile');
  const order = (t: number, id: string): CapacityOrder[] => (t === 1 && id === 'chile' ? [{ resource: 'copperKt', amount: 10 }] : []);
  play(g, 3, order);
  assert.equal(c.stocks.copperKt, 0);
  play(g, 1, order);
  assert.equal(c.stocks.copperKt, 10);
});

test('all 140 countries at full capacity: renewing the worn part keeps extraction at the limit for 10 turns', () => {
  const g = newGame(1, withSettings({ ...keepAll, ...free }));
  play(g, 10, (_t, id) => {
    const c = get(g, id);
    const out: CapacityOrder[] = [];
    for (const r of resourceKeys) {
      const amount = yearlyLimit(c, r) - c.extractionCapacity[r] - capacityInBuild(c, r);
      if (settings.extractionNeedsCapacity[r] && amount > 0) out.push({ resource: r, amount });
    }
    return out;
  });
  for (const c of g.countries) for (const r of resourceKeys) {
    const turns = settings.extractionNeedsCapacity[r] ? 9 : 10;
    assert.equal(c.stocks[r], yearlyLimit(c, r) * turns, `${c.data.id} ${r}`);
    assert.equal(g.ledger.outside[`outside.nature.${r}`] <= 0, true);
  }
});

test('extraction is the smaller of capacity and limit, and finished builds stop at a limit that has fallen', () => {
  const g = newGame(1, withSettings(free));
  const c = get(g, 'chile');
  const limit = yearlyLimit(c, 'forestKm2');
  orderCapacity(g, 'chile', [{ resource: 'forestKm2', amount: limit }]);
  c.timberM3 = 1000; // limit now 100 units
  g.turn = 2;
  fullMinesStage(g);
  assert.equal(c.stocks.forestKm2, 100);
  c.timberM3 = 500; // limit now 50, capacity 95
  fullMinesStage(g);
  assert.equal(c.stocks.forestKm2, 150);
});
