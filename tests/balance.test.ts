// Quality of life, the border policy, the cost of fast immigration and the fair score (Phase 12 step 5e-4, sections 8, 13 and 54), against
// formulas written separately here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';
import { borderStage, type BorderPolicy } from '../src/game/borders.ts';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { boostsOf } from '../src/game/effects.ts';
import { totalBoost } from '../src/game/formula.ts';
import { publicData } from '../src/game/knowledge.ts';
import { checkLedger, economicSectorKeys, snapshot } from '../src/game/ledger.ts';
import { arrivalPoints, migrationPlan, populationStage, lastTurnInputs, shareWithLimits, type MigrationCountry } from '../src/game/population.ts';
import { qualityStage } from '../src/game/quality.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { ranking } from '../src/game/score.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import { systemKeys, type CountryState } from '../src/game/world-turn1.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const peopleOf = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
/** The rule of section 8, written with logarithms instead of a power. */
const factorFor = (n: number): number => Math.round(1e4 * Math.min(1.5, Math.exp(0.1 * (Math.log(57_842_090) - Math.log(n))))) / 1e4;
const near = (a: number, b: number, what: string, room = 1e-9): void => assert.ok(Math.abs(a - b) <= room * Math.max(1, Math.abs(b)), `${what}: ${a} instead of ${b}`);

test('quality of life: the start values, and only the sectors that people make', () => {
  const g = newGame(testSeed);
  for (const c of g.countries) assert.equal(c.qualityOfLife, factorFor(peopleOf(c)), c.data.id);
  assert.equal(get(g, 'iceland').qualityOfLife, 1.5);
  assert.ok(Math.abs(get(g, 'india').qualityOfLife - 0.72) < 0.01);
  // The average country of the world on turn 1 stands at 1.
  near(g.countries.reduce((n, c) => n + peopleOf(c), 0) / g.countries.length, settings.qualityOfLife.averagePeople, 'average', 1e-6);
  const c = get(g, 'iceland');
  for (const k of economicSectorKeys) near(totalBoost(boostsOf(c, g.settings, k), g.settings), k === 'agriculture' || k === 'mining' || k === 'energy' ? 1 : 1.5, k);
});

test('quality of life: once a year from the people at its start, logged only when it changes', () => {
  const g = newGame(testSeed);
  const before = calcSnapshot(g);
  qualityStage(g);
  assert.equal(g.calcLog.entries.length, 0);
  get(g, 'iceland').people.children += 5_000_000;
  before.values['iceland.people.children'] += 5_000_000;
  qualityStage(g);
  assert.deepEqual(g.calcLog.entries.map((e) => [e.rule, e.subject]), [['qualityOfLife', 'iceland']]);
  assert.equal(get(g, 'iceland').qualityOfLife, factorFor(peopleOf(get(g, 'iceland'))));
  assert.deepEqual(checkCalcLog(before, g), []);
});

test('shared with limits: who does not fit goes to the others in proportion', () => {
  assert.deepEqual(shareWithLimits(100, [1, 1], [1_000, 1_000]), [50, 50]);
  assert.deepEqual(shareWithLimits(100, [1, 1], [10, 1_000]), [10, 90]);
  // 60/30/10 → the first stops at 20, the other 80 are split 3 : 1 → 60/20, the second stops at 50, the third takes 30.
  assert.deepEqual(shareWithLimits(100, [6, 3, 1], [20, 50, 1_000]), [20, 50, 30]);
  assert.deepEqual(shareWithLimits(100, [6, 3, 1], [20, 30, 10]), [20, 30, 10]);
  assert.deepEqual(shareWithLimits(0, [1, 2], [5, 5]), [0, 0]);
  assert.deepEqual(shareWithLimits(10, [0, 2], [50, 50]), [0, 10]);
  assert.deepEqual(shareWithLimits(10, [1, 2], [0, 4]), [0, 4]);
});

const country = (id: string, population: number, happiness: number, closed = false): MigrationCountry => ({ id, population, happiness, closed, workingAge: population * 0.65,
  workers: { unskilled: population * 0.4, skilled: population * 0.04, expert: population * 0.01 } });

