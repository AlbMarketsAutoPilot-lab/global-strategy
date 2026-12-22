// Sharing out goods behind sanctions (Phase 8 step 5): shares against a separate calculation, swaps, and whole markets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openShares } from '../src/game/matching.ts';
import { equalShares, tradeResources, type TradeOrder } from '../src/game/trade.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { sanctionStage, blocked, type SanctionTarget } from '../src/game/sanctions.ts';
import { newGame, noParts, type GameState } from '../src/game/state.ts';
import { goodKeys, resourceKeys, type CountryState } from '../src/game/world-turn1.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';

/** Fixed random whole numbers below n. */
function random(seed: number): (n: number) => number {
  let x = seed;
  return (n) => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return Math.floor((x / 2 ** 32) * n);
  };
}
const sum = (a: readonly number[]): number => a.reduce((n, x) => n + x, 0);
const subsets = (of: readonly number[]): number[][] => Array.from({ length: 2 ** of.length - 1 }, (_, k) => of.filter((_x, i) => ((k + 1) >> i) & 1));
const goodsOf = (group: readonly number[], supply: readonly number[], open: readonly number[][]): number => sum([...new Set(group.flatMap((b) => open[b]))].map((s) => supply[s]));

/** The exact shares by trying every group of buyers: the group with the least goods for what it asks is served first. */
function byGroups(asked: readonly number[], supply: readonly number[], open: readonly number[][]): number[] {
  const out = asked.map(() => 0);
  const have = [...supply];
  let left = asked.map((_, b) => b).filter((b) => asked[b] > 0);
  while (left.length > 0) {
    let least = Infinity;
    let group: number[] = [];
    for (const g of subsets(left)) {
      const share = goodsOf(g, have, open) / sum(g.map((b) => asked[b]));
      if (share < least - 1e-12 || (Math.abs(share - least) <= 1e-12 && g.length > group.length)) { least = share; group = g; }
    }
    if (least >= 1) { for (const b of left) out[b] = asked[b]; return out; }
    for (const b of group) out[b] = asked[b] * least;
    for (const s of new Set(group.flatMap((b) => open[b]))) have[s] = 0;
    left = left.filter((b) => !group.includes(b));
  }
  return out;
}

test('examples: a buyer keeps its share while its open sellers can give it, and gets all they have when they cannot', () => {
  // Buyer 0 may buy only from seller 1, buyer 1 from both.
  const open = [[1], [0, 1]];
  assert.deepEqual(openShares([100, 100], [80, 60], open, 1), [60, 80]); // 70 each is too much for buyer 0
  assert.deepEqual(openShares([100, 100], [60, 80], open, 1), [70, 70]); // buyer 1 gives way and takes 60 from seller 0
  assert.deepEqual(openShares([100, 100], [500, 5], open, 1), [5, 100]);
  assert.deepEqual(openShares([100, 100], [500, 0], open, 1), [0, 100]);
  assert.deepEqual(openShares([100, 100], [500, 50], [[], [0, 1]], 1), [0, 100]);
  assert.deepEqual(openShares([100, 100], [500, 500], open, 1), [100, 100]);
  assert.deepEqual(openShares([100, 100], [60, 90], open, 10), [80, 70]); // whole units of 10
  assert.deepEqual(openShares([2, 3, 2], [3, 1], [[0, 1], [0, 1], [0, 1]], 1), [1, 2, 1]); // 1.14, 1.71, 1.14: the unit left goes to the largest remainder
});

