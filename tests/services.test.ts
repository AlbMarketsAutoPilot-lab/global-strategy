// Services per person and infrastructure (Phase 6 step 5, sections 2 and 11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { settings } from '../src/game/settings.ts';
import { departmentKeys, type CountryState } from '../src/game/world-turn1.ts';
import { calculate, calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { geographyMultiplier, servicesStage, staffing, worldLandPerPerson } from '../src/game/services.ts';
import { nextTurn, stages } from '../src/game/turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;

test('the section 11 example: 547 million of infrastructure and 7.2 of services per person', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  c.people = { children: 2_500_000, workingAge: 6_500_000, elderly: 1_000_000 }; // 10 million people
  c.budgetEfficiency = 0.9;
  for (const k of ['skilled', 'expert'] as const) { c.jobs[k].services += c.jobs[k].health + c.jobs[k].teaching; c.jobs[k].health = 0; c.jobs[k].teaching = 0; }
  c.jobs.skilled.services -= 25_000;
  c.jobs.skilled.health = 25_000; // needed: 50,000
  c.jobs.expert.services -= 15_000;
  c.jobs.expert.teaching = 15_000;
  // Twice the world land per person: 0.75 + 0.25 × 2 = 1.25. Our land changes that average.
  let land = 0, all = 0;
  for (const x of g.countries) if (x !== c) { land += x.data.landKm2; all += people(x); }
  c.data = { ...c.data, landKm2: 2 * 1e7 * land / (all + 1e7) / (1 - 2 * 1e7 / (all + 1e7)) };
  assert.ok(Math.abs(geographyMultiplier(c, worldLandPerPerson(g), settings) - 1.25) < 1e-9);
  assert.equal(staffing(c, settings), 0.8);
  const set = (address: string, value: number) => ({ address: `spain.${address}`, value });
  calculate(g, { rule: 'test', section: 'test', subject: 'spain', inputs: {}, result: {},
    moves: [{ from: 'outside.economy.money', to: 'spain.money', amount: 200e6, reason: 'test' }],
    sets: [set('infrastructure', 500e6), set('budget.infrastructure', 100e6), set('budget.health', 60e6), set('budget.education', 40e6)] });
  const before = [snapshot(g), calcSnapshot(g)] as const;
  servicesStage(g);
  assert.equal(c.infrastructure, 547e6);
  assert.ok(Math.abs(c.servicesPerPerson - 7.2) < 1e-9);
  assert.equal(c.money, 0);
  const e = g.calcLog.entries.find((x) => x.rule === 'services' && x.subject === 'spain');
  assert.deepEqual([e?.result.lostToEfficiency, e?.result.lostToStaffing].map((v) => Math.round(v as number)), [10e6, 18e6]);
  assert.deepEqual(checkLedger(before[0], g), []);
  assert.deepEqual(checkCalcLog(before[1], g), []);
});

test('the geography multiplier goes from 0.75 to 2 with land per person; staffing is at most 1', () => {
  const g = newGame(1);
  const world = worldLandPerPerson(g);
  for (const c of g.countries) {
    const m = geographyMultiplier(c, world, settings);
    assert.ok(m >= 0.75 && m <= 2);
    assert.ok(Math.abs(m - Math.min(2, 0.75 + 0.25 * (c.data.landKm2 / people(c)) / world)) < 1e-12);
    assert.ok(staffing(c, settings) <= 1);
  }
  assert.equal(geographyMultiplier(get(g, 'russia'), world, settings), 2);
  assert.ok(geographyMultiplier(get(g, 'germany'), world, settings) < 1);
});

test('20 turns without orders: services and infrastructure follow the formulas, all the money of the three departments is spent once', (t) => {
  const g = newGame(1);
  let share = new Map<string, Record<string, number>>();
  let stock = new Map<string, number>();
  const run = { ...stages, taxesAndBudget: (s: GameState): void => {
    stages.taxesAndBudget(s);
    share = new Map(s.countries.map((c) => [c.data.id, { ...c.budget }]));
    stock = new Map(s.countries.map((c) => [c.data.id, c.infrastructure]));
  } };
  for (let i = 1; i <= 20; i++) {
    const from = g.ledger.moves.length;
    nextTurn(g, { stages: run });
    const spent = new Map<string, number>();
    for (let j = from; j < g.ledger.moves.length; j++) {
      const m = g.ledger.moves[j];
      if (m.department !== undefined) spent.set(`${m.from.split('.')[0]} ${m.department}`, (spent.get(`${m.from.split('.')[0]} ${m.department}`) ?? 0) + m.amount);
    }
    let land = 0, all = 0;
    for (const c of g.countries) { land += c.data.landKm2; all += people(c); }
    for (const c of g.countries) {
      const id = c.data.id;
      const had = share.get(id) as Record<string, number>;
      for (const k of departmentKeys) assert.equal(spent.get(`${id} ${k}`) ?? 0, k === 'economy' || k === 'science' ? 0 : k === 'diplomacy' || k === 'spying' ? spent.get(`${id} ${k}`) ?? 0 : had[k], `turn ${i} ${id} ${k}`);
      const staff = c.jobs.skilled.health + c.jobs.expert.health + c.jobs.skilled.teaching + c.jobs.expert.teaching;
      const services = (had.health + had.education) * c.budgetEfficiency * Math.min(1, staff / Math.ceil(people(c) / 200)) / people(c);
      assert.ok(Math.abs(c.servicesPerPerson - services) <= 1e-9 * services, `turn ${i} ${id}`);
      const cost = Math.min(2, 0.75 + 0.25 * (c.data.landKm2 / people(c)) / (land / all));
      const infrastructure = (stock.get(id) as number) * 0.95 + c.output.tourism * 0.05 + had.infrastructure * c.budgetEfficiency / cost;
      assert.ok(Math.abs(c.infrastructure - infrastructure) <= 3, `turn ${i} ${id}: ${c.infrastructure} ${infrastructure}`);
    }
  }
  const sum = (f: (c: CountryState) => number): number => g.countries.reduce((a, c) => a + f(c), 0);
  t.diagnostic(`turn 20, world average per person: services ${(sum((c) => c.servicesPerPerson * people(c)) / sum(people)).toFixed(0)}, infrastructure ${(sum((c) => c.infrastructure) / sum(people)).toFixed(0)}, GDP ${(sum((c) => c.gdp) / sum(people)).toFixed(0)}`);
});
