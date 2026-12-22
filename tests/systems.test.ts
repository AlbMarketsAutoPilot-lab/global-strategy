// Systems of government and tax rates (Phase 6 step 6, sections 12 and 46).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { systemKeys, type CountryState, type SystemKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog, valueAt } from '../src/game/calclog.ts';
import { labourOnlyGdp, taxStage } from '../src/game/budget.ts';
import { capitalNeeded, formulaOutput, workersNeeded } from '../src/game/formula.ts';
import { minersNeeded, staffShare } from '../src/game/mining.ts';
import { farmLabourLimit } from '../src/game/farming.ts';
import { yearlyReport } from '../src/game/report.ts';
import { productivity, setSystem, setTaxRate, systemStage } from '../src/game/systems.ts';
import { nextTurn, stages } from '../src/game/turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (a: number, b: number, share = 1e-9): void => assert.ok(Math.abs(a - b) <= Math.abs(b) * share + 1e-9, `${a} is not ${b}`);
const open = (g: GameState, id: string): void => {
  calculate(g, { rule: 'testRevolt', section: 'test', subject: id, inputs: {}, result: {}, sets: [{ address: `${id}.systemChangeOpen`, value: 1 }] });
};

test('the six systems have the rules of section 46', () => {
  // highest tax rate, productivity, services efficiency, freedom score and weight, revolt threshold
  const expected: Record<SystemKey, number[]> = {
    marketDemocracy: [0.4, 0.1, 0, 50, 15, 0], socialDemocracy: [0.6, 0, 0.1, 50, 15, 0], singlePartyState: [0.7, -0.05, 0, -50, 5, -20],
    militaryRule: [0.6, -0.1, -0.1, -50, 5, -30], autocracy: [0.5, 0, 0, 0, 10, -10], aiTechnocracy: [0.5, 0.05, 0.1, -50, 5, -10],
  };
  assert.deepEqual(Object.keys(settings.systems), [...systemKeys]);
  for (const k of systemKeys) {
    const r = settings.systems[k];
    assert.deepEqual([r.highestTaxRate, r.productivity, r.servicesEfficiency, r.freedomScore, r.freedomWeight, r.revoltThreshold], expected[k], k);
  }
});

test('every country starts as an autocracy with 20% tax; systems can be chosen for the start', () => {
  for (const c of newGame(1).countries) assert.deepEqual([c.system, c.taxRate, c.systemChangeOpen], ['autocracy', 0.2, 0]);
  const g = newGame(1, settings, { spain: 'militaryRule' });
  assert.equal(get(g, 'spain').system, 'militaryRule');
  assert.equal(get(g, 'italy').system, 'autocracy');
  assert.ok(get(g, 'spain').jobs.unskilled.agriculture > get(newGame(1), 'spain').jobs.unskilled.agriculture, 'lower productivity: more farmers from the start');
  assert.throws(() => newGame(1, settings, { atlantis: 'autocracy' }), /Unknown country/);
  assert.throws(() => newGame(1, settings, { spain: 'monarchy' as SystemKey }), /unknown system/);
  assert.throws(() => newGame(1, { ...settings, taxRate: 0.45 } as unknown as Settings, { spain: 'marketDemocracy' }), /highest tax rate/);
});

test('productivity multiplies the formula like the science boost, and the formulas solved for workers and capital agree', () => {
  const i = { effective: 5000, capital: 5e6, scienceLevel: 5, supply: 0.8 };
  near(formulaOutput({ ...i, productivity: 1.1 }, settings), formulaOutput({ ...i, productivity: 1 }, settings) * 1.1);
  for (const p of [0.9, 1.1]) {
    const b = { scienceLevel: 5, productivity: p };
    near(formulaOutput({ effective: workersNeeded(1e7, 3e6, b, settings), capital: 3e6, ...b, supply: 1 }, settings), 1e7);
    near(formulaOutput({ effective: 4000, capital: capitalNeeded(1e7, 4000, b, settings), ...b, supply: 1 }, settings), 1e7);
    near(staffShare(1e6, minersNeeded(1e6, b, settings), b, settings), 1);
  }
  for (const bad of [0, -1, NaN]) assert.throws(() => formulaOutput({ ...i, productivity: bad }, settings), /Productivity/);
});