test('at most 3% a year; the rest goes to the other receivers, and who finds no place stays home', () => {
  const some = migrationPlan([country('A', 10_000_000, -10), country('B', 100_000, 60), country('C', 4_000_000, 21)]);
  assert.deepEqual(some.immigration.map((x) => [x.id, x.people]), [['B', 3_000], ['C', 47_000]]);
  assert.equal(some.emigration[0].stayHome, 0);
  const full = migrationPlan([country('A', 10_000_000, -10), country('D', 5_000_000, -10), country('B', 100_000, 60), country('C', 1_000_000, 21)]);
  assert.deepEqual(full.immigration.map((x) => x.people), [3_000, 30_000]);
  assert.deepEqual(full.emigration.map((x) => [x.people, x.stayHome]), [[22_000, 28_000], [11_000, 14_000]]);
  for (const k of ['unskilled', 'skilled', 'expert'] as const) assert.ok(Math.abs(full.immigration[0].workers[k] * 11 - (full.immigration[0].workers[k] + full.immigration[1].workers[k])) <= 11, `B takes 1 of 11 ${k} workers`);
  for (const k of ['unskilled', 'skilled', 'expert'] as const) assert.equal(full.immigration.reduce((n, x) => n + x.workers[k], 0), full.emigration.reduce((n, x) => n + x.workers[k], 0), k);
});

test('closed doors take nobody in, and their people may still leave', () => {
  const p = migrationPlan([country('A', 10_000_000, -10, true), country('B', 5_000_000, 60, true), country('C', 4_000_000, 21)]);
  assert.deepEqual(p.emigration.map((x) => x.people), [50_000]);
  assert.deepEqual(p.immigration.map((x) => [x.id, x.people]), [['C', 50_000]]);
  assert.equal(p.closedDoors, 1);
  const none = migrationPlan([country('A', 10_000_000, -10), country('B', 5_000_000, 60, true)]);
  assert.equal(none.noDestination, true);
  assert.equal(none.worldEmigrants, 0);
});

test('fast immigration: 5 points for each percent above 1%', () => {
  assert.equal(arrivalPoints(0, settings), 0);
  assert.equal(arrivalPoints(0.01, settings), 0);
  near(arrivalPoints(0.015, settings), 2.5, '1.5%');
  near(arrivalPoints(0.03, settings), 10, '3%');
});

test('border orders: stand until changed, count in the same turn, and an unknown one is refused', () => {
  const g = newGame(testSeed);
  const before = calcSnapshot(g);
  const orders: Record<string, BorderPolicy> = { iceland: 'closed', portugal: 'half' as BorderPolicy, france: 'open' };
  const out = borderStage(g, (id) => orders[id] ?? null);
  assert.deepEqual(out.map((x) => [x.countryId, x.refusal === '']).sort(), [['france', true], ['iceland', true], ['portugal', false]]);
  assert.equal(get(g, 'portugal').bordersClosed, 0);
  assert.equal(get(g, 'iceland').bordersClosed, 1);
  assert.equal(publicData(g, 'iceland').bordersClosed, true);
  assert.equal(publicData(g, 'france').bordersClosed, false);
  borderStage(g);
  assert.equal(get(g, 'iceland').bordersClosed, 1);
  get(g, 'france').happiness = -20;
  get(g, 'iceland').happiness = 80;
  before.values['france.happiness'] = -20;
  before.values['iceland.happiness'] = 80;
  g.turn = 1;
  populationStage(g, lastTurnInputs(g));
  assert.equal(g.calcLog.entries.find((e) => e.rule === 'emigration' && e.subject === 'france')?.result.noDestinationStayHome, 1);
  assert.equal(g.calcLog.entries.some((e) => e.rule === 'immigration'), false);
  borderStage(g, (id) => (id === 'iceland' ? 'open' : null));
  assert.equal(get(g, 'iceland').bordersClosed, 0);
  assert.deepEqual(checkCalcLog(before, g), []);
});

