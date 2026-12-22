import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, move, snapshot } from '../src/game/ledger.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { orderCapacity } from '../src/game/extraction.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { newRandomState, nextInt } from '../src/game/random.ts';
import { useResources, type FuelKey, type Needs, type UseOptions, type UseResult } from '../src/game/use.ts';
import { fullMinesStage } from './full-mines.ts';
import { populationStage } from '../src/game/population.ts';

const id = 'chile';
const get = (g: GameState): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
function game(stocks: Partial<Record<ResourceKey, number>>, s: Settings = settings): GameState {
  const g = newGame(1, s);
  for (const [r, amount] of Object.entries(stocks)) move(g, { from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'test' });
  return g;
}
/** Uses, then checks that the accounts and the log agree. */
function use(g: GameState, needs: Needs, o?: UseOptions): UseResult {
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const r = useResources(g, id, needs, 'test use', o);
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return r;
}

test('enough of everything: full needs used, rounded up once, stocks go to outside.use', () => {
  const g = game({ ironOreKt: 100, copperKt: 100 });
  const r = use(g, { ironOreKt: 10, copperKt: 3.2 });
  assert.equal(r.share, 1);
  assert.deepEqual(r.used, { ironOreKt: 10, copperKt: 4 });
  assert.equal(get(g).stocks.copperKt, 96);
  assert.equal(g.ledger.outside['outside.use.copperKt'], 4);
});

test('floating-point error does not cost an extra unit', () => {
  const g = game({ copperKt: 100 });
  assert.deepEqual(use(g, { copperKt: 0.1 * 30 }).used, { copperKt: 3 }); // 3.0000000000000004 or 3
  assert.deepEqual(use(g, { copperKt: 0.1 + 0.2 + 2.7 }).used, { copperKt: 3 });
});

test('one short: the lowest share counts and the others are scaled to it', () => {
  const g = game({ ironOreKt: 50, copperKt: 100, bauxiteKt: 24 });
  const r = use(g, { ironOreKt: 100, copperKt: 30, bauxiteKt: 30 });
  assert.equal(r.share, 0.5);
  assert.deepEqual(r.used, { ironOreKt: 50, copperKt: 15, bauxiteKt: 15 });
  const e = g.calcLog.entries[g.calcLog.entries.length - 1];
  assert.equal(e.result.ironOreKtShortfall, 50);
  assert.equal(e.result.bauxiteKtShortfall, 6);
  assert.equal(e.note, 'test use: short of ironOreKt, bauxiteKt');
});

test('nothing in stock: share 0, nothing used, shortfall logged; no needs: share 1', () => {
  const g = game({ copperKt: 5 });
  assert.deepEqual(use(g, { ironOreKt: 1, copperKt: 1 }), { done: true, refusal: '', share: 0, used: {}, calcId: 1 });
  assert.equal(use(g, {}).share, 1);
  assert.equal(get(g).stocks.copperKt, 5);
});

test('fuel follows the order: coal, gas, uranium (10 fuel each), oil', () => {
  const g = game({ coalKt: 10, gasBcm: 10, uraniumTu: 2, oilKbd: 10 });
  assert.deepEqual(use(g, { fuel: 45 }).used, { coalKt: 10, gasBcm: 10, uraniumTu: 2, oilKbd: 5 });
});

test('the last fraction takes one unit of the fuel that wastes least', () => {
  const g = game({ uraniumTu: 5, oilKbd: 10 });
  assert.deepEqual(use(g, { fuel: 13.5 }).used, { uraniumTu: 1, oilKbd: 4 });
  const h = game({ uraniumTu: 5 });
  assert.deepEqual(use(h, { fuel: 13.5 }).used, { uraniumTu: 2 });
});

test('a level of Renewable energy opens lithium by itself and gives 10% more energy per unit; what is kept is not burned', () => {
  const at = (level: number, stocks: Parameters<typeof game>[0], needs: Parameters<typeof use>[1], options = {}) => {
    const g = game(stocks);
    get(g).research.level = { renewableEnergy: level };
    return use(g, needs, options);
  };
  assert.equal(at(0, { lithiumT: 100 }, { fuel: 10 }).share, 0);
  assert.deepEqual(at(1, { lithiumT: 100 }, { fuel: 110 }).used, { lithiumT: 20 });
  assert.deepEqual(at(10, { lithiumT: 100 }, { fuel: 110 }).used, { lithiumT: 11 });
  assert.deepEqual(at(1, { coalKt: 50, oilKbd: 5, lithiumT: 100 }, { fuel: 110 }).used, { coalKt: 50, oilKbd: 5, lithiumT: 10 }); // last in the order
  const short = at(1, { lithiumT: 100 }, { fuel: 110 }, { keepLithium: 90 });
  assert.deepEqual(short.used, { lithiumT: 10 });
  assert.ok(Math.abs(short.share - 0.5) < 1e-12);
  assert.equal(at(1, { lithiumT: 100 }, { fuel: 110 }, { keepLithium: 200 }).share, 0);
  assert.match(at(1, { lithiumT: 1 }, { fuel: 1 }, { keepLithium: -1 }).refusal, /keepLithium/);
});

