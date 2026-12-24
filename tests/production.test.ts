import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { buildTurn1World, splitWorkers } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { allUnassigned, economicSectorKeys, placesTotal, roundDown, skillKeys } from '../src/game/ledger.ts';
import { farmersWanted } from '../src/game/farming.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { capitalBoost, effectiveWorkers, employed, formulaOutput, jobsFromCapital, scienceBoost } from '../src/game/formula.ts';
import { economyStage } from '../src/game/production.ts';
import { workforceStage } from '../src/game/workforce.ts';
import { nextTurn } from '../src/game/turn.ts';
import { idleStart } from './idle-start.ts';

// Phase 5 step 1: start allocation, automatic placement of unassigned workers, output from labour only.

const world = buildTurn1World();

test('section 6 turn-1 example: 5,113,815 effective workers give 5.11 billion, however they are split', () => {
  for (const farmers of [0, 2500000, 4063656]) {
    const g = newGame(1);
    const c = g.countries[0];
    c.qualityOfLife = 1; // tests/balance.test.ts
    const w = splitWorkers(4565906);
    c.jobs = {
      unskilled: { ...allUnassigned(0), agriculture: farmers, services: w.unskilled - farmers },
      skilled: { ...allUnassigned(0), services: w.skilled },
      expert: { ...allUnassigned(0), services: w.expert },
    };
    assert.equal(effectiveWorkers(c, 'agriculture', settings) + effectiveWorkers(c, 'services', settings), 5113815);
    economyStage(g);
    assert.equal(c.output.agriculture, farmers * 1000);
    assert.equal(c.output.agriculture + c.output.services, 5113815000);
    assert.equal(g.calcLog.entries.find((e) => e.rule === 'production')?.result.total, 5113815000);
    assert.equal(c.gdp, 0, 'GDP is counted in stage 9');
  }
});

test('start allocation, own people only: farmers = the smallest of food need, land and water, all unskilled; the rest in services and government staff', () => {
  const home = buildTurn1World({ ...settings, food: { ...settings.food, farmForExport: false } } as unknown as Settings);
  let fed = 0, land = 0, water = 0;
  for (const c of home.countries) {
    const id = c.data.id;
    const need = Math.ceil(c.data.population / 4); // one farmer feeds 4
    const byLand = Math.floor((c.data.farmlandHa * 10) / 4); // 10 food per hectare
    const byWater = yearlyLimit(c, 'waterKm3'); // 1,000 m³ per farmer
    const farmers = Math.min(need, c.workers.unskilled, byWater);
    assert.ok(Math.abs(c.jobs.unskilled.agriculture - Math.min(farmers, byLand)) <= 2, id); // farmland is in whole hectares
    assert.equal(c.jobs.unskilled.agriculture, Math.min(farmersWanted(c, settings).wanted, c.workers.unskilled), id);
    assert.deepEqual([c.jobs.skilled.agriculture, c.jobs.expert.agriculture], [0, 0]);
    for (const k of skillKeys) {
      assert.equal(c.jobs[k].agriculture + c.jobs[k].services + c.jobs[k].administration + c.jobs[k].health + c.jobs[k].teaching, c.workers[k], `${id} ${k}`);
      assert.equal(placesTotal(c.jobs[k]), c.workers[k]);
    }
    const f = farmersWanted(c, settings);
    if (f.wanted === f.toFeed) fed++; else if (f.landLimit <= f.waterLimit) land++; else water++;
  }
  assert.deepEqual({ fed, land, water }, { fed: 92, land: 37, water: 11 });
});

test('sectors without capital, public workplaces, students and unassigned workers give no output', () => {
  const g = newGame(1, idleStart);
  const c = g.countries[0];
  c.jobs.expert = { ...allUnassigned(100), industry: 100, finance: 100, research: 100, students: 100 };
  economyStage(g);
  for (const k of economicSectorKeys) assert.equal(c.output[k], 0, k);
});

const idle = (g: GameState) => g.countries.reduce((a, c) => a + skillKeys.reduce((b, k) => b + c.jobs[k].unassigned, 0), 0);

test('automatic placement: after the orders, unskilled fill farming up to the wanted number, the rest go to services', () => {
  const g = newGame(1, { ...settings, startAllocation: 'allUnassigned' } as Settings);
  const c = g.countries[0];
  const all = { ...c.workers };
  workforceStage(g, (id) => (id === c.data.id ? [{ level: 'expert', from: 'unassigned', to: 'military', amount: 5 }] : []));
  assert.equal(idle(g), 0);
  assert.equal(c.jobs.expert.military, 5, 'orders come first');
  assert.equal(c.jobs.expert.services, all.expert - 5);
  assert.equal(c.jobs.skilled.services + c.jobs.skilled.administration + c.jobs.skilled.health + c.jobs.skilled.teaching, all.skilled);
  for (const x of world.countries) {
    const now = g.countries.find((y) => y.data.id === x.data.id);
    assert.equal(now?.jobs.unskilled.agriculture, x.jobs.unskilled.agriculture, x.data.id); // same rule as the start
  }
  const n = g.calcLog.entries.length;
  workforceStage(g);
  assert.deepEqual(g.calcLog.entries.slice(n).map((e) => e.rule), ['defaultSoldiers'], 'nobody left to place: only the 5 soldiers without forces go back to services');
  assert.deepEqual([c.jobs.expert.military, c.jobs.expert.services], [0, all.expert]);
});