test('fair score: four parts from 0 to 100, half of the economy per person', () => {
  const g = playedGame(testSeed, false);
  g.play();
  g.play();
  get(g.state, 'india').happiness = -5;
  g.state.relations['france|spain'] = 50;
  g.state.relations['france|italy'] = 80;
  g.state.relations['france|germany'] = 49.9;
  const list = ranking(g.state);
  const all = g.state.countries;
  const best = (f: (c: CountryState) => number): number => all.reduce((n, c) => Math.max(n, f(c)), 0);
  const part = (f: (c: CountryState) => number, c: CountryState): number => (best(f) === 0 ? 0 : 100 * Math.max(0, f(c)) / best(f));
  const strong = (c: CountryState): number => ({ france: 2, spain: 1, italy: 1 })[c.data.id as 'france'] ?? 0;
  for (const c of all) {
    const x = list.find((r) => r.id === c.data.id) as (typeof list)[number];
    const want = [(part((y) => y.gdp, c) + part((y) => y.gdp / peopleOf(y), c)) / 2, part((y) => y.science, c), part((y) => y.happiness, c), part(strong, c)];
    [x.parts.economy, x.parts.science, x.parts.happiness, x.parts.relations].forEach((n, i) => near(n, want[i], `${c.data.id} ${i}`));
    near(x.score, want.reduce((a, b) => a + b) / 4, c.data.id);
  }
  assert.deepEqual(list.map((x) => x.place), all.map((_, i) => i + 1));
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].score >= list[i].score);
  assert.equal(list.find((x) => x.id === 'india')?.parts.happiness, 0);
});

