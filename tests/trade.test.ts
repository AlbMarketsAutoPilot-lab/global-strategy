import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, move, snapshot } from '../src/game/ledger.ts';
import { demandAndSupply } from '../src/game/prices.ts';
import { distanceKm } from '../src/maps/distance.ts';
import { nextTurn, stages, type StageName, type Stage } from '../src/game/turn.ts';
import { fullMinesStage } from './full-mines.ts';
import { useResources } from '../src/game/use.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { calculate } from '../src/game/calclog.ts';
import { equalShares, tradeResources, tradeStage, transportRate, type TradeOrder } from '../src/game/trade.ts';
import { openEconomy } from './open-budget.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
function give(g: GameState, id: string, r: ResourceKey, amount: number): void {
  if (amount > 0) move(g, { from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'test' });
}
function pay(g: GameState, id: string, amount: number): void {
  if (amount > 0) move(g, { from: 'outside.economy.money', to: `${id}.money`, amount, reason: 'test' });
  openEconomy(g, id);
}
const buy = (countryId: string, resource: ResourceKey, amount: number): TradeOrder => ({ countryId, resource, amount });
/** Trades, then checks the accounts, the log, and that no one sold or spent more than it had at the start. */
function run(g: GameState, orders: TradeOrder[]): ReturnType<typeof tradeResources> {
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const res = tradeResources(g, orders);
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  const sold: Record<string, number> = {};
  const spent: Record<string, number> = {};
  for (const t of res.trades) {
    assert.notEqual(t.buyer, t.seller);
    const a = `${t.seller}.stocks.${t.resource}`;
    sold[a] = (sold[a] ?? 0) + t.amount;
    const m = `${t.buyer}.money`;
    spent[m] = (spent[m] ?? 0) + t.paid + t.transport;
  }
  for (const rec of [sold, spent]) for (const a of Object.keys(rec)) assert.ok(rec[a] <= l.balances[a], `${a}: ${rec[a]} of ${l.balances[a]}`);
  for (const o of res.orders) {
    let n = 0;
    for (const t of res.trades) if (t.buyer === o.order.countryId && t.resource === o.order.resource) n += t.amount;
    if (o.refusal === '') {
      assert.equal(n, o.bought);
      assert.equal(o.bought + o.cutForMoney + o.notAvailable, o.order.amount);
      assert.ok(o.bought >= 0 && o.cutForMoney >= 0 && o.notAvailable >= 0);
    }
  }
  return res;
}

test('transport cost follows section 2: neighbours 2%, distance, landlocked buyer +5%, allies nothing', () => {
  const g = newGame(1);
  const s = settings as Settings;
  assert.equal(transportRate(g, get(g, 'portugal'), get(g, 'spain')), 0.02);
  const far = 0.02 + 0.00001 * distanceKm('spain', 'australia');
  assert.ok(Math.abs(transportRate(g, get(g, 'spain'), get(g, 'australia')) - far) < 1e-12);
  const inland = g.countries.find((c) => !c.data.coastal && !c.landNeighbours.some((n) => n.id === 'australia')) as CountryState;
  const base = 0.02 + 0.00001 * distanceKm(inland.data.id, 'australia');
  assert.ok(Math.abs(transportRate(g, inland, get(g, 'australia')) - base - 0.05) < 1e-12);
  assert.ok(Math.abs(transportRate(g, get(g, 'australia'), inland) - base) < 1e-12);
  const either = { ...settings, landlockedPays: 'either' } as unknown as Settings;
  assert.ok(Math.abs(transportRate({ ...g, settings: either }, get(g, 'australia'), inland) - base - 0.05) < 1e-12);
  get(g, 'spain').allianceId = 'a';
  get(g, 'australia').allianceId = 'a';
  assert.equal(transportRate(g, get(g, 'spain'), get(g, 'australia')), 0);
});

test('Transport and Satellites of the buyer are added and lower only the cost per km', () => {
  const g = newGame(1);
  const s = settings as Settings;
  const inland = g.countries.find((c) => !c.data.coastal && !c.landNeighbours.some((n) => n.id === 'australia')) as CountryState;
  const km = distanceKm(inland.data.id, 'australia');
  const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) < 1e-12, `${a}, expected ${b}`);
  const rate = (transport: number, satellites: number): number => {
    inland.research.level = { transport, satellites };
    return transportRate(g, inland, get(g, 'australia'));
  };
  near(rate(1, 0), 0.07 + (0.00001 * km) / 1.05);
  near(rate(0, 1), 0.07 + (0.00001 * km) / 1.03);
  near(rate(5, 5), 0.07 + (0.00001 * km) / 1.4);
  near(rate(20, 20), 0.07 + (0.00001 * km) / 2.6);
  near(transportRate(g, get(g, 'australia'), inland), 0.02 + 0.00001 * km); // the seller's science does not help
  get(g, 'portugal').research.level = { transport: 20 };
  assert.equal(transportRate(g, get(g, 'portugal'), get(g, 'spain')), 0.02);
  const wrong = { ...settings, transportCost: { ...settings.transportCost, perTransportLevel: -1 } } as unknown as Settings;
  assert.throws(() => transportRate({ ...g, settings: wrong }, inland, get(g, 'australia')), /perTransportLevel/);
});

