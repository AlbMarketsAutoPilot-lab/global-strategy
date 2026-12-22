// Phase 5 step 4: food. Farm limits, farmers without work, fish, the meal at home, imports, shortage, births and deaths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calculate } from '../src/game/calclog.ts';
import { farmersWanted, farmLabourLimit, farmOutputLimits, newFarmers } from '../src/game/farming.ts';
import { countShortage } from '../src/game/food.ts';
import { taxStage } from '../src/game/budget.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { lastTurnInputs, populationChange } from '../src/game/population.ts';
import { demandAndSupply, priceStage } from '../src/game/prices.ts';
import { economyStage } from '../src/game/production.ts';
import { tradeResources, type TradeOrder } from '../src/game/trade.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { workforceStage } from '../src/game/workforce.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const homeOnly = { ...settings, food: { ...settings.food, farmForExport: false } } as unknown as Settings;
const close = (a: number, b: number, off: number, what = ''): void => assert.ok(Math.abs(a - b) <= off, `${what} ${a} is not ${b}`);

/** Moves workers of the services sector to farming, outside the rules, for a test. */
function sendToFarms(c: CountryState, n: number): void {
  c.jobs.unskilled.services -= n;
  c.jobs.unskilled.agriculture += n;
  assert.ok(c.jobs.unskilled.services >= 0);
}

test('one farmer feeds 4 people and uses 0.4 ha and 1 unit of water', () => {
  const g = newGame(1, homeOnly);
  const c = get(g, 'france');
  const farmers = c.jobs.unskilled.agriculture;
  economyStage(g);
  assert.equal(c.output.agriculture, farmers * 1000);
  const grown = g.calcLog.entries.find((e) => e.subject === 'france' && e.rule === 'foodGrown');
  assert.equal(grown?.result.food, farmers * 4);
  const use = g.calcLog.entries.find((e) => e.subject === 'france' && e.rule === 'resourceUse');
  assert.equal(use?.result.waterKm3, farmers);
  close(use?.result.farmlandHa as number, farmers * 0.4, 1);
  assert.deepEqual([c.food.needed, c.food.farmed, c.food.fish], [people(c), people(c), 0]);
});

test('farmland (Jordan) and water (Egypt) limit farming together; farmers beyond the limit are unemployed', () => {
  for (const [id, key] of [['jordan', 'land'], ['egypt', 'water']] as const) {
    const g = newGame(1);
    const c = get(g, id);
    const l = farmOutputLimits(c, settings);
    assert.equal(Math.min(l.land, l.water), l[key]);
    const before = c.jobs.unskilled.agriculture;
    sendToFarms(c, 100000);
    economyStage(g);
    close(c.output.agriculture, l[key], 1, id);
    close(c.unemployed, 100000, 1, id);
    close(before, farmLabourLimit(c, settings), 1, id);
    assert.ok(c.unemploymentRate > 0);
  }
});

test('capital: fewer farmers are needed, and land still limits the output', () => {
  const g = newGame(1, homeOnly);
  const c = get(g, 'france');
  const without = farmersWanted(c, settings);
  c.capital.agriculture = without.toFeed * 1000;
  const w = farmersWanted(c, settings);
  assert.ok(w.toFeed < without.toFeed * 0.6 && w.landLimit < without.landLimit);
  c.jobs.unskilled.services += c.jobs.unskilled.agriculture - w.toFeed;
  c.jobs.unskilled.agriculture = w.toFeed;
  economyStage(g);
  assert.equal(c.food.farmed, people(c), 'fewer farmers feed everyone');
  assert.ok(c.stocks.food <= 20, 'and grow hardly more');
});

/** Gives a country a full fishing fleet, its miners and the energy they need. */
function fishing(g: GameState, id: string): CountryState {
  const c = get(g, id);
  c.extractionCapacity.fishT = Math.floor(c.data.fishT);
  c.extractionCapacity.gasBcm = 2000000;
  c.capital.energy = 3e9;
  for (const k of ['mining', 'energy'] as const) {
    c.jobs.unskilled.services -= 3000000;
    c.jobs.unskilled[k] += 3000000;
  }
  return c;
}

