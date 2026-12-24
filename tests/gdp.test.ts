import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from '../src/game/world-turn1.ts';
import { calculate, type CalcEntry } from '../src/game/calclog.ts';
import { allUnassigned, economicSectorKeys, skillKeys } from '../src/game/ledger.ts';
import { basePrices } from '../src/game/prices.ts';
import { carryOverStage } from '../src/game/carryover.ts';
import { countShortage, eatAtHome } from '../src/game/food.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { gdpStage } from '../src/game/gdp.ts';
import { economyStage, produce } from '../src/game/production.ts';
import { tradeResources, tradeStage, type TradeOrder } from '../src/game/trade.ts';
import { nextTurn, stages, type Stage, type StageName } from '../src/game/turn.ts';
import { useResources } from '../src/game/use.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { openEconomy } from './open-budget.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const mine = (g: GameState, id: string, r: ResourceKey, amount: number): void => {
  calculate(g, { rule: 'testMine', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'test' }] });
};
const pay = (g: GameState, id: string, amount: number): void => {
  calculate(g, { rule: 'testMoney', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount, reason: 'test' }] });
  openEconomy(g, id);
};
const buy = (countryId: string, resource: ResourceKey, amount: number): TradeOrder => ({ countryId, resource, amount });
const entry = (g: GameState, id: string): CalcEntry | undefined => g.calcLog.entries.find((e) => e.turn === g.turn && e.rule === 'gdp' && e.subject === id);
const endOfTurn = (g: GameState): void => { carryOverStage(g); gdpStage(g); };

test('the turn-1 example of section 6: GDP 5.11 billion from labour alone', () => {
  const g = newGame(1);
  const c = g.countries[0];
  c.qualityOfLife = 1; // quality of life: tests/balance.test.ts
  c.people = { children: 2500000, workingAge: 6500000, elderly: 1000000 }; // 10 million eat what 2.5 million farmers grow
  c.jobs = {
    unskilled: { ...allUnassigned(0), agriculture: 2500000, services: 1563656 },
    skilled: { ...allUnassigned(0), services: 456591 },
    expert: { ...allUnassigned(0), services: 45659 },
  };
  economyStage(g);
  assert.equal(c.gdp, 0, 'nothing before stage 9');
  endOfTurn(g);
  assert.equal(c.gdp, 5113815000);
  assert.deepEqual(entry(g, c.data.id)?.result, { agriculture: 2500000000, services: 2613815000, gdp: 5113815000, resourceSales: 0 });
});

test('home use counts at base price, sales at the price paid without transport, unsold goods not at all', () => {
  const g = newGame(1);
  const base = basePrices(g).coalKt as number;
  g.prices.coalKt = 90;
  mine(g, 'spain', 'coalKt', 100);
  useResources(g, 'spain', { coalKt: 30 }, 'test');
  pay(g, 'portugal', 100000);
  const [t] = tradeResources(g, [buy('portugal', 'coalKt', 20)]).trades;
  assert.ok(t.transport > 0);
  endOfTurn(g);
  assert.equal(get(g, 'spain').gdp, Math.floor(30 * base + 20 * 90));
  assert.equal(get(g, 'spain').resourceSales, 1800);
  assert.equal(get(g, 'spain').money, 1800);
  assert.deepEqual([get(g, 'portugal').gdp, get(g, 'portugal').resourceSales, entry(g, 'portugal')], [0, 0, undefined], 'a buyer adds nothing');
  assert.deepEqual(entry(g, 'spain')?.inputs, { coalKtMade: 100, coalKtReturned: 50, coalKtSold: 20, coalKtBase: base });
});