test('14 turns with much migration and changing borders, against a model written separately', () => {
  // More people leave than in the real game, so that limits, full countries and closed doors all happen.
  const s = structuredClone(settings) as { -readonly [K in keyof Settings]: Settings[K] };
  (s as { emigrationDivisor: number }).emigrationDivisor = 150;
  const ids = newGame(testSeed).countries.map((c) => c.data.id);
  const wish = (turn: number, id: string): BorderPolicy | null => {
    const i = ids.indexOf(id);
    return i % 5 !== 0 || turn % 4 !== i % 4 ? null : turn % 8 < 4 ? 'closed' : 'open';
  };
  const own: TestOrders = {
    rules: (g) => (id) => (g.turn === 1 ? { taxRate: Math.floor(ids.indexOf(id) / 6) % 2 === 0 ? s.systems[systemKeys[ids.indexOf(id) % 6]].highestTaxRate : 0.05 } : {}),
    borders: (g) => (id) => wish(g.turn, id),
    repay: () => () => null,
    orders: () => () => null,
  };
  const game = playedGame(testSeed, true, 2, own, { settings: s as Settings, systems: Object.fromEntries(ids.map((id, i) => [id, systemKeys[i % 6]])) });
  const g = game.state;
  const doors = new Map(ids.map((id) => [id, false]));
  const seen = { atLimit: 0, stayedHome: 0, closedDoors: 0, points: 0 };
  let reports = 0;
  for (let turn = 1; turn <= 14; turn++) {
    // These two decide who moves this turn: people at the start and last turn's happiness.
    const start = g.countries.map((c) => ({ id: c.data.id, n: peopleOf(c), working: c.people.workingAge, h: g.turn === 1 ? 0 : c.happiness }));
    const before = { calc: calcSnapshot(g), money: snapshot(g) };
    for (const id of ids) { const w = wish(turn, id); if (w !== null) doors.set(id, w === 'closed'); }
    game.play();
    assert.deepEqual(checkCalcLog(before.calc, g), []);
    assert.deepEqual(checkLedger(before.money, g), []);
    const log = g.calcLog.entries.filter((e) => e.turn === turn);
    const of = (rule: string, id: string) => log.find((e) => e.rule === rule && e.subject === id);
    const would = new Map(start.filter((x) => x.h < 0).map((x) => [x.id, Math.min(Math.round((x.n * -x.h) / 150), x.working)]));
    const wanted = [...would.values()].reduce((a, b) => a + b, 0);
    const taking = start.filter((x) => x.h > 20 && !doors.get(x.id));
    const room = taking.reduce((n, x) => n + Math.floor(0.03 * x.n), 0);
    const moved = taking.length === 0 ? 0 : Math.min(wanted, room);
    // Filling all receivers at the same speed until they are full: the level is found by halving.
    let [low, high] = [0, 1];
    const at = (level: number): number => taking.reduce((n, x) => n + Math.min(Math.floor(0.03 * x.n), level * (x.h - 20) * x.n), 0);
    if (moved > 0 && moved < room) { while (at(high) < moved) high *= 2; for (let i = 0; i < 200; i++) { const mid = (low + high) / 2; if (at(mid) < moved) low = mid; else high = mid; } }
    let arrivedAll = 0;
    for (const x of start) {
      const c = get(g, x.id);
      assert.equal(c.qualityOfLife, factorFor(x.n), `${x.id} quality in year ${turn}`);
      assert.equal(c.bordersClosed, doors.get(x.id) ? 1 : 0, x.id);
      const arrived = of('immigration', x.id)?.result.immigrants ?? 0;
      arrivedAll += arrived;
      const limit = Math.floor(0.03 * x.n);
      const share = !taking.some((t) => t.id === x.id) || moved === 0 ? 0 : moved === room ? limit : Math.min(limit, high * (x.h - 20) * x.n);
      assert.ok(Math.abs(arrived - share) <= 3, `${x.id} year ${turn}: ${arrived} arrived instead of ${share}`);
      assert.ok(arrived <= limit);
      if (arrived > 0 && arrived === limit) seen.atLimit++;
      if (doors.get(x.id) && x.h > 20 && wanted > 0) seen.closedDoors++;
      const left = of('emigration', x.id);
      const all = would.get(x.id) ?? 0;
      if (all > 0) {
        assert.equal((left?.result.emigrants ?? 0) + (left?.result.stayHome ?? 0), all, x.id);
        assert.ok(Math.abs((left?.result.emigrants ?? 0) - (all * moved) / wanted) <= 1, `${x.id} left`);
        if ((left?.result.stayHome ?? 0) > 0) seen.stayedHome++;
      } else assert.equal(left, undefined);
      // Happiness: what the logged total holds without the new parts, plus these.
      const mood = of('happiness', x.id);
      assert.ok(mood);
      const cost = 5 * Math.max(0, (100 * arrived) / x.n - 1);
      near(mood.inputs.immigration ?? 0, cost, `${x.id} immigration`);
      near(mood.inputs.qualityOfLife ?? 0, 10 * (factorFor(x.n) - 1), `${x.id} quality`);
      const i = mood.inputs;
      const free = { marketDemocracy: 15, socialDemocracy: 15, singlePartyState: 5, militaryRule: 5, autocracy: 10, aiTechnocracy: 5 }[c.system];
      const parts = [[20, i.food], [15, i.income], [15, i.jobs], [10, i.taxes], [10, i.services], [10, i.infrastructure], [10, i.security], [5, i.culture], [free, i.freedom]];
      const plain = parts.reduce((n, [w, v]) => n + w * v, 0) / (95 + free) + (i.wellbeing ?? 0) - (i.warWeariness ?? 0);
      near(mood.result.uncapped, Math.max(-100, Math.min(100, plain + 10 * (factorFor(x.n) - 1) - cost)), `${x.id} happiness`);
      if (cost > 0) seen.points++;
      // A report reads the whole log, so only some countries a year.
      if ((ids.indexOf(x.id) + turn) % 20 !== 0 && (cost === 0 || reports++ > 40)) continue;
      const r = yearlyReport(g, turn, x.id);
      assert.deepEqual([r.migration.arrived, r.migration.left, r.migration.noPlace, r.migration.closed], [arrived, left?.result.emigrants ?? 0, left?.result.stayHome ?? 0, doors.get(x.id)]);
      near(r.migration.points, cost, 'report');
      near(r.quality.factor, factorFor(x.n), 'report');
      if (cost > 0) assert.match(reportText(r).join('\n'), /people arrived, .*happiness this year/);
    }
    assert.equal(arrivedAll, moved, `year ${turn}`);
  }
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 0, `never happened: ${k}`);
});