test('one trade: goods to the buyer, price to the seller, transport to the outside economy, all logged', () => {
  const g = newGame(1);
  give(g, 'spain', 'ironOreKt', 50);
  pay(g, 'portugal', 100_000);
  const outside = g.ledger.outside['outside.economy.money'];
  const res = run(g, [buy('portugal', 'ironOreKt', 30)]);
  const price = g.prices.ironOreKt as number;
  const transport = Math.ceil(30 * price * 0.02 - 1e-6);
  assert.equal(res.trades.length, 1);
  assert.equal(get(g, 'spain').stocks.ironOreKt, 20);
  assert.equal(get(g, 'portugal').stocks.ironOreKt, 30);
  assert.equal(get(g, 'spain').money, 30 * price);
  assert.equal(get(g, 'portugal').money, 100_000 - 30 * price - transport);
  assert.equal(g.ledger.outside['outside.economy.money'] - outside, transport);
  const e = g.calcLog.entries.filter((x) => x.turn === 1);
  assert.deepEqual(e.map((x) => x.rule), ['testBudget', 'tradeOrder', 'trade']);
  assert.equal(e[2].moveIds.length, 3);
  assert.deepEqual(e[2].moveIds.map((id) => g.ledger.moves[id - 1].department), [undefined, 'economy', 'economy']);
});

test('impossible orders are refused with a logged reason and change nothing', () => {
  const g = newGame(1);
  give(g, 'spain', 'copperKt', 50);
  pay(g, 'portugal', 1_000_000);
  const bad: [TradeOrder, RegExp][] = [
    [buy('atlantis', 'copperKt', 1), /unknown country/],
    [buy('portugal', 'gold' as ResourceKey, 1), /unknown resource/],
    [buy('portugal', 'waterKm3', 1), /no world price/],
    [buy('portugal', 'farmlandHa', 1), /no world price/],
    [buy('portugal', 'copperKt', 0), /amount/],
    [buy('portugal', 'copperKt', 1.5), /amount/],
    [buy('portugal', 'copperKt', -3), /amount/],
    [buy('france', 'copperKt', 1), /not enough money/],
  ];
  const res = run(g, bad.map((b) => b[0]));
  assert.equal(res.trades.length, 0);
  for (let i = 0; i < bad.length; i++) {
    assert.match(res.orders[i].refusal, bad[i][1]);
    const e = g.calcLog.entries.find((x) => x.id === res.orders[i].calcId);
    assert.match(e?.note ?? '', /^refused: /);
    assert.equal(e?.moveIds.length, 0);
  }
  const twice = run(g, [buy('portugal', 'copperKt', 2), buy('portugal', 'copperKt', 3)]);
  assert.equal(twice.orders[0].bought, 2);
  assert.match(twice.orders[1].refusal, /already ordered/);
});

test('an order nobody can fill is accepted and logged as not available', () => {
  const g = newGame(1);
  pay(g, 'portugal', 1_000_000);
  const o = run(g, [buy('portugal', 'copperKt', 5)]).orders[0];
  assert.deepEqual([o.refusal, o.bought, o.notAvailable], ['', 0, 5]);
});

test('equal shares: scarcity, whole units, caps', () => {
  assert.deepEqual(equalShares([100, 300], [200, 200], 200, 1), [50, 150]);
  assert.deepEqual(equalShares([10, 20], [99, 99], 99, 1), [10, 20]);
  assert.deepEqual(equalShares([1, 1, 1], [2, 2, 2], 2, 1), [1, 1, 0]);
  assert.deepEqual(equalShares([1000, 100], [100, 100], 100, 1), [91, 9]);
  assert.deepEqual(equalShares([100, 20], [20, 110], 110, 1), [20, 20]);
  assert.deepEqual(equalShares([5, 0], [0, 0], 0, 1), [0, 0]);
});

test('when demand exceeds supply every buyer gets the same share, near or far', () => {
  const g = newGame(1);
  give(g, 'spain', 'copperKt', 100);
  for (const id of ['portugal', 'australia', 'japan']) pay(g, id, 10_000_000);
  const res = run(g, [buy('portugal', 'copperKt', 100), buy('australia', 'copperKt', 200), buy('japan', 'copperKt', 100)]);
  assert.deepEqual(res.orders.map((o) => o.bought), [25, 50, 25]);
  assert.equal(get(g, 'spain').stocks.copperKt, 0);
});