test('3,000 small markets: the shares are those of a separate calculation, to the nearest unit, and can be delivered', () => {
  const rnd = random(8);
  for (let k = 0; k < 3000; k++) {
    const buyers = 1 + rnd(6);
    const sellers = 1 + rnd(6);
    const size = [3, 40, 1_000_000_000][rnd(3)];
    const asked = Array.from({ length: buyers }, () => rnd(size));
    const supply = Array.from({ length: sellers }, () => (rnd(4) === 0 ? 0 : rnd(size)));
    const open = asked.map(() => supply.map((_, s) => s).filter(() => rnd(3) !== 0));
    const got = openShares(asked, supply, open, 1);
    const exact = byGroups(asked, supply, open);
    const what = JSON.stringify({ asked, supply, open, got, exact });
    for (let b = 0; b < buyers; b++) assert.ok(Number.isSafeInteger(got[b]) && Math.abs(got[b] - exact[b]) < 1 + 1e-3, what);
    assert.ok(Math.abs(sum(got) - sum(exact)) < 1e-3, what); // nothing is left that an open buyer still wants
    for (const g of subsets(asked.map((_, b) => b))) assert.ok(sum(g.map((b) => got[b])) <= goodsOf(g, supply, open), what);
  }
});

test('when a country is only closed to itself, the shares are those of the market without sanctions', () => {
  const rnd = random(5);
  for (let k = 0; k < 500; k++) {
    const n = 3 + rnd(20);
    const supply = Array.from({ length: n }, () => (rnd(2) === 0 ? 0 : 1 + rnd(5000)));
    const asked = Array.from({ length: n }, () => (rnd(3) === 0 ? 0 : 1 + rnd(3000)));
    const open = asked.map((_, b) => supply.map((_s, s) => s).filter((s) => s !== b && supply[s] > 0));
    const total = sum(supply);
    const normal = equalShares(asked, supply.map((h) => total - h), total, 1);
    const here = openShares(asked, supply, open, 1);
    for (let b = 0; b < n; b++) assert.ok(Math.abs(normal[b] - here[b]) <= 1, JSON.stringify({ asked, supply, normal, here }));
    assert.equal(sum(normal), sum(here));
  }
});

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const move = (g: GameState, from: string, to: string, amount: number): void => {
  calculate(g, { rule: 'test', section: 'test', subject: 'world', inputs: {}, result: {}, moves: [{ from, to, amount, reason: 'test' }] });
};
function checked<T>(g: GameState, run: () => T): T {
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const res = run();
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return res;
}
function sanctions(g: GameState, by: string, ...targets: SanctionTarget[]): void {
  for (const r of sanctionStage(g, (id) => (id === by ? { impose: targets } : null))) assert.equal(r.refusal, '');
}
function ally(g: GameState, id: string, members: readonly string[]): void {
  g.alliances.push({ id, name: id, leaderId: members[0], budget: 0, shares: noParts(), split: noParts(), diplomacyShares: {}, scienceShares: {}, topUp: {}, independence: {}, growth: {}, members: members.map((countryId) => ({ countryId, type: 'voluntary' as const })) });
  for (const m of members) get(g, m).allianceId = id;
}
function rich(g: GameState, id: string): void {
  move(g, 'outside.economy.money', `${id}.money`, 1e9);
  get(g, id).budget.economy = 1e9;
}

test('a small market: other buyers give way, and a chain of swaps delivers what one swap cannot', () => {
  // Chile may not buy from Spain (x sanctions Chile). Peru, its neighbour, takes Spain's copper so that Chile gets Argentina's.
  const g = newGame(1);
  ally(g, 'x', ['spain', 'italy']);
  sanctions(g, 'spain', { against: 'country', id: 'chile' });
  move(g, 'outside.nature.copperKt', 'spain.stocks.copperKt', 60);
  move(g, 'outside.nature.copperKt', 'argentina.stocks.copperKt', 40);
  for (const id of ['chile', 'peru']) rich(g, id);
  const orders = ['peru', 'chile'].map((countryId): TradeOrder => ({ countryId, resource: 'copperKt', amount: 50 }));
  const res = checked(g, () => tradeResources(g, orders));
  assert.deepEqual(res.trades.map((t) => [t.buyer, t.seller, t.amount]).sort(), [['chile', 'argentina', 40], ['peru', 'spain', 50]]);
  assert.deepEqual(res.orders.map((o) => o.notAvailable), [0, 10]);
  assert.equal(g.calcLog.entries[res.orders[1].calcId - 1].note, 'not enough for sale in countries open to it under sanctions');
});

