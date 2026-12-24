// Phase 6 step 2: government staff and budget efficiency (sections 8 and 11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/state.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { allUnassigned, skillKeys } from '../src/game/ledger.ts';
import { budgetEfficiency, newStaff, staffNeeded } from '../src/game/government.ts';
import { economyStage } from '../src/game/production.ts';
import { labourOnlyGdp } from '../src/game/budget.ts';
import { workforceStage } from '../src/game/workforce.ts';
import { nextTurn } from '../src/game/turn.ts';
import { idleStart } from './idle-start.ts';

const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) < 1e-12, `${a}, expected ${b}`);

test('every country starts fully staffed: 1 administrator per 100 people, 1 health or teaching worker per 200, all skilled', () => {
  const g = newGame(1);
  for (const c of g.countries) {
    const p = c.data.population;
    assert.equal(c.jobs.skilled.administration, Math.ceil(p / 100), c.data.id);
    assert.equal(c.jobs.skilled.health + c.jobs.skilled.teaching, Math.ceil(p / 200), c.data.id);
    assert.ok(Math.abs(c.jobs.skilled.health - c.jobs.skilled.teaching) <= 1);
    for (const k of ['administration', 'health', 'teaching'] as const) assert.equal(c.jobs.unskilled[k] + c.jobs.expert[k], 0);
    assert.equal(c.budgetEfficiency, 1);
  }
});

test('staff make no GDP: turn-1 output is A × the other workers (× quality of life in services); the turn-1 tax still counts everyone', () => {
  const g = newGame(1);
  let made = 0, all = 0;
  economyStage(g);
  for (const c of g.countries) {
    const staff = c.jobs.skilled.administration + c.jobs.skilled.health + c.jobs.skilled.teaching;
    const farms = c.output.agriculture;
    assert.ok(Math.abs(farms + c.output.services - (farms + (labourOnlyGdp(c, settings) - farms - staff * 2000) * c.qualityOfLife)) <= 2, c.data.id);
    made += c.output.agriculture + c.output.services / c.qualityOfLife;
    all += labourOnlyGdp(c, settings);
    assert.equal(c.unemployed, 0, 'staff always have a job');
  }
  assert.ok(made / all > 0.93 && made / all < 0.95, `${made / all}`);
});

test('efficiency: 80% without administrators, 90% with half, 100% at most; experts count as one', () => {
  const c = newGame(1).countries[0];
  const needed = staffNeeded(c, settings).administration;
  const at = (skilled: number, expert: number): number => {
    c.jobs.skilled.administration = skilled;
    c.jobs.expert.administration = expert;
    return budgetEfficiency(c, settings).efficiency;
  };
  near(at(0, 0), 0.8);
  near(at(needed / 2, 0), 0.9);
  near(at(0, needed / 2), 0.9);
  near(at(needed, needed), 1);
  assert.throws(() => budgetEfficiency(c, { ...settings, budgetEfficiency: { base: 0.9, fromStaff: 0.2 } } as unknown as Settings), /budgetEfficiency/);
  assert.throws(() => staffNeeded(c, { ...settings, governmentStaff: { ...settings.governmentStaff, peoplePerAdministrator: 0 } } as unknown as Settings), /peoplePerAdministrator/);
});

test('gaps are filled from unassigned skilled workers only: administration, then health and teaching, then the sectors', () => {
  const g = newGame(1);
  const c = g.countries[0];
  const need = staffNeeded(c, settings);
  const services = c.jobs.skilled.services;
  c.jobs.skilled.administration -= 100;
  c.jobs.skilled.health -= 30;
  c.jobs.skilled.teaching -= 30;
  c.jobs.skilled.unassigned = 120;
  c.jobs.unskilled.unassigned = 50;
  c.jobs.unskilled.services -= 50;
  c.workers.skilled -= 40;
  c.workforce -= 40;
  workforceStage(g);
  assert.equal(c.jobs.skilled.administration, need.administration);
  assert.equal(need.services - c.jobs.skilled.health - c.jobs.skilled.teaching, 40, '20 left for 60 places');
  assert.equal(need.teaching - c.jobs.skilled.teaching, 20);
  assert.equal(c.jobs.skilled.services, services, 'nobody is taken from services');
  assert.equal(c.jobs.unskilled.administration + c.jobs.unskilled.health + c.jobs.unskilled.teaching, 0);
  // Teachers above their half count for the services: no more health workers than still needed.
  c.jobs.skilled.teaching = need.services - 5;
  c.jobs.skilled.health = 0;
  assert.deepEqual(newStaff(c, 1000, settings), { administration: 0, health: 5, teaching: 0 });
});

test('the efficiency is set in stage 3 and logged with its reason; without staff or placement it is 80%', () => {
  const g = newGame(1);
  const c = g.countries[0];
  const need = staffNeeded(c, settings).administration;
  c.jobs.skilled.services += need;
  c.jobs.skilled.administration = 0;
  workforceStage(g);
  near(c.budgetEfficiency, 0.8);
  const e = g.calcLog.entries.filter((x) => x.rule === 'budgetEfficiency');
  assert.equal(e.length, 1);
  assert.deepEqual([e[0].subject, e[0].inputs.administrators, e[0].inputs.needed], [c.data.id, 0, need]);
  for (const x of newGame(1, idleStart).countries) near(x.budgetEfficiency, 0.8);
});

test('unskilled workers cannot be government staff; skilled and experts can work in health', () => {
  const g = newGame(1, idleStart);
  const c = g.countries[0];
  const { orders } = workforceStage(g, (id) => (id === c.data.id ? skillKeys.map((level) => ({ level, from: 'unassigned', to: 'health', amount: 1 }) as const) : []));
  assert.deepEqual(orders.map((o) => o.done), [false, true, true]);
  assert.equal(allUnassigned(0).health, 0);
});

test('4 turns without education: staff retire, efficiency stays above 95%', () => {
  const g = newGame(1);
  for (let t = 0; t < 4; t++) nextTurn(g);
  for (const c of g.countries) assert.ok(c.budgetEfficiency > 0.95 && c.budgetEfficiency < 1, `${c.data.id} ${c.budgetEfficiency}`);
});
