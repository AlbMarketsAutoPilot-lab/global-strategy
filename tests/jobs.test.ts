// Phase 5 step 3: unemployment and the default priority list for new workers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { allUnassigned, skillKeys } from '../src/game/ledger.ts';
import { effectiveWorkers } from '../src/game/formula.ts';
import { minersNeeded, mineValue } from '../src/game/mining.ts';
import { economyStage } from '../src/game/production.ts';
import { basePrices } from '../src/game/prices.ts';
import { workforceStage } from '../src/game/workforce.ts';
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
  c.extractionCapacity.coalKt = 1000000;
  c.capacityBuilds.ironOreKt = { 1: 1000000 }; // ready this turn, so it counts
  c.capital.industry = 1000 * (all.expert + all.skilled); // more jobs than experts and skilled left
  c.capital.finance = 1e6;
  workforceStage(g);
  const farmers = newGame(1).countries.find((x) => x.data.id === 'australia')?.jobs.unskilled.agriculture;
  assert.equal(c.jobs.unskilled.agriculture, farmers);
  const needed = minersNeeded(mineValue(g, c, basePrices(g)), 0, settings);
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
