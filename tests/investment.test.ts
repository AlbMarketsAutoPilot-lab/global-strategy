// Phase 5 step 7: public and private investment, capital wear, and the rounding fix of large amounts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { capitalKeys, resourceKeys, type CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { roundDown } from '../src/game/ledger.ts';
import { calculate, type CalcEntry } from '../src/game/calclog.ts';
import { capitalNeeded, formulaOutput } from '../src/game/formula.ts';
import { capacityInBuild, orderCapacity } from '../src/game/extraction.ts';
import { farmOutputLimits } from '../src/game/farming.ts';
import { investPublic, privateInvestmentStage, publicInvestmentStage, splitWithRoom, type InvestmentOrder } from '../src/game/investment.ts';
import { basePrices } from '../src/game/prices.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { economyStage } from '../src/game/production.ts';
import { nextTurn, stages, type Stage, type StageName } from '../src/game/turn.ts';
import { openEconomy } from './open-budget.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
/** Writes the log entries private investment reads, as this turn's production, GDP and food imports. */
function year(g: GameState, id: string, production: Record<string, number>, gdp: { inputs?: Record<string, number>; result: Record<string, number> }, food = 0): void {
  calculate(g, { rule: 'production', section: 'test', subject: id, inputs: production, result: {} });
  if (food > 0) calculate(g, { rule: 'foodTrade', section: 'test', subject: id, inputs: {}, result: { paid: food - 1, transport: 1 } });
  calculate(g, { rule: 'gdp', section: 'test', subject: id, inputs: gdp.inputs ?? {}, result: gdp.result });
}
const last = (g: GameState): CalcEntry => g.calcLog.entries[g.calcLog.entries.length - 1];

test('rounding down stays down for large amounts; a hair below a whole unit still counts as that unit', () => {
  for (const n of [1, 999, 5e8, 7e11, 4e13]) for (const part of [0.25, 0.5, 0.75]) assert.equal(roundDown(n + part, 1), n);
  assert.equal(roundDown(100 * 0.29, 1), 29);
  assert.equal(roundDown(1e12 * 0.29 * 100, 100), 29e12);
  assert.equal(roundDown(700000000000.6, 1), 700000000000);
});

test('capital needed is the formula solved for capital', () => {
  for (const boost of [1.1, 2, 2.9]) {
    const k = capitalNeeded(boost * 5e6, 5000, { scienceLevel: 0, productivity: 1 }, settings);
    assert.ok(Math.abs(formulaOutput({ effective: 5000, capital: k, scienceLevel: 0, productivity: 1, supply: 1 }, settings) - boost * 5e6) < 1);
  }
  assert.equal(capitalNeeded(5e6, 5000, { scienceLevel: 0, productivity: 1 }, settings), 0);
  assert.equal(capitalNeeded(15e6, 5000, { scienceLevel: 0, productivity: 1 }, settings), Infinity);
  assert.equal(capitalNeeded(1, 0, { scienceLevel: 0, productivity: 1 }, settings), Infinity);
});

test('public orders: paid from the budget in order, refused with a logged reason, never for mines', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  c.money = 1000;
  openEconomy(g, 'spain');
  const o = (sector: string, amount: number): InvestmentOrder => ({ sector, amount }) as InvestmentOrder;
  const r = investPublic(g, c, [o('trade', 600), o('energy', 500), o('energy', 400), o('mining', 1), o('x', 1), o('trade', 0), o('trade', 1.5)]);
  assert.deepEqual(r.map((x) => x.done), [true, false, true, false, false, false, false]);
  assert.deepEqual([c.money, c.capital.trade, c.capital.energy], [0, 600, 400]);
  assert.equal(g.ledger.outside['outside.economy.money'], 1000);
  for (const [i, why] of [[1, /not enough money/], [3, /capacity orders/], [4, /unknown sector/], [5, /amount must/], [6, /amount must/]] as const) {
    assert.match(r[i].reason, why);
    assert.ok(g.calcLog.entries.find((e) => e.id === r[i].calcId)?.note?.endsWith(r[i].reason));
  }
});

test('capital wears 5% before new orders, so what is ordered now works in full next turn', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  c.money = 100;
  openEconomy(g, 'spain');
  c.capital.trade = 1000;
  publicInvestmentStage(g, (id) => (id === 'spain' ? [{ sector: 'trade', amount: 100 }] : []));
  assert.equal(c.capital.trade, 1050);
  assert.throws(() => publicInvestmentStage(newGame(1, { ...settings, capitalWear: 2 } as unknown as Settings)), /capitalWear/);
});

test('mines: the budget pays the capacity once, and capital wear leaves it alone', () => {
  const g = newGame(1);
  const c = get(g, 'chile');
  c.money = 156_616;
  openEconomy(g, 'chile');
  const r = orderCapacity(g, 'chile', [{ resource: 'copperKt', amount: 500 }, { resource: 'copperKt', amount: 1 }]);
  assert.deepEqual(r.map((x) => x.done), [true, false]);
  assert.equal(c.money, 0);
  c.extractionCapacity.copperKt = 1000;
  publicInvestmentStage(g);
  assert.equal(c.extractionCapacity.copperKt, 1000);
  assert.ok(capitalKeys.every((k) => c.capital[k] === 0));
});

test('split with room: by weight, the overflow to the others, never more than the room or the money', () => {
  assert.deepEqual(splitWithRoom(100, [{ weight: 3, room: Infinity }, { weight: 1, room: Infinity }], 1), [75, 25]);
  assert.deepEqual(splitWithRoom(100, [{ weight: 3, room: 10 }, { weight: 1, room: Infinity }], 1), [10, 90]);
  assert.deepEqual(splitWithRoom(100, [{ weight: 3, room: 10 }, { weight: 1, room: 5 }, { weight: 9, room: 0 }], 1), [10, 5, 0]);
  assert.deepEqual(splitWithRoom(100, [], 1), []);
});

