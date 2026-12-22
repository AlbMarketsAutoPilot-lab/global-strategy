import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emigrationCount, takeWeighted, migrationPlan, brainDrainWeights, type MigrationCountry } from '../src/game/population.ts';
import { settings } from '../src/game/settings.ts';

const w = (unskilled: number, skilled: number, expert: number) => ({ unskilled, skilled, expert });
const sum = (x: { unskilled: number; skilled: number; expert: number }) => x.unskilled + x.skilled + x.expert;

test('emigration = population × |H| ÷ 2,000 when H < 0, at most the working age', () => {
  assert.equal(settings.emigrationDivisor, 2000);
  assert.equal(emigrationCount(10_000_000, -10, 6_500_000), 50_000);
  assert.equal(emigrationCount(10_000_000, 0, 6_500_000), 0);
  assert.equal(emigrationCount(10_000_000, 30, 6_500_000), 0);
  assert.equal(emigrationCount(1_001, -1, 100), 1); // 0.5005 rounds to 1
  assert.equal(emigrationCount(10_000_000, -100, 100), 100);
});

test('brain drain: skilled and expert twice as likely to leave as their share', () => {
  // 890 / 100 / 10 workers; weights 890 / 200 / 20 of 1,110; 111 leavers → 89 / 20 / 2.
  const t = takeWeighted(w(890, 100, 10), 111, brainDrainWeights);
  assert.deepEqual(t, w(89, 20, 2));
});

test('brain drain never takes more than a level has, nor more than all workers', () => {
  assert.deepEqual(takeWeighted(w(10, 1, 1), 5, brainDrainWeights), w(3, 1, 1));
  assert.deepEqual(takeWeighted(w(3, 2, 1), 50, brainDrainWeights), w(3, 2, 1));
  assert.deepEqual(takeWeighted(w(0, 0, 0), 5, brainDrainWeights), w(0, 0, 0));
  for (let n = 0; n <= 20; n++) {
    const t = takeWeighted(w(7, 5, 3), n, brainDrainWeights);
    assert.equal(sum(t), Math.min(n, 15));
    assert.ok(t.unskilled <= 7 && t.skilled <= 5 && t.expert <= 3);
  }
});

const country = (id: string, population: number, happiness: number): MigrationCountry => ({
  id, population, happiness, workingAge: Math.round(population * 0.65),
  workers: w(Math.round(population * 0.65 * 0.7 * 0.89), Math.round(population * 0.65 * 0.7 * 0.1), Math.round(population * 0.65 * 0.7 * 0.01)),
});

test('hand-worked example: two senders, two receivers split by (H − 20) × population', () => {
  const plan = migrationPlan([
    country('AAA', 10_000_000, -10), // 50,000 leave
    country('BBB', 2_000_000, -5), //    5,000 leave
    country('CCC', 4_000_000, 40), //   weight 20 × 4M = 80M
    country('DDD', 1_000_000, 60), //   weight 40 × 1M = 40M
    country('EEE', 3_000_000, 20), //   H = 20 is not above +20: no immigrants
  ]);
  assert.equal(plan.noDestination, false);
  assert.deepEqual(plan.emigration.map((e) => [e.id, e.people]), [['AAA', 50_000], ['BBB', 5_000]]);
  assert.equal(sum(plan.emigration[0].workers), 35_000);
  assert.equal(sum(plan.emigration[1].workers), 3_500);
  assert.deepEqual(plan.immigration.map((i) => [i.id, i.people]), [['CCC', 36_667], ['DDD', 18_333]]);
});

test('world migration nets to 0: people and each level of workers', () => {
  const list: MigrationCountry[] = [];
  const hs = [-37, -3, 0, 12, 21, 55, -80, 99, 25, -1];
  for (let i = 0; i < hs.length; i++) list.push(country(`C${i}`, 123_457 * (i + 1) + i, hs[i]));
  const plan = migrationPlan(list);
  let out = 0, inn = 0;
  const outW = w(0, 0, 0), inW = w(0, 0, 0);
  for (const e of plan.emigration) { out += e.people; for (const k of ['unskilled', 'skilled', 'expert'] as const) outW[k] += e.workers[k]; }
  for (const i of plan.immigration) { inn += i.people; for (const k of ['unskilled', 'skilled', 'expert'] as const) inW[k] += i.workers[k]; }
  assert.ok(out > 0);
  assert.equal(out, inn);
  assert.deepEqual(outW, inW);
  for (const i of plan.immigration) assert.ok(sum(i.workers) <= i.people);
});

test('no country with H above +20: emigrants stay home (owner option 1a)', () => {
  assert.equal(settings.emigrantsWithNoDestination, 'stayHome');
  const plan = migrationPlan([country('AAA', 10_000_000, -10), country('BBB', 1_000_000, 20)]);
  assert.equal(plan.noDestination, true);
  assert.equal(plan.wouldBeEmigrants, 50_000);
  assert.equal(plan.worldEmigrants, 0);
  assert.deepEqual(plan.emigration, []);
  assert.deepEqual(plan.immigration, []);
});

test('nobody unhappy: no migration', () => {
  const plan = migrationPlan([country('AAA', 10_000_000, 0), country('BBB', 1_000_000, 50)]);
  assert.equal(plan.worldEmigrants, 0);
  assert.equal(plan.noDestination, false);
  assert.deepEqual(plan.immigration, []);
});