test('bought goods are used and sold first and count nothing; only the country’s own goods count', () => {
  // Portugal starts turn 2 with 60 bought units and mines 100 of its own.
  for (const [use, sell, ownUsed, ownSold] of [[0, 40, 0, 0], [50, 30, 0, 20], [80, 0, 20, 0], [80, 30, 20, 30], [0, 0, 0, 0], [100, 60, 40, 60]]) {
    const g = newGame(1);
    mine(g, 'spain', 'coalKt', 60);
    pay(g, 'portugal', 100000);
    pay(g, 'france', 100000);
    tradeResources(g, [buy('portugal', 'coalKt', 60)]);
    endOfTurn(g);
    assert.equal(get(g, 'spain').resourceSales, 60 * (g.prices.coalKt as number));
    g.turn += 1;
    mine(g, 'portugal', 'coalKt', 100);
    if (use > 0) useResources(g, 'portugal', { coalKt: use }, 'test');
    if (sell > 0) tradeResources(g, [buy('france', 'coalKt', sell)]);
    endOfTurn(g);
    const price = g.prices.coalKt as number;
    const p = get(g, 'portugal');
    assert.equal(p.gdp, Math.floor(ownUsed * (basePrices(g).coalKt as number) + ownSold * price), `use ${use} sell ${sell}`);
    assert.equal(p.resourceSales, ownSold * price);
    assert.deepEqual([get(g, 'spain').gdp, get(g, 'spain').resourceSales], [0, 0], 'last turn’s sales do not count again');
  }
});

test('fish counts in mining only, farm food in agriculture only; imported food adds nothing to the buyer', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  c.people = { children: 1000, workingAge: 0, elderly: 0 };
  mine(g, 'spain', 'fishT', 300);
  calculate(g, { rule: 'foodGrown', section: '6', subject: 'spain', inputs: {}, result: { food: 900 }, moves: [{ from: 'outside.nature.food', to: 'spain.stocks.food', amount: 900, reason: 'food grown' }] });
  eatAtHome(g, c); // 300 fish and 700 farm food; 200 are left
  calculate(g, { rule: 'foodTrade', section: '53', subject: 'portugal', inputs: {}, result: { food: 150, paid: 150 * 260, transport: 999 },
    moves: [{ from: 'spain.stocks.food', to: 'portugal.stocks.food', amount: 150, reason: 'food sold' }] });
  calculate(g, { rule: 'foodSupply', section: '6', subject: 'portugal', inputs: {}, result: {}, moves: [{ from: 'portugal.stocks.food', to: 'outside.use.food', amount: 150, reason: 'imported food eaten' }] });
  endOfTurn(g);
  const r = entry(g, 'spain')?.result as Record<string, number>;
  assert.equal(r.agriculture, 700 * 250 + 150 * 260);
  assert.equal(r.mining, Math.floor(300 * (basePrices(g).fishT as number)));
  assert.equal(c.gdp, r.agriculture + r.mining);
  assert.equal(c.resourceSales, 0, 'food money goes to the farmers, not to the budget');
  assert.equal(get(g, 'portugal').gdp, 0);
});

test('a coal mine that sells nothing counts only the coal it burns itself', () => {
  const g = newGame(1);
  const c = get(g, 'australia');
  c.extractionCapacity.coalKt = 100000;
  c.jobs = { unskilled: { ...allUnassigned(0), mining: 1e6 }, skilled: allUnassigned(0), expert: allUnassigned(0) };
  produce(g, c, basePrices(g));
  const base = basePrices(g).coalKt as number;
  assert.equal(c.output.mining, Math.floor(100000 * base));
  endOfTurn(g);
  assert.equal(c.gdp, Math.floor(Math.ceil((100000 * base * 0.5) / 1000) * base));
});

