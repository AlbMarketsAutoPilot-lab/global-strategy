import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { capacityInBuild, orderCapacity } from '../src/game/extraction.ts';

const get = (g: GameState, id: string): CountryState => {
  const c = g.countries.find((x) => x.data.id === id);
  assert.ok(c, id);
  return c;
};
const withSettings = (o: object): Settings => ({ ...settings, ...o }) as Settings;

test('an order is built, not working yet, and its cost is only logged', () => {
  const g = newGame(1);
  const c = get(g, 'chile');
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const [r] = orderCapacity(g, 'chile', [{ resource: 'copperKt', amount: 500 }]);
  assert.equal(r.done, true);
  assert.equal(c.extractionCapacity.copperKt, 0);
  assert.deepEqual(c.capacityBuilds.copperKt, { 2: 500 });
  assert.deepEqual(g.calcLog.entries[0].result, { ordered: 500, cost: 500_000, paid: 0, refused: 0 });
  assert.equal(g.ledger.moves.length, 0);
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
});

test('the limit counts capacity and builds together; exactly the limit is allowed, one more is refused', () => {
  const g = newGame(1);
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
  c.money = 1500;
  const r = orderCapacity(g, 'chile', [{ resource: 'copperKt', amount: 1 }, { resource: 'copperKt', amount: 1 }]);
  assert.deepEqual(r.map((x) => x.done), [true, false]);
  assert.match(r[1].reason, /not enough money: the order costs 1000, the country has 500/);
  assert.equal(c.money, 500);
  assert.equal(g.ledger.outside['outside.economy.money'], 1000);
});

test('every resource says whether it needs capacity; bad settings stop with an error', () => {
  assert.deepEqual(Object.keys(settings.extractionNeedsCapacity).sort(), [...resourceKeys].sort());
  for (const t of [0, 1.5]) {
    assert.throws(() => orderCapacity(newGame(1, withSettings({ capacityBuildTurns: t })), 'chile', []), /capacityBuildTurns/);
  }
  assert.throws(() => orderCapacity(newGame(1, withSettings({ capacityPayer: 'x' })), 'chile', []), /capacityPayer/);
});
