// Phase 5 step 3: unemployment and the default priority list for new workers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { allUnassigned, skillKeys } from '../src/game/ledger.ts';
import { effectiveWorkers, workersNeeded } from '../src/game/formula.ts';
import { minersNeeded, mineValue } from '../src/game/mining.ts';
import { economyStage } from '../src/game/production.ts';
import { basePrices } from '../src/game/prices.ts';
import { workforceStage } from '../src/game/workforce.ts';
import { newStaff } from '../src/game/government.ts';
import { nextTurn } from '../src/game/turn.ts';
import { idleStart } from './idle-start.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;

test('no unemployment in a game without orders: services take everyone, nothing is logged', () => {
  const g = newGame(1);
  for (let t = 0; t < 3; t++) nextTurn(g);
  for (const c of g.countries) assert.deepEqual([c.unemployed, c.unemploymentRate], [0, 0]);
  assert.equal(g.calcLog.entries.filter((e) => e.rule === 'employment').length, 0);
});

test('unemployed = unassigned + workers beyond the jobs of their sector; students and public workers do not count', () => {
  const g = newGame(1);
  const c = get(g, 'chile');
  c.jobs = {
    unskilled: { ...allUnassigned(50), services: 500, industry: 100, mining: 30, military: 20, students: 200 },
    skilled: { ...allUnassigned(0), industry: 10, teaching: 10 },
    expert: { ...allUnassigned(0), research: 80 },
  };
  c.workforce = 1000;
  c.capital.industry = 40000; // 40 jobs for 110 people; no mine, so no mining jobs
  economyStage(g);
  assert.equal(c.unemployed, 50 + 70 + 30);
  assert.equal(c.unemploymentRate, 150 / 800);
  const e = g.calcLog.entries.find((x) => x.rule === 'employment');
  assert.deepEqual(e?.inputs, { unassigned: 50, miningWithoutJob: 30, industryWithoutJob: 70, labourForce: 800 });
  c.jobs.unskilled = { ...allUnassigned(0), services: 800 };
  c.jobs.skilled.industry = 0;
  economyStage(g);
  assert.deepEqual([c.unemployed, c.unemploymentRate], [0, 0], 'goes back to 0');
});

test('workers left waiting are unemployed', () => {
  const g = newGame(1, idleStart);
  nextTurn(g);
  for (const c of g.countries) assert.equal(c.unemploymentRate, 1);
});

test('priority list: farming, then free jobs with the highest skill first, then services', () => {
  const g = newGame(1, { ...settings, startAllocation: 'allUnassigned' } as Settings);
  const c = get(g, 'australia');
  const all = { ...c.workers };
  const staff = newStaff(c, all.skilled, settings);
  all.skilled -= staff.administration + staff.health + staff.teaching; // government staff come first (government.test.ts)
  c.extractionCapacity.coalKt = 1000000;
  c.capacityBuilds.ironOreKt = { 1: 1000000 }; // ready this turn, so it counts
  c.capital.industry = 1000 * (all.expert + all.skilled); // more jobs than experts and skilled left
  c.capital.finance = 1e6;
  workforceStage(g);
  const farmers = newGame(1).countries.find((x) => x.data.id === 'australia')?.jobs.unskilled.agriculture;
  assert.equal(c.jobs.unskilled.agriculture, farmers);
  const needed = minersNeeded(mineValue(g, c, basePrices(g)), { scienceLevel: 0, productivity: 1 }, settings);
  const miners = effectiveWorkers(c, 'mining', settings);
  assert.ok(needed > 0 && miners >= needed && miners < needed + 3, `${miners} for ${needed}`);
  assert.equal(c.jobs.expert.mining + c.jobs.expert.industry, all.expert);
  assert.equal(c.jobs.skilled.industry, all.skilled);
  const inIndustry = c.jobs.unskilled.industry + c.jobs.skilled.industry + c.jobs.expert.industry;
  assert.equal(inIndustry, all.expert + all.skilled);
  assert.equal(c.jobs.skilled.finance + c.jobs.expert.finance + c.jobs.unskilled.finance, 0, 'no unskilled in finance');
  for (const k of skillKeys) assert.equal(c.jobs[k].unassigned, 0);
  economyStage(g);
  assert.equal(c.unemployed, 0);
  const bad = { ...settings, startAllocation: 'allUnassigned', placementOrder: ['services'] } as unknown as Settings;
  assert.throws(() => workforceStage(newGame(1, bad)), /placementOrder/);
});