test('in a game: services, the turn-1 tax and services per person follow the system; farm output stays the same with other farmers', () => {
  const make = (k: SystemKey): CountryState => {
    const g = newGame(1, settings, { spain: k });
    nextTurn(g);
    return get(g, 'spain');
  };
  const base = make('autocracy');
  const market = make('marketDemocracy');
  const military = make('militaryRule');
  for (const [c, p] of [[base, 1], [market, 1.1], [military, 0.9]] as const) {
    assert.equal(productivity(c, settings), 1 + settings.systems[c.system].productivity);
    const j = c.jobs;
    near(c.output.services, 1000 * p * (j.unskilled.services + 2 * j.skilled.services + 3 * j.expert.services), 0.05); // births and enrolment move a few people after production
  }
  const atStart = (k: SystemKey): number => farmLabourLimit(get(newGame(1, settings, { spain: k }), 'spain'), settings);
  near(atStart('marketDemocracy') * 1.1, atStart('autocracy'));
  assert.equal(base.food.shortage, 0);
  assert.equal(military.food.shortage, 0, 'the farmers of the start count the lower productivity');
  near(make('singlePartyState').servicesPerPerson, base.servicesPerPerson * 0.95, 1e-6); // only 5% less tax
  near(make('socialDemocracy').servicesPerPerson, base.servicesPerPerson * 1.1, 1e-6);
  near(military.servicesPerPerson, base.servicesPerPerson * 0.81, 1e-6); // less tax and less efficient services
});

test('tax rate orders: used in the same turn, standing until changed, refused above the limit or when wrong', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  const before = calcSnapshot(g);
  const res = systemStage(g, (id) => (id === 'spain' ? { taxRate: 0.5 } : id === 'italy' ? { taxRate: 0.51 } : {}));
  assert.deepEqual(res.taxRates.map((r) => [r.countryId, r.done]), [['italy', false], ['spain', true]].sort((a, b) => g.countries.findIndex((x) => x.data.id === a[0]) - g.countries.findIndex((x) => x.data.id === b[0])));
  assert.match(res.taxRates.find((r) => !r.done)?.reason as string, /highest tax rate of autocracy is 0.5/);
  taxStage(g);
  assert.equal(c.money, Math.floor(labourOnlyGdp(c, settings) * 0.5));
  assert.equal(get(g, 'italy').taxRate, 0.2);
  for (const bad of [-0.01, 1.2, NaN, Infinity]) assert.equal(setTaxRate(g, c, bad).done, false);
  assert.equal(c.taxRate, 0.5);
  assert.ok(g.calcLog.entries.filter((e) => e.rule === 'taxRate').every((e) => /^(done|refused): /.test(e.note as string)));
  assert.deepEqual(checkCalcLog(before, g), []);
  systemStage(g);
  assert.equal(c.taxRate, 0.5);
});

test('a system changes only once after a revolt or capture; a tax rate above the new limit drops to it', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  const before = calcSnapshot(g);
  assert.match(setSystem(g, c, 'marketDemocracy').reason, /only after a revolt or a capture/);
  assert.equal(c.system, 'autocracy');
  setTaxRate(g, c, 0.5);
  open(g, 'spain');
  assert.match(setSystem(g, c, 'autocracy').reason, /already/);
  assert.match(setSystem(g, c, 'monarchy' as SystemKey).reason, /unknown system/);
  assert.equal(c.systemChangeOpen, 1, 'a refused order does not use the change up');
  // The system comes first, so a rate above its limit is refused in the same turn.
  const res = systemStage(g, (id) => (id === 'spain' ? { system: 'marketDemocracy', taxRate: 0.45 } : {}));
  assert.deepEqual([res.systems[0].done, res.taxRates[0].done], [true, false]);
  assert.deepEqual([c.system, c.taxRate, c.systemChangeOpen, valueAt(g, 'spain.system')], ['marketDemocracy', 0.4, 0, 1]);
  assert.match(setSystem(g, c, 'socialDemocracy').reason, /only after/);
  open(g, 'spain');
  setSystem(g, c, 'socialDemocracy');
  assert.equal(c.taxRate, 0.4, 'a rate below the new limit stays');
  assert.deepEqual(checkCalcLog(before, g), []);
  const line = yearlyReport(g, 1, 'spain').significant.find((l) => l.address === 'spain.system');
  assert.deepEqual([line?.start, line?.end], [5, 2]);
  for (const value of [0, 7, 1.5]) {
    assert.throws(() => calculate(g, { rule: 'x', section: 'x', subject: 'spain', inputs: {}, result: {}, sets: [{ address: 'spain.system', value }] }), /number of a system/);
  }
});

test('10 turns with all six systems in the world, changing taxes: every turn passes the ledger and log checks', () => {
  const ids = newGame(1).countries.map((c) => c.data.id);
  const chosen = Object.fromEntries(ids.map((id, i) => [id, systemKeys[i % 6]]));
  const play = (): GameState => {
    const g = newGame(7, settings, chosen);
    const withOrders = { ...stages, nationalReport: (s: GameState): void => {
      systemStage(s, (id) => ({ taxRate: ((ids.indexOf(id) + s.turn) % 8) / 10 }));
    } };
    for (let t = 1; t <= 10; t++) nextTurn(g, { stages: withOrders });
    return g;
  };
  const g = play();
  for (const c of g.countries) assert.ok(c.gdp > 0 && c.taxRate <= settings.systems[c.system].highestTaxRate, c.data.id);
  assert.ok(g.calcLog.entries.some((e) => e.rule === 'taxRate' && e.result.refused === 1));
  assert.equal(JSON.stringify(play()), JSON.stringify(g));
});