test('goods come from the lowest transport cost first; far sellers keep what is not needed', () => {
  const g = newGame(1);
  give(g, 'australia', 'copperKt', 100);
  give(g, 'spain', 'copperKt', 60);
  pay(g, 'portugal', 10_000_000);
  run(g, [buy('portugal', 'copperKt', 80)]);
  assert.equal(get(g, 'spain').stocks.copperKt, 0);
  assert.equal(get(g, 'australia').stocks.copperKt, 80);
});

test('allies are served first, without transport; the rest goes to the world market', () => {
  const g = newGame(1);
  get(g, 'spain').allianceId = 'a';
  get(g, 'japan').allianceId = 'a';
  give(g, 'spain', 'copperKt', 100);
  for (const id of ['portugal', 'japan']) pay(g, id, 10_000_000);
  const res = run(g, [buy('portugal', 'copperKt', 90), buy('japan', 'copperKt', 70)]);
  assert.deepEqual(res.orders.map((o) => o.bought), [30, 70]);
  assert.equal(res.trades.find((t) => t.buyer === 'japan')?.transport, 0);
  assert.ok((res.trades.find((t) => t.buyer === 'portugal')?.transport ?? 0) > 0);
});

test('a buyer short of money has all its orders cut alike and the goods go to the others', () => {
  const g = newGame(1);
  give(g, 'spain', 'copperKt', 100);
  give(g, 'spain', 'ironOreKt', 100);
  const c = g.prices.copperKt as number;
  const i = g.prices.ironOreKt as number;
  pay(g, 'portugal', Math.ceil((50 * c + 50 * i) * 1.02 / 2) + 2);
  pay(g, 'france', 10_000_000);
  const res = run(g, [buy('portugal', 'copperKt', 100), buy('portugal', 'ironOreKt', 100), buy('france', 'copperKt', 100), buy('france', 'ironOreKt', 100)]);
  assert.deepEqual(res.orders.map((o) => o.bought), [25, 25, 75, 75]);
  assert.deepEqual(res.orders.map((o) => o.cutForMoney), [25, 25, 0, 0]);
});

test('money earned this turn cannot be spent this turn, and goods bought now are not resold now', () => {
  const g = newGame(1);
  give(g, 'spain', 'copperKt', 10);
  give(g, 'france', 'ironOreKt', 10);
  pay(g, 'portugal', 10_000_000);
  const res = run(g, [buy('portugal', 'copperKt', 10), buy('spain', 'ironOreKt', 10)]);
  assert.equal(res.orders[0].bought, 10);
  assert.match(res.orders[1].refusal, /not enough money/);
  assert.equal(get(g, 'portugal').stocks.copperKt, 10);
});

test('a country never buys from itself, also when only its own surplus is left at first', () => {
  const g = newGame(1);
  give(g, 'spain', 'copperKt', 50);
  give(g, 'france', 'copperKt', 50);
  for (const id of ['spain', 'portugal']) pay(g, id, 10_000_000);
  const res = run(g, [buy('spain', 'copperKt', 50), buy('portugal', 'copperKt', 50)]);
  assert.deepEqual(res.orders.map((o) => o.bought), [50, 50]);
  const own = newGame(1);
  give(own, 'spain', 'copperKt', 50);
  pay(own, 'spain', 10_000_000);
  const alone = run(own, [buy('spain', 'copperKt', 20)]).orders[0];
  assert.deepEqual([alone.bought, alone.notAvailable], [0, 20]);
});

test('purchases are neither demand nor supply in the price formula', () => {
  const g = newGame(1);
  give(g, 'spain', 'copperKt', 50);
  pay(g, 'portugal', 10_000_000);
  run(g, [buy('portugal', 'copperKt', 90)]);
  const d = demandAndSupply(g);
  assert.equal(d.demand.copperKt, 0);
  assert.equal(d.supply.copperKt, 0);
});

test('settings that are not built are refused', () => {
  for (const x of [{ tradeMatching: 'x' }, { shortOfMoney: 'x' }, { salesIncomeUsable: 'x' }, { resaleAllowed: false }]) {
    assert.throws(() => tradeResources(newGame(1, { ...settings, ...x } as unknown as Settings), []));
  }
});

