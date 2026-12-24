// Phase 5 step 8: demand limits of tourism, trade, finance and services; tourist fees and infrastructure.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings } from '../src/game/settings.ts';
import { allUnassigned } from '../src/game/ledger.ts';
import { calculate, checkCalcLog, calcSnapshot } from '../src/game/calclog.ts';
import { taxStage } from '../src/game/budget.ts';
import { cultureFactor, demandLimits } from '../src/game/demand.ts';
import { workersNeeded } from '../src/game/formula.ts';
import { privateInvestmentStage, publicInvestmentStage } from '../src/game/investment.ts';
import { employedIn, fillFreeJobs } from '../src/game/jobs.ts';
import { basePrices } from '../src/game/prices.ts';
import { economyStage } from '../src/game/production.ts';
import { tourismStage } from '../src/game/tourism.ts';
import { servicesStage } from '../src/game/services.ts';
import { nextTurn, stages } from '../src/game/turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
/** Australia with coal, power and a trade sector far bigger than its limit; last turn's goods output = 1 billion. */
function trader(): { g: GameState; c: CountryState } {
  const g = newGame(1);
  const c = get(g, 'australia');
  c.qualityOfLife = 1; // quality of life: tests/balance.test.ts
  c.extractionCapacity.coalKt = 1000000;
  c.jobs = { unskilled: allUnassigned(0), skilled: allUnassigned(0), expert: allUnassigned(0) };
  Object.assign(c.jobs.unskilled, { mining: 1000000, energy: 100000, trade: 500000, services: 1000 });
  c.workforce = 1601000;
  Object.assign(c.capital, { energy: 1e8, trade: 5e8 });
  c.output.industry = 6e8;
  c.output.agriculture = 4e8;
  return { g, c };
}

test('the limits are shares of the goods output only', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  assert.deepEqual(demandLimits(g, c), { tourism: 0, trade: 0, finance: 0, servicesCapital: 0 });
  Object.assign(c.output, { agriculture: 100, mining: 200, energy: 300, industry: 150, manufacturing: 250, services: 9999, tourism: 9999, trade: 9999, finance: 9999 });
  assert.deepEqual(demandLimits(g, c), { tourism: 100, trade: 200, finance: 100, servicesCapital: 500 });
});

test('culture factor: 1 without culture, own per person ÷ world average, between 0.5 and 3', () => {
  const g = newGame(1);
  for (const c of g.countries) assert.equal(cultureFactor(g, c), 1);
  for (const c of g.countries) c.culture = c.data.population;
  const c = get(g, 'spain');
  assert.ok(Math.abs(cultureFactor(g, c) - 1) < 1e-9);
  c.culture = 0;
  assert.equal(cultureFactor(g, c), 0.5);
  c.culture = c.data.population * 100;
  c.output.industry = 1000;
  assert.equal(cultureFactor(g, c), 3);
  assert.equal(demandLimits(g, c).tourism, 300);
});

test('at the limit output stops, only the workers needed have a job, the rest are unemployed, and nobody new is sent there', () => {
  const { g, c } = trader();
  const base = basePrices(g);
  const needed = Math.ceil(workersNeeded(2e8, 5e8, { scienceLevel: 0, productivity: 1 }, settings) - 1e-9);
  assert.equal(employedIn(g, c, 'trade', base, demandLimits(g, c), 0).unskilled, needed);
  assert.equal(fillFreeJobs(g, c, 'trade', { unskilled: 100, skilled: 0, expert: 0 }, base, 0).unskilled, 0);
  c.jobs.unskilled.trade = needed - 30;
  assert.equal(fillFreeJobs(g, c, 'trade', { unskilled: 100, skilled: 0, expert: 0 }, base, 0).unskilled, 30);
  c.jobs.unskilled.trade = 500000;
  economyStage(g);
  assert.equal(c.output.trade, 2e8);
  const e = g.calcLog.entries.find((x) => x.rule === 'employment' && x.subject === 'australia');
  assert.equal(e?.inputs.tradeWithoutJob, 500000 - needed, 'counted with the limit production had, not the next one');
});