test('private money: 15% of what the people have, by value added; food is paid first', () => {
  for (const [food, invested] of [[0, 1500], [8500, 1500], [9000, 1000], [10000, 0]]) {
    const g = newGame(1);
    const c = get(g, 'spain');
    c.peopleMoney = 10000;
    year(g, 'spain', {}, { result: { industry: 300, manufacturing: 100 } }, food);
    privateInvestmentStage(g);
    assert.deepEqual([c.capital.industry, c.capital.manufacturing], [invested * 0.75, invested * 0.25], `food ${food}`);
    assert.deepEqual([last(g).result.planned, last(g).result.invested, last(g).result.unused], [1500, invested, 1500 - invested]);
  }
});

test('private money goes only where it can be used', () => {
  const got = (production: Record<string, number>, result: Record<string, number>, inputs: Record<string, number> = {}, energyOutput = 0): CalcEntry => {
    const g = newGame(1);
    const c = get(g, 'spain');
    c.peopleMoney = 1e6;
    c.output.energy = energyOutput;
    year(g, 'spain', production, { inputs, result });
    privateInvestmentStage(g);
    return last(g);
  };
  assert.equal(got({ industrySupply: 0.9 }, { industry: 1, manufacturing: 1 }).result.industry, undefined, 'materials short');
  assert.equal(got({ energyShare: 0.9 }, { industry: 1, tourism: 1, trade: 1, finance: 1 }).result.unused, 150000, 'energy short');
  assert.equal(got({ agricultureEffectiveWorkers: 10 }, { agriculture: 1 }, { foodMade: 100, foodReturned: 2 }).result.invested, 0, 'food unsold');
  assert.equal(got({ agricultureEffectiveWorkers: 10 }, { agriculture: 1 }, { foodMade: 100, foodReturned: 1 }).result.invested, 150000);
  // Energy: 10% above the need is enough; short of fuel gets nothing; otherwise up to the need.
  assert.equal(got({ energyNeeded: 100, energyPossible: 110000, energyEffectiveWorkers: 1000 }, { energy: 1 }, {}, 100000).result.invested, 0);
  assert.equal(got({ energyNeeded: 100, energyPossible: 100000, energyEffectiveWorkers: 1000 }, { energy: 1 }, {}, 50000).result.invested, 0);
  const e = got({ energyNeeded: 100, energyPossible: 50000, energyEffectiveWorkers: 50, energyShare: 0.5 }, { energy: 1 }, {}, 50000);
  assert.ok(Math.abs(e.result.energy - 75000) <= 1, '50,000 of labour needs 75,000 of capital to make 110,000');
});

test('private money for mines: only resources mined and sold, up to the yearly limit', () => {
  const g = newGame(1);
  const c = get(g, 'chile');
  const limit = yearlyLimit(c, 'copperKt');
  c.peopleMoney = 1e12;
  c.extractionCapacity.copperKt = limit - 10;
  c.extractionCapacity.ironOreKt = 100;
  year(g, 'chile', { miningStaffShare: 1, energyShare: 1 }, { inputs: { copperKtMade: 100, ironOreKtMade: 100, ironOreKtReturned: 50 }, result: { mining: 1 } });
  privateInvestmentStage(g);
  assert.deepEqual(c.capacityBuilds.copperKt, { 2: 10 });
  for (const r of resourceKeys) if (r !== 'copperKt') assert.equal(capacityInBuild(c, r), 0, r);
  assert.equal(last(g).result.copperKt, Math.floor(10 * 3 * (basePrices(g).copperKt as number)));
});

test('20 turns, all sectors ordered: what arrives of the money is capital, private money never above what food leaves, farms never above land and water', () => {
  const orders = (g: GameState) => (id: string): InvestmentOrder[] => capitalKeys.map((sector) => ({ sector, amount: Math.floor(get(g, id).budget.economy / 8) }));
  const run: Record<StageName, Stage> = { ...stages, nationalDevelopment: (g) => { economyStage(g); publicInvestmentStage(g, orders(g)); } };
  const g = newGame(5);
  for (let t = 1; t <= 20; t++) {
    const before = new Map(g.countries.map((c) => [c.data.id, { ...c.capital }]));
    const from = g.calcLog.entries.length;
    nextTurn(g, { stages: run });
    const mine = new Map<string, CalcEntry[]>();
    for (const e of g.calcLog.entries.slice(from)) {
      const l = mine.get(e.subject);
      if (l === undefined) mine.set(e.subject, [e]); else l.push(e);
    }
    for (const c of g.countries) {
      const list = mine.get(c.data.id) as CalcEntry[];
      const p = list.find((e) => e.rule === 'privateInvestment') as CalcEntry;
      assert.ok(p.result.invested + p.inputs.importedFood <= c.peopleMoney || p.result.invested === 0);
      assert.ok(p.result.invested <= p.result.planned);
      const l = farmOutputLimits(c, settings);
      assert.ok(c.output.agriculture <= Math.min(l.land, l.water) * 1.001);
      const old = before.get(c.data.id) as Record<string, number>;
      for (const k of capitalKeys) {
        let paid = p.result[k] ?? 0;
        for (const e of list) if (e.rule === 'publicInvestment' && e.changes[0]?.address.endsWith(`.${k}`)) paid += e.result.invested;
        assert.equal(c.capital[k], old[k] - Math.round(old[k] * 0.05) + paid, `${c.data.id} ${k}`);
      }
    }
  }
});