test('"wait": unassigned workers stay where they are; unknown settings are refused', () => {
  const g = newGame(1, idleStart);
  const before = idle(g);
  workforceStage(g);
  assert.equal(idle(g), before);
  assert.throws(() => workforceStage(newGame(1, { ...settings, unassignedWorkers: 'x' } as unknown as Settings)), /unassignedWorkers/);
  assert.throws(() => newGame(1, { ...settings, startAllocation: 'x' } as unknown as Settings), /startAllocation/);
});

test('20 turns: output is always the formula with the workers and capital of the turn; only this turn’s arrivals are unassigned', () => {
  const g = newGame(3);
  for (let t = 0; t < 20; t++) {
    const turn = g.turn;
    nextTurn(g);
    let arrived = 0;
    for (const m of g.ledger.moves) if (m.turn === turn && m.reason === 'new workers') arrived += m.amount;
    assert.ok(idle(g) <= arrived, `turn ${turn}`);
    const entries = g.calcLog.entries.filter((e) => e.turn === turn && e.rule === 'production');
    assert.equal(entries.length, 140);
    for (const e of entries) {
      const i = e.inputs;
      const quality = i.qualityOfLife ?? 1;
      const make = (effective: number, capital: number, qualityOfLife = 1): number => roundDown(formulaOutput({ effective, capital, scienceLevel: 0, productivity: 1, qualityOfLife, supply: 1 }, settings), 1);
      const most = roundDown(1000 * i.servicesEffectiveWorkers * quality + i.servicesCapitalLimit, 1); // step 8
      assert.equal(e.result.services, Math.min(most, make(i.servicesEffectiveWorkers, i.servicesCapital, quality)));
      // Farmland and water are used in whole units, so farming may lose a hair.
      const farms = make(i.agricultureEffectiveWorkers, i.agricultureCapital);
      assert.ok(e.result.agriculture <= farms && e.result.agriculture >= farms - 3000, `${e.subject}: ${e.result.agriculture} of ${farms}`);
      assert.equal(e.result.total, e.result.agriculture + e.result.services);
    }
  }
  for (const c of g.countries) assert.ok(c.output.services > 0, c.data.id);
});

// Phase 5 step 2: the production formula and jobs.

test('section 6 industry example: 1.32 billion, 1.65 billion without the shortage', () => {
  const i = { effective: 500000, capital: 750000000, scienceLevel: 5, productivity: 1, supply: 0.8 };
  assert.ok(Math.abs(capitalBoost(i.capital, i.effective, settings) - 2.2) < 1e-12);
  assert.equal(scienceBoost(5, settings), 1.5);
  assert.equal(Math.round(formulaOutput(i, settings)), 1320000000);
  assert.equal(Math.round(formulaOutput({ ...i, supply: 1 }, settings)), 1650000000);
  assert.equal(formulaOutput({ ...i, supply: 7 }, settings), formulaOutput({ ...i, supply: 1 }, settings), 'supply is at most 1');
});

test('capital boost: ×1 without capital, ×2 at k = 1, always rising, never above ×3', () => {
  assert.equal(capitalBoost(0, 100, settings), 1);
  assert.equal(capitalBoost(100000, 100, settings), 2);
  let last = 1;
  for (let capital = 1000; capital < 1e12; capital *= 10) {
    const b = capitalBoost(capital, 100, settings);
    assert.ok(b > last && b < 3);
    last = b;
  }
});

test('no workers or no supply gives no output, whatever the capital', () => {
  assert.equal(formulaOutput({ effective: 0, capital: 1e9, scienceLevel: 5, productivity: 1, supply: 1 }, settings), 0);
  assert.equal(formulaOutput({ effective: 100, capital: 1e9, scienceLevel: 5, productivity: 1, supply: 0 }, settings), 0);
  for (const bad of [{ effective: -1 }, { capital: -1 }, { scienceLevel: -1 }, { supply: -1 }, { supply: NaN }]) {
    assert.throws(() => formulaOutput({ effective: 1, capital: 0, scienceLevel: 0, productivity: 1, supply: 1, ...bad }, settings));
  }
});

test('jobs: capital ÷ 1,000 in whole people, fewer with robotics; the highest skill works first', () => {
  assert.equal(jobsFromCapital(0, 0, settings), 0);
  assert.equal(jobsFromCapital(750000999, 0, settings), 750000);
  assert.equal(jobsFromCapital(750000000, 5, settings), 500000);
  assert.throws(() => jobsFromCapital(-1, 0, settings));
  const w = { unskilled: 100, skilled: 20, expert: 5 };
  assert.deepEqual(employed(w, 0), { unskilled: 0, skilled: 0, expert: 0 });
  assert.deepEqual(employed(w, 3), { unskilled: 0, skilled: 0, expert: 3 });
  assert.deepEqual(employed(w, 15), { unskilled: 0, skilled: 10, expert: 5 });
  assert.deepEqual(employed(w, 60), { unskilled: 35, skilled: 20, expert: 5 });
  assert.deepEqual(employed(w, 1000), w);
});

test('the stage uses the capital of agriculture and services', () => {
  const g = newGame(1);
  const c = g.countries[0];
  c.qualityOfLife = 1;
  const w = effectiveWorkers(c, 'services', settings);
  c.capital.services = w * 1000; // k = 1: boost ×2
  c.output.industry = w * 2000; // last turn's goods output: half of it is the most capital may add (step 8)
  economyStage(g);
  assert.equal(c.output.services, w * 2000);
  assert.equal(c.output.agriculture, effectiveWorkers(c, 'agriculture', settings) * 1000);
});