test('fish is eaten first, counted once (as mining output), and never becomes agriculture output', () => {
  const g = newGame(1, homeOnly);
  const c = fishing(g, 'indonesia');
  const farmers = c.jobs.unskilled.agriculture;
  economyStage(g);
  const caught = g.ledger.moves.filter((m) => m.to === 'indonesia.stocks.fishT').reduce((a, m) => a + m.amount, 0);
  assert.equal(caught, Math.floor(c.data.fishT));
  assert.equal(c.food.fish, caught); // 1 tonne = 1 food
  assert.equal(c.output.agriculture, farmers * 1000, 'the same as without fish');
  assert.ok(c.output.mining >= caught * 230);
  assert.equal(c.food.farmed, farmers * 4);
  const { demand, supply } = demandAndSupply(g);
  assert.equal(demand.fishT, caught);
  assert.equal(supply.fishT, caught);
  let grown = 0;
  for (const e of g.calcLog.entries) if (e.rule === 'foodGrown') grown += e.result.food;
  assert.equal(supply.food, grown + caught);
  assert.equal(demand.food, g.countries.reduce((a, x) => a + people(x), 0));
});

test('farmers wanted: last turn’s eaten fish counts, never more than the fleet can catch; imports do not count', () => {
  const g = newGame(1);
  const c = get(g, 'france');
  const before = farmersWanted(c, settings).toFeed;
  c.food.fish = 400000;
  assert.equal(farmersWanted(c, settings).toFeed, before, 'no fleet, no fish');
  c.extractionCapacity.fishT = 200000;
  close(farmersWanted(c, settings).toFeed, before - 50000, 1);
  c.food.fish = 0;
  c.food.imported = 1e6;
  assert.equal(farmersWanted(c, settings).toFeed, before);
});

test('surplus fish and food can be sold; what nobody buys is not stored', () => {
  const g = newGame(1);
  const c = fishing(g, 'indonesia');
  c.people = { children: 1000, workingAge: 2000, elderly: 1000 };
  economyStage(g);
  assert.deepEqual([c.food.fish, c.food.farmed], [4000, 0]);
  assert.ok(c.stocks.fishT > 0 && c.stocks.food > 0);
  stages.annualResults(g);
  for (const x of g.countries) assert.deepEqual([x.stocks.food, x.stocks.fishT], [0, 0]);
});

test('without export farming 48 countries are short on turn 1, Egypt most; with it everyone is fed', () => {
  const a = newGame(1, homeOnly);
  nextTurn(a);
  const short = a.countries.filter((c) => c.food.shortage > 0.001);
  assert.equal(short.length, 48);
  close(get(a, 'egypt').food.shortage, 0.966, 0.001);
  close(a.prices.food as number, 293, 1); // need ÷ grown = 1.17
  const b = newGame(1);
  nextTurn(b);
  for (const c of b.countries) assert.ok(c.food.shortage < 1e-6, c.data.id);
  assert.equal(b.prices.food, 250);
  assert.ok(get(b, 'egypt').food.imported > 1e8);
  // The same workers farm instead of serving, so turn-1 output is the same.
  const total = (g: GameState) => g.countries.reduce((n, c) => n + c.output.agriculture + c.output.services, 0);
  assert.equal(total(a), total(b));
});

test('export farmers: only what the world misses, only where land, water and workers are to spare', () => {
  const g = newGame(1, { ...settings, startAllocation: 'allUnassigned' } as Settings);
  const plan = newFarmers(g.countries, settings);
  let missing = 0, extra = 0;
  for (const c of g.countries) {
    const f = plan.get(c.data.id);
    const w = farmersWanted(c, settings);
    assert.ok(f !== undefined && f.own + f.forExport <= Math.min(c.workers.unskilled, w.landLimit, w.waterLimit) + 1);
    missing += people(c) - f.own * 4;
    extra += f.forExport * 4;
    if (w.wanted < w.toFeed) assert.equal(f.forExport, 0, c.data.id);
  }
  assert.ok(extra >= missing && extra < missing + 140 * 8);
});

test('export farming never takes a worker from a free job', () => {
  const g = newGame(1, { ...settings, startAllocation: 'allUnassigned' } as Settings);
  const c = get(g, 'australia');
  const own = newFarmers(g.countries, settings).get('australia')?.own as number;
  c.capital.industry = 1e13; // jobs for everybody
  workforceStage(g);
  assert.equal(c.jobs.unskilled.agriculture, own);
  assert.equal(c.jobs.unskilled.services, 0);
});

test('people pay for imported food, no budget changes, and allies pay no transport', () => {
  const g = newGame(1);
  for (const id of ['egypt', 'usa']) get(g, id).allianceId = 'x';
  taxStage(g);
  const budgets = g.countries.map((c) => c.money);
  const moneyMoves = g.ledger.moves.filter((m) => m.kind === 'money').length;
  economyStage(g);
  const bought = tradeFood(g);
  assert.ok((bought.get('egypt') as number) > 0);
  let fromAlly = 0;
  const spent = new Map<string, number>();
  for (const e of g.calcLog.entries) {
    if (e.rule !== 'foodTrade') continue;
    assert.equal(e.result.paid, e.result.food * 250);
    spent.set(e.subject, (spent.get(e.subject) ?? 0) + e.result.paid + e.result.transport);
    if (e.subject === 'egypt' && e.note?.includes('usa')) { fromAlly += e.result.food; assert.equal(e.result.transport, 0); }
  }
  assert.ok(fromAlly > 0);
  for (const [id, n] of spent) assert.ok(n <= get(g, id).peopleMoney, id);
  assert.deepEqual(g.countries.map((c) => c.money), budgets);
  assert.equal(g.ledger.moves.filter((m) => m.kind === 'money').length, moneyMoves);
});