test('services: capital adds at most half of the goods output, and every worker keeps the job', () => {
  const { g, c } = trader();
  c.jobs.unskilled.services = 1000000;
  c.capital.services = 1e10;
  economyStage(g);
  assert.equal(c.output.services, 1e9 + 5e8);
  assert.equal(employedIn(g, c, 'services', basePrices(g), demandLimits(g, c), 0).unskilled, 1000000);
});

test('private money: nothing for a sector at its limit, and services get only up to theirs', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  c.qualityOfLife = 1;
  c.peopleMoney = 1e12;
  c.output.industry = 1e9;
  c.capital.trade = 2e8;
  calculate(g, { rule: 'production', section: 'test', subject: 'spain', inputs: { tradeEffectiveWorkers: 100000, financeEffectiveWorkers: 50000, servicesEffectiveWorkers: 1e6 }, result: {} });
  calculate(g, { rule: 'gdp', section: 'test', subject: 'spain', inputs: {}, result: { trade: 2e8, finance: 1e7, services: 1e9 } });
  privateInvestmentStage(g);
  assert.equal(c.capital.trade, 2e8);
  assert.equal(c.capital.finance, 5e7, '50,000 workers make 100 million with 50 million of capital');
  assert.ok(Math.abs(c.capital.services - 1e9 * 0.5 / 1.5) <= 1, 'boost 1.5');
});

test('tourist fees: 5% to the budget on top of the normal tax, 5% to infrastructure, which wears 5% first', () => {
  const g = newGame(1);
  g.turn = 2;
  const c = get(g, 'spain');
  const before = calcSnapshot(g);
  calculate(g, { rule: 'test', section: 'test', subject: 'spain', inputs: {}, result: {}, sets: [
    { address: 'spain.output.tourism', value: 1000 }, { address: 'spain.gdp', value: 5000 }, { address: 'spain.infrastructure', value: 200 }] });
  tourismStage(g);
  servicesStage(g);
  assert.deepEqual([c.money, c.infrastructure, g.ledger.outside['outside.economy.money']], [50, 240, -50]);
  assert.deepEqual(checkCalcLog(before, g), []);
  taxStage(g);
  assert.equal(c.money, 50 + 1000, '20% of the whole GDP, tourism included, the fee not');
  c.output.tourism = 0;
  tourismStage(g);
  servicesStage(g);
  assert.deepEqual([c.money, c.infrastructure], [1050, 228], 'no tourists: infrastructure only wears');
});

test('20 turns with money for every limited sector: never above the limit of last turn’s goods', () => {
  const g = newGame(2);
  const run = { ...stages, nationalDevelopment: (s: GameState): void => {
    economyStage(s, (id) => (s.turn < 8 && id === 'germany' ? [{ resource: 'coalKt', amount: 200000 }] : []));
    publicInvestmentStage(s, (id) => (id !== 'germany' ? [] : (['energy', 'tourism', 'trade', 'finance'] as const).map((sector) => ({ sector, amount: Math.floor(get(s, id).budget.economy / 4) }))));
  } };
  const c = get(g, 'germany');
  for (const [k, n] of [['mining', 100000], ['energy', 1500000], ['tourism', 2000000], ['trade', 3000000]] as const) {
    c.jobs.unskilled.services -= n;
    c.jobs.unskilled[k] += n;
  }
  let atLimit = 0;
  for (let t = 1; t <= 20; t++) {
    const l = demandLimits(g, c);
    nextTurn(g, { stages: run });
    for (const k of ['tourism', 'trade', 'finance'] as const) {
      assert.ok(c.output[k] <= l[k], `turn ${t} ${k}`);
      if (c.output[k] > 0 && c.output[k] >= l[k] - 1) atLimit++;
    }
  }
  assert.ok(c.infrastructure > 0 && atLimit > 5, `at a limit ${atLimit} times`);
});