/** Australia with factories, plenty of plants and coal, and `power` unskilled plant workers. */
function powered(power: number): { g: GameState; c: CountryState } {
  const g = newGame(1);
  const c = get(g, 'australia');
  c.jobs = {
    unskilled: { ...allUnassigned(0), services: 1000000, industry: 100000, energy: power },
    skilled: { ...allUnassigned(0), finance: 10000 },
    expert: allUnassigned(0),
  };
  c.workforce = 1110000 + power;
  c.output.agriculture = 1e12; // no demand limit is reached
  Object.assign(c.capital, { energy: 1e9, industry: 1e8, finance: 1e7 });
  for (const r of ['coalKt', 'ironOreKt', 'copperKt', 'bauxiteKt', 'forestKm2'] as const) c.stocks[r] = 1e6;
  return { g, c };
}
const entry = (g: GameState, rule: string) => g.calcLog.entries.find((e) => e.rule === rule && e.subject === 'australia');

test('power plants: only the workers needed for the energy need have a job, and output stays the same', () => {
  const { g, c } = powered(500000);
  economyStage(g);
  const p = entry(g, 'production')?.inputs as Record<string, number>;
  assert.equal(p.energyShare, 1);
  const needed = workersNeeded(p.energyNeeded * 1000, 1e9, { scienceLevel: 0, productivity: 1 }, settings);
  assert.equal(p.energyWorkersNeeded, needed);
  assert.equal(p.energyEffectiveWorkers, 500000, 'all have a place in the plants');
  const idle = 500000 - Math.ceil(needed);
  assert.ok(needed > 0 && idle > 0);
  assert.equal(c.unemployed, idle);
  assert.deepEqual(entry(g, 'employment')?.inputs, { unassigned: 0, energyWithoutJob: idle, labourForce: c.workforce });
  const few = powered(Math.ceil(needed));
  economyStage(few.g);
  assert.deepEqual(few.c.output, { ...c.output });
  assert.equal(few.c.unemployed, 0, 'exactly enough workers: nobody idle');
});

test('power plants without fuel: the workers needed for the full need keep their job; no need, no jobs', () => {
  const full = powered(500000);
  economyStage(full.g);
  const { g, c } = powered(500000);
  c.stocks.coalKt = 0;
  economyStage(g);
  assert.equal(c.output.energy, 0);
  assert.equal(c.unemployed, full.c.unemployed);
  const none = powered(500000);
  Object.assign(none.c.capital, { industry: 0, finance: 0 });
  none.c.jobs.unskilled.industry = 0;
  none.c.jobs.skilled.finance = 0;
  economyStage(none.g);
  assert.equal(none.c.unemployed, 500000);
});

test('too few plants: all workers with a place keep it', () => {
  const { g, c } = powered(1000);
  c.capital.energy = 1e6; // 1,000 places
  economyStage(g);
  assert.ok((entry(g, 'production')?.inputs.energyShare as number) < 1);
  assert.equal(c.unemployed, 0);
});

test('new workers go to power plants only up to this turn’s need, counting the free jobs others fill in the same stage', () => {
  const { g, c } = powered(0);
  // New plants, factories and mine, all still empty; everyone waits.
  c.jobs = { unskilled: allUnassigned(c.workers.unskilled), skilled: allUnassigned(c.workers.skilled), expert: allUnassigned(c.workers.expert) };
  c.workforce = c.workers.unskilled + c.workers.skilled + c.workers.expert;
  c.capacityBuilds.ironOreKt = { 1: 100000 }; // ready this turn
  workforceStage(g);
  const inPlants = c.jobs.unskilled.energy + c.jobs.skilled.energy + c.jobs.expert.energy;
  assert.ok(inPlants > 0 && inPlants < 1000000);
  economyStage(g);
  const p = entry(g, 'production')?.inputs as Record<string, number>;
  assert.equal(p.energyShare, 1, 'enough energy in the first year');
  assert.ok(c.unemployed <= inPlants * 0.01, `${c.unemployed} of ${inPlants} without a job`);
  // Nobody more next time, while the need stays the same.
  c.jobs.unskilled.unassigned = 1000;
  c.jobs.unskilled.services -= 1000;
  const before = c.jobs.unskilled.energy + c.jobs.skilled.energy + c.jobs.expert.energy;
  for (const r of ['coalKt', 'ironOreKt', 'copperKt', 'bauxiteKt', 'forestKm2'] as const) c.stocks[r] = 1e6;
  c.output.agriculture = 1e12;
  workforceStage(g);
  assert.ok(c.jobs.unskilled.energy + c.jobs.skilled.energy + c.jobs.expert.energy - before <= 1);
});