test('60 made-up markets with sanctions: no sanctioned pair trades, and nobody misses goods that an open seller still has', () => {
  const rnd = random(77);
  let trades = 0;
  let foodTrades = 0;
  let pairsHit = 0;
  const priced = resourceKeys.filter((r) => r !== 'farmlandHa' && (r as string) !== 'waterM3').filter((r) => newGame(1).prices[r] !== undefined).slice(0, 5);
  for (let k = 0; k < 60; k++) {
    const g = newGame(1);
    const ids = g.countries.map((c) => c.data.id).sort(() => rnd(3) - 1);
    const size = 1 + rnd(k % 3 === 0 ? 40 : 8);
    ally(g, 'x', ids.slice(0, size));
    ally(g, 'y', ids.slice(size, 2 * size));
    sanctions(g, ids[0], { against: 'alliance', id: 'y' }, ...ids.slice(2 * size, 2 * size + rnd(6)).map((id) => ({ against: 'country' as const, id })));
    if (k % 2 === 0) sanctions(g, ids[size], { against: 'country', id: ids[2 * size + 7] });
    const orders: TradeOrder[] = [];
    const science: TradeOrder[] = [];
    for (const c of g.countries) {
      const id = c.data.id;
      if (rnd(2) === 0) continue;
      const money = rnd(3) === 0 ? 1 + rnd(400_000) : 1_000_000_000;
      move(g, 'outside.economy.money', `${id}.money`, money);
      c.budget.science = Math.floor(money / 10);
      c.budget.economy = money - c.budget.science;
      for (const r of priced) {
        if (rnd(4) === 0) move(g, `outside.nature.${r}`, `${id}.stocks.${r}`, 1 + rnd(60));
        if (rnd(3) === 0) orders.push({ countryId: id, resource: r, amount: 1 + rnd(80) });
      }
      if (rnd(3) === 0) science.push({ countryId: id, resource: 'copperKt', amount: 1 + rnd(9) });
    }
    const res = checked(g, () => tradeResources(g, orders, science));
    trades += res.trades.length;
    for (const t of res.trades) assert.equal(blocked(g, get(g, t.buyer), get(g, t.seller)), false);
    for (const o of res.orders) {
      if (o.refusal !== '' || o.notAvailable === 0 || o.cutForMoney > 0) continue; // a buyer short of money leaves the market
      const buyer = get(g, o.order.countryId);
      const r = o.order.resource;
      for (const c of g.countries) {
        if (c === buyer || blocked(g, buyer, c)) continue;
        const ownLeft = c.stocks[r] - sum(res.trades.filter((t) => t.buyer === c.data.id && t.resource === r).map((t) => t.amount));
        assert.equal(ownLeft, 0, `${buyer.data.id} misses ${r} that ${c.data.id} still has`);
      }
    }
    for (const c of g.countries) {
      if (rnd(2) === 0) { c.food.needed = 1000 + rnd(9000); c.peopleMoney = rnd(3) === 0 ? 100_000 : 1e9; } else move(g, 'outside.nature.food', `${c.data.id}.stocks.food`, 1 + rnd(9000));
    }
    const from = g.calcLog.nextId;
    checked(g, () => tradeFood(g));
    for (const e of g.calcLog.entries) {
      if (e.id < from || e.rule !== 'foodTrade') continue;
      foodTrades++;
      assert.equal(blocked(g, get(g, e.subject), get(g, g.ledger.moves[e.moveIds[0] - 1].from.split('.')[0])), false);
    }
    for (const a of g.countries) for (const b of g.countries) if (a !== b && blocked(g, a, b)) pairsHit++;
    for (const c of g.countries) for (const r of goodKeys) assert.ok(c.stocks[r] >= 0);
  }
  assert.ok(trades > 3000 && foodTrades > 1000 && pairsHit > 1000, JSON.stringify({ trades, foodTrades, pairsHit }));
});