test('running economies that trade and resell: every turn GDP equals a count made unit by unit, the other sectors count in full', () => {
  const g = newGame(1);
  const ids = ['australia', 'usa', 'china', 'japan', 'germany'];
  for (const id of ids) {
    const c = get(g, id);
    const all = { ...c.workers };
    for (const r of ['coalKt', 'ironOreKt', 'copperKt', 'bauxiteKt', 'forestKm2', 'rareEarthsT', 'lithiumT', 'fishT'] as const) c.extractionCapacity[r] = Math.min(yearlyLimit(c, r), 1000000);
    c.jobs = { unskilled: allUnassigned(0), skilled: allUnassigned(0), expert: allUnassigned(0) };
    Object.assign(c.jobs.unskilled, { mining: 1000000, energy: 300000, industry: 100000, tourism: 10000 });
    c.jobs.skilled.manufacturing = 50000;
    for (const k of skillKeys) c.jobs[k].services = all[k] - economicSectorKeys.reduce((n, p) => n + c.jobs[k][p], 0);
    Object.assign(c.capital, { energy: 3e8, industry: 1e8, manufacturing: 5e7, tourism: 1e7 });
  }
  /** What each country holds that was bought before, and mined this turn: taken in that order. */
  let old = new Map<string, number>();
  let resold = 0, sales = 0;
  const run: Record<StageName, Stage> = {
    ...stages,
    aiDecisions: (s) => { if (s.turn === 1) for (const id of ids) pay(s, id, 1e12); },
    worldSimulation: (s) => {
      const orders: TradeOrder[] = [];
      ids.forEach((id, i) => { for (const r of ['coalKt', 'ironOreKt', 'copperKt'] as const) orders.push(buy(id, r, 20000 * ((s.turn + i) % 4) + 1000)); });
      tradeStage(s, orders); // with the metals of the science departments
      countShortage(s, tradeFood(s));
    },
  };
  for (let t = 1; t <= 6; t++) {
    const from = g.ledger.moves.length;
    const price = { ...g.prices };
    const base = basePrices(g);
    nextTurn(g, { stages: run });
    const own = new Map<string, number>();
    const bought = new Map<string, number>();
    const value = new Map<string, number>();
    const income = new Map<string, number>();
    const add = (m: Map<string, number>, k: string, n: number): void => { m.set(k, (m.get(k) ?? 0) + n); };
    for (const m of g.ledger.moves.slice(from)) {
      if (!(resourceKeys as readonly string[]).includes(m.kind)) continue;
      if (price[m.kind as ResourceKey] === undefined) continue;
      if (m.from.startsWith('outside.nature.')) { add(own, m.to, m.amount); continue; }
      if (m.to.startsWith('outside.nature.')) continue;
      const first = Math.min(m.amount, old.get(m.from) ?? 0);
      add(old, m.from, -first);
      const mineToo = m.amount - first;
      add(own, m.from, -mineToo);
      const id = m.from.split('.')[0];
      if (m.to.startsWith('outside.use.')) { add(value, id, mineToo * (base[m.kind as ResourceKey] as number)); continue; }
      add(bought, m.to, m.amount);
      add(value, id, mineToo * (price[m.kind as ResourceKey] as number));
      add(income, id, mineToo * (price[m.kind as ResourceKey] as number));
      resold += first;
      sales += mineToo;
    }
    old = bought; // what was carried before and not used is lost
    for (const c of g.countries) {
      const id = c.data.id;
      const r = g.calcLog.entries.find((e) => e.turn === t && e.rule === 'gdp' && e.subject === id)?.result as Record<string, number>;
      assert.ok(Math.abs((r.mining ?? 0) - (value.get(id) ?? 0)) <= 1, `turn ${t} ${id}: ${r.mining} ${value.get(id)}`);
      assert.equal(c.resourceSales, income.get(id) ?? 0);
      let sum = 0;
      for (const k of economicSectorKeys) {
        sum += r[k] ?? 0;
        if (k !== 'mining' && k !== 'agriculture') assert.equal(r[k] ?? 0, c.output[k], k);
      }
      assert.equal(c.gdp, sum);
    }
  }
  assert.ok(resold > 0 && sales > 0, `resold ${resold}, sold ${sales}`);
});

test('GDP never counts more than what was made, and a country that makes nothing any more goes back to 0', () => {
  const g = newGame(1);
  nextTurn(g);
  for (const c of g.countries) {
    assert.ok(c.gdp > 0 && c.gdp <= c.output.agriculture + c.output.services, c.data.id); // food price = base on turn 1
    assert.equal(c.resourceSales, 0);
  }
  const c = g.countries[0];
  const nothing = { ...stages, workforce: () => {}, nationalDevelopment: (s: GameState) => {
    calculate(s, { rule: 'stop', section: 'test', subject: c.data.id, inputs: {}, result: {}, sets: economicSectorKeys.map((k) => ({ address: `${c.data.id}.output.${k}`, value: 0 })) });
  } };
  nextTurn(g, { stages: nothing });
  assert.equal(c.gdp, 0);
});