test('many made-up markets: accounts balance, nothing oversold or overspent, equal shares for buyers who can pay', () => {
  let seed = 12345;
  const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const priced = resourceKeys.filter((r) => settings.pricedResources[r]);
  for (let k = 0; k < 40; k++) {
    const g = newGame(1);
    const some = g.countries.filter(() => rnd(k < 20 ? 20 : 3) === 0);
    const orders: TradeOrder[] = [];
    for (const c of some) {
      const id = c.data.id;
      if (rnd(3) === 0) c.allianceId = `a${rnd(3)}`;
      pay(g, id, rnd(3) === 0 ? 1_000_000_000 : rnd(400_000));
      for (const r of priced) {
        if (rnd(3) === 0) give(g, id, r, rnd(60));
        if (rnd(3) === 0) orders.push(buy(id, r, 1 + rnd(80)));
      }
    }
    const before = snapshot(g);
    const res = run(g, orders);
    for (const r of priced) {
      // Outside alliances, buyers never cut and with no surplus of their own get the same share, to within the
      // rounding of one unit per round.
      const same = res.orders.filter((o) => o.order.resource === r && o.refusal === '' && get(g, o.order.countryId).allianceId === null
        && before.balances[`${o.order.countryId}.stocks.${r}`] === 0 && !res.orders.some((x) => x.order.countryId === o.order.countryId && x.cutForMoney > 0));
      let lowest = 1;
      let highest = 0;
      for (const o of same) {
        lowest = Math.min(lowest, (o.bought + 2) / o.order.amount);
        highest = Math.max(highest, (o.bought - 2) / o.order.amount);
      }
      assert.ok(highest <= lowest, `${r} in market ${k}: ${highest} against ${lowest}`);
    }
  }
});

/** Nobody pays for capacity, so only trade moves money. */
const freeMines: Settings = { ...settings, capacityPayer: 'nobody' };
/** The normal stages, with money for buyers in stage 2, use in stage 4 and the given orders in stage 8. */
function withOrders(ordersOn: (g: GameState) => TradeOrder[], useOn: (g: GameState) => void = () => {}): Record<StageName, Stage> {
  return {
    ...stages,
    taxesAndBudget: (g) => {
      for (const id of ['portugal', 'japan']) {
        calculate(g, { rule: 'testMoney', section: '7', subject: id, inputs: {}, result: { money: 200_000 },
          moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount: 200_000, reason: 'test' }] });
        openEconomy(g, id);
      }
    },
    nationalDevelopment: (g) => {
      fullMinesStage(g, (id) => (id === 'chile' && g.turn % 5 === 1
        ? [{ resource: 'copperKt', amount: 100 }] : []));
      useOn(g);
    },
    worldSimulation: (g) => { tradeStage(g, ordersOn(g)); },
  };
}

test('a turn without orders trades nothing and logs no trade', () => {
  const g = newGame(1);
  nextTurn(g);
  assert.ok(!g.calcLog.entries.some((e) => e.rule === 'trade' || e.rule === 'tradeOrder'));
});

test('full turns: home use first, the surplus is sold, bought goods are used next turn, the rest is lost', () => {
  const g = newGame(1, freeMines);
  assert.ok(yearlyLimit(get(g, 'chile'), 'copperKt', g.settings) >= 100);
  let stage8 = 0;
  const run2 = withOrders((x) => {
    stage8 = get(x, 'chile').stocks.copperKt;
    return x.turn === 2 ? [buy('portugal', 'copperKt', 50)] : [];
  }, (x) => {
    if (x.turn === 2) assert.equal(useResources(x, 'chile', { copperKt: 30 }, 'home use').share, 1);
    if (x.turn === 3) assert.equal(useResources(x, 'portugal', { copperKt: 20 }, 'use of bought goods').share, 1);
  });
  nextTurn(g, { stages: run2 });
  assert.equal(stage8, 0);
  nextTurn(g, { stages: run2 });
  assert.equal(stage8, 70);
  assert.equal(get(g, 'chile').stocks.copperKt, 0);
  assert.equal(get(g, 'portugal').stocks.copperKt, 50);
  nextTurn(g, { stages: run2 });
  assert.equal(get(g, 'portugal').stocks.copperKt, 0);
});

test('20 turns with trade twice with one seed are identical; trades use the price known at the start of the turn', () => {
  const play = (): GameState => {
    const g = newGame(7, freeMines);
    const st = withOrders((x) => [buy('portugal', 'copperKt', 40 + x.turn), buy('japan', 'copperKt', 90)]);
    for (let t = 1; t <= 20; t++) {
      const price = g.prices.copperKt;
      nextTurn(g, { stages: st });
      for (const e of g.calcLog.entries) if (e.turn === t && e.rule === 'trade') assert.equal(e.inputs.price, price);
    }
    return g;
  };
  const a = play();
  assert.ok(a.calcLog.entries.some((e) => e.rule === 'trade'));
  assert.equal(JSON.stringify(a), JSON.stringify(play()));
});