test('people with too little money buy less and are short; food cannot be ordered by a budget', () => {
  const g = newGame(1);
  economyStage(g);
  const c = get(g, 'egypt');
  c.peopleMoney = 1e9; // about 3.6 million food units at 250 and transport
  const bought = tradeFood(g).get('egypt') as number;
  assert.ok(bought > 3e6 && bought <= 4e6, `${bought}`);
  countShortage(g, new Map([['egypt', bought]]));
  close(c.food.shortage, 1 - (c.food.farmed + bought) / people(c), 1e-9);
  const r = tradeResources(g, [{ countryId: 'egypt', resource: 'food', amount: 1 } as unknown as TradeOrder]);
  assert.match(r.orders[0].refusal, /bought by the people/);
});

test('a shortage and happiness act on births and deaths of the next turn; turn 1 is normal', () => {
  const g = newGame(1, homeOnly);
  const start = { ...get(g, 'egypt').people };
  nextTurn(g);
  const c = get(g, 'egypt');
  const normal = { happiness: 0, foodRatio: 1, medicine: 0, publicHealth: 0, longevity: 0, foodShortageShare: 0 };
  assert.deepEqual(c.people, populationChange(start, normal).end);
  const s = c.food.shortage;
  assert.ok(s > 0.9);
  const h = c.happiness;
  assert.ok(h < 0);
  assert.deepEqual(lastTurnInputs(g)('egypt'), { ...normal, happiness: h, foodRatio: 1 - s, foodShortageShare: s });
  const second = { ...c.people };
  nextTurn(g);
  assert.deepEqual(c.people, populationChange(second, { ...normal, happiness: h, foodRatio: 1 - s, foodShortageShare: s }).end);
  assert.ok(people(c) < second.children + second.workingAge + second.elderly);
});

test('the food price stays between half and 3 times 250', () => {
  const g = newGame(1);
  calculate(g, { rule: 'foodGrown', section: '6', subject: 'egypt', inputs: {}, result: { food: 1000 } });
  calculate(g, { rule: 'homeFood', section: '6', subject: 'egypt', inputs: {}, result: { needed: 9000, fishT: 0 } });
  priceStage(g);
  assert.equal(g.prices.food, 750);
  g.turn += 1;
  calculate(g, { rule: 'foodGrown', section: '6', subject: 'egypt', inputs: {}, result: { food: 1000 } });
  priceStage(g);
  assert.equal(g.prices.food, 125);
});

test('20 turns without orders: food adds up, nobody eats what is not there, nobody shrinks, nobody is unemployed', () => {
  const g = newGame(1);
  const start = new Map(g.countries.map((c) => [c.data.id, people(c)]));
  for (let t = 1; t <= 20; t++) {
    const need = new Map(g.countries.map((c) => [c.data.id, people(c)]));
    nextTurn(g);
    let grown = 0, eaten = 0, lost = 0;
    for (let i = g.ledger.moves.length - 1; i >= 0 && g.ledger.moves[i].turn === t; i--) {
      const m = g.ledger.moves[i];
      if (m.kind !== 'food') continue;
      if (m.from === 'outside.nature.food') grown += m.amount;
      if (m.to === 'outside.use.food') eaten += m.amount;
      if (m.to === 'outside.nature.food') lost += m.amount;
    }
    assert.equal(grown, eaten + lost);
    let sum = 0;
    for (const c of g.countries) {
      const f = c.food;
      assert.equal(f.needed, need.get(c.data.id));
      assert.ok(f.fish + f.farmed + f.imported <= f.needed);
      close(f.shortage, 1 - (f.fish + f.farmed + f.imported) / f.needed, 1e-9);
      assert.ok(f.shortage < 0.12, `${c.data.id} ${f.shortage}`);
      assert.deepEqual([c.stocks.food, c.unemployed], [0, 0]);
      const l = farmOutputLimits(c, settings);
      assert.ok(c.output.agriculture <= Math.min(l.land, l.water) + 1);
      sum += f.farmed + f.imported;
    }
    assert.equal(sum, eaten);
  }
  for (const c of g.countries) assert.ok(people(c) > (start.get(c.data.id) as number), c.data.id);
});