test('lithium counts only with Renewable energy, 0.2 per fuel; an order can put it first', () => {
  const g = game({ coalKt: 10, lithiumT: 10 });
  assert.equal(use(g, { fuel: 20 }).share, 0.5);
  const h = game({ coalKt: 10, lithiumT: 10 });
  assert.deepEqual(use(h, { fuel: 20 }, { renewableEnergy: true }).used, { coalKt: 10, lithiumT: 2 });
  const k = game({ coalKt: 10, lithiumT: 10 });
  const fuelOrder: FuelKey[] = ['lithiumT', 'coalKt', 'gasBcm', 'uraniumTu', 'oilKbd'];
  assert.deepEqual(use(k, { fuel: 20 }, { renewableEnergy: true, fuelOrder }).used, { lithiumT: 4 });
  assert.deepEqual(use(k, { fuel: 5 }, { fuelOrder }).used, { coalKt: 5 });
});

test('direct needs come before fuel from the same stock', () => {
  const g = game({ oilKbd: 10 });
  const r = use(g, { oilKbd: 6, fuel: 4 });
  assert.equal(r.share, 1);
  assert.deepEqual(r.used, { oilKbd: 10 });
  assert.equal(g.calcLog.entries[0].result.oilKbdAsFuel, 4);
});

test('impossible orders are refused with a logged reason and change nothing', () => {
  const g = game({ coalKt: 10 });
  const cases: [object, string, object, RegExp][] = [
    [{ gold: 1 }, 'x', {}, /unknown resource: gold/],
    [{ coalKt: -1 }, 'x', {}, /0 or more/],
    [{ coalKt: NaN }, 'x', {}, /0 or more/],
    [{ fuel: Infinity }, 'x', {}, /0 or more/],
    [{ coalKt: 1 }, ' ', {}, /needs a reason/],
    [{ fuel: 1 }, 'x', { fuelOrder: ['coalKt'] }, /each of the 5 fuels/],
    [{ fuel: 1 }, 'x', { fuelOrder: ['coalKt', 'coalKt', 'gasBcm', 'uraniumTu', 'oilKbd'] }, /missing: lithiumT/],
  ];
  const moves = g.ledger.moves.length;
  for (const [needs, reason, o, why] of cases) {
    const r = useResources(g, id, needs as Needs, reason, o as UseOptions);
    assert.equal(r.done, false);
    assert.equal(r.share, 0);
    assert.match(r.refusal, why);
    assert.match(g.calcLog.entries[g.calcLog.entries.length - 1].note ?? '', why);
  }
  assert.equal(g.ledger.moves.length, moves);
  assert.throws(() => useResources(g, 'atlantis', {}, 'x'), /Unknown country/);
});

test('bad settings stop with an error', () => {
  const bad = (o: object) => game({}, { ...settings, ...o } as Settings);
  assert.throws(() => useResources(bad({ fuelChoiceOrder: ['coalKt'] }), id, {}, 'x'), /fuelChoiceOrder/);
  assert.throws(() => useResources(bad({ fuelAmounts: { ...settings.fuelAmounts, oilKbd: 0 } }), id, {}, 'x'), /fuelAmounts/);
});

test('2,000 random orders: never above the stock, and fuel burned covers its share with under 1 unit of waste', () => {
  const g = game({});
  const random = newRandomState(5);
  const n = (max: number) => nextInt(random, 'aiStart', 0, max);
  for (let i = 0; i < 2000; i++) {
    const c = get(g);
    for (const r of resourceKeys) c.stocks[r] = n(3) === 0 ? 0 : n(200);
    const before = { ...c.stocks };
    const needs: Needs = { fuel: n(3000) / 7, oilKbd: n(300) / 7, ironOreKt: n(300) / 7 };
    const r = useResources(g, id, needs, 'random', { renewableEnergy: n(1) === 1 });
    assert.ok(r.done && r.share >= 0 && r.share <= 1);
    const res = g.calcLog.entries[g.calcLog.entries.length - 1].result;
    let burned = 0;
    let largest = 0;
    for (const f of Object.keys(settings.fuelAmounts) as FuelKey[]) {
      const a = res[`${f}AsFuel`] ?? 0;
      burned += a / settings.fuelAmounts[f];
      if (a > 0) largest = Math.max(largest, 1 / settings.fuelAmounts[f]);
    }
    const asked = (needs.fuel as number) * r.share;
    assert.ok(burned >= asked - 1e-6 && burned < asked + largest + 1e-6, `${burned} for ${asked}`);
    for (const k of resourceKeys) assert.ok(c.stocks[k] >= 0 && c.stocks[k] === before[k] - (r.used[k] ?? 0));
  }
});

test('20 turns with test orders for all 140 countries: identical twice, checks pass, no stock below 0', () => {
  const run = (): GameState => {
    const g = newGame(7);
    const withUse = { ...stages, nationalDevelopment: (s: GameState) => {
      fullMinesStage(s);
      populationStage(s);
      for (const c of s.countries) {
        const need = c.workforce / 1000;
        useResources(s, c.data.id, { waterKm3: need }, 'test agriculture');
        useResources(s, c.data.id, { fuel: need * 0.5 }, 'test energy');
        useResources(s, c.data.id, { ironOreKt: need, copperKt: need * 0.3, bauxiteKt: need * 0.3, forestKm2: need * 0.3 }, 'test industry');
        if (s.turn === 1) for (const r of resourceKeys) {
          const amount = yearlyLimit(c, r);
          if (settings.extractionNeedsCapacity[r] && amount > 0) orderCapacity(s, c.data.id, [{ resource: r, amount }]);
        }
      }
    } };
    for (let t = 0; t < 20; t++) {
      nextTurn(g, { stages: withUse });
      for (const c of g.countries) for (const r of resourceKeys) assert.ok(c.stocks[r] >= 0);
    }
    return g;
  };
  const a = run();
  assert.ok(a.ledger.outside['outside.use.coalKt'] > 0);
  assert.deepEqual(a, run());
});