test('bad input is refused', () => {
  assert.throws(() => migrationPlan([{ ...country('AAA', 10, -1), population: 1.5 }]));
  assert.throws(() => migrationPlan([{ ...country('AAA', 10, -1), happiness: Number.NaN }]));
});

// Stage 4 with migration: tests give countries their own H (happiness is neutral, H = 0, until Phase 6).
const hOf = (id: string) => { let n = 0; for (const ch of id) n += ch.charCodeAt(0); return n % 3 === 0 ? -30 : n % 3 === 1 ? 50 : 0; };

async function playWithMigration(seed: number, turns: number, h: (id: string) => number = hOf) {
  const { newGame } = await import('../src/game/state.ts');
  const { nextTurn, stages } = await import('../src/game/turn.ts');
  const { populationStage, neutralInputs } = await import('../src/game/population.ts');
  const run = { ...stages, nationalDevelopment: (s: Parameters<typeof populationStage>[0]) => populationStage(s, (id) => ({ ...neutralInputs, happiness: h(id) })) };
  const g = newGame(seed);
  for (let t = 0; t < turns; t++) { nextTurn(g, { stages: run }); }
  return g;
}

test('20 turns with migration: world nets to 0, workforce follows working age, totals balance, every change logged', async () => {
  const { newGame } = await import('../src/game/state.ts');
  const { nextTurn, stages } = await import('../src/game/turn.ts');
  const { populationStage, neutralInputs, migrationAccount } = await import('../src/game/population.ts');
  const g = newGame(11);
  const run = { ...stages, nationalDevelopment: (s: typeof g) => populationStage(s, (id) => ({ ...neutralInputs, happiness: hOf(id) })) };
  let migrated = 0;
  for (let t = 0; t < 20; t++) {
    const turn = g.turn;
    nextTurn(g, { stages: run }); // fails if a change is not logged or the totals do not balance
    const entries = g.calcLog.entries.filter((e) => e.turn === turn);
    let out = 0, inn = 0;
    for (const e of entries) {
      if (e.rule === 'emigration') out += e.result.emigrants;
      if (e.rule === 'immigration') inn += e.result.immigrants;
    }
    assert.ok(out > 0, `turn ${turn}: someone emigrates`);
    assert.equal(out, inn, `turn ${turn}: world emigrants = world immigrants`);
    migrated += out;
    let wOut = 0, wIn = 0;
    for (const m of g.ledger.moves) if (m.turn === turn) {
      if (m.to === migrationAccount) wOut += m.amount;
      if (m.from === migrationAccount) wIn += m.amount;
      assert.ok(m.calcId !== undefined, 'every move belongs to a logged calculation');
    }
    assert.ok(wOut > 0);
    assert.equal(wOut, wIn, `turn ${turn}: migrating workers net to 0`);
    assert.equal(g.ledger.outside[migrationAccount] ?? 0, 0);
    for (const c of g.countries) {
      assert.equal(c.workforce, Math.round(c.people.workingAge * g.settings.workforceShare), `${c.data.id} turn ${turn}`);
      assert.equal(c.workers.unskilled + c.workers.skilled + c.workers.expert, c.workforce);
    }
  }
  assert.ok(migrated > 0);
});

test('migration: senders lose and receivers gain working age; H = 0 countries unchanged by migration', async () => {
  const { newGame } = await import('../src/game/state.ts');
  const { nextTurn, stages } = await import('../src/game/turn.ts');
  const { populationStage, neutralInputs } = await import('../src/game/population.ts');
  const g = newGame(3);
  const run = { ...stages, taxesAndBudget: () => {}, nationalDevelopment: (s: typeof g) => populationStage(s, (id) => ({ ...neutralInputs, happiness: hOf(id) })) };
  nextTurn(g, { stages: run });
  for (const c of g.countries) {
    const rules = g.calcLog.entries.filter((e) => e.subject === c.data.id).map((e) => e.rule);
    const h = hOf(c.data.id);
    if (h < 0) assert.deepEqual(rules, ['births', 'deaths', 'ageing', 'emigration', 'workforce', 'happiness']);
    else if (h === 0) assert.deepEqual(rules, ['births', 'deaths', 'ageing', 'workforce', 'happiness']);
    else assert.ok(rules.join() === 'births,deaths,ageing,immigration,workforce,happiness' || rules.join() === 'births,deaths,ageing,workforce,happiness');
  }
});

test('no country above +20: emigrants stay home, logged, nothing moves', async () => {
  const g = await playWithMigration(5, 1, (id) => (hOf(id) < 0 ? -30 : 10));
  const em = g.calcLog.entries.filter((e) => e.rule === 'emigration');
  assert.ok(em.length > 0);
  for (const e of em) { assert.equal(e.result.emigrants, 0); assert.equal(e.result.noDestinationStayHome, 1); }
  assert.equal(g.calcLog.entries.filter((e) => e.rule === 'immigration').length, 0);
  assert.ok(!g.ledger.moves.some((m) => m.reason === 'emigration' || m.reason === 'immigration'));
});

test('same seed, same migration result', async () => {
  const a = await playWithMigration(9, 20);
  const b = await playWithMigration(9, 20);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
});
