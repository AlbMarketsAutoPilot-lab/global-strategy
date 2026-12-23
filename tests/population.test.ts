import { test } from 'node:test';
import assert from 'node:assert/strict';
import { populationChange, workforceChange, takeInProportion, neutralInputs, happinessFactor, foodFactor, healthFactor, famineFactor } from '../src/game/population.ts';

test('section 8 example table: 10 million people, H = 40, enough food, health level 0, 20,000 immigrants', () => {
  const start = { children: 2_500_000, workingAge: 6_500_000, elderly: 1_000_000 };
  const r = populationChange(start, { ...neutralInputs, happiness: 40 });
  assert.equal(r.births, 185_900);
  assert.deepEqual(r.deaths, { children: 12_500, workingAge: 19_500, elderly: 60_000 });
  assert.equal(r.agedToWorkingAge, 166_667);
  assert.equal(r.agedToElderly, 144_444);
  // Immigration is Phase 3 step 3; the example's +20,000 working age is added here by hand.
  const end = { ...r.end, workingAge: r.end.workingAge + 20_000 };
  assert.deepEqual(end, { children: 2_506_733, workingAge: 6_522_723, elderly: 1_084_444 });
  assert.equal(end.children + end.workingAge + end.elderly, 10_113_900);
});

test('neutral inputs: births are 2.6% of working age, base death rates apply', () => {
  const r = populationChange({ children: 2_500_000, workingAge: 6_500_000, elderly: 1_000_000 }, neutralInputs);
  assert.equal(r.births, 169_000);
  assert.deepEqual(r.deaths, { children: 12_500, workingAge: 19_500, elderly: 60_000 });
});

test('factors follow section 8', () => {
  assert.equal(happinessFactor(20), 1);
  assert.equal(happinessFactor(-50), 1);
  assert.equal(happinessFactor(60), 1.2);
  assert.equal(foodFactor(1.5), 1);
  assert.equal(foodFactor(0.8), 0.8);
  assert.equal(healthFactor(10), 0.5);
  assert.equal(famineFactor(0.25), 1.5);
});

test('Medicine lowers all deaths, Public health those of children, Longevity those of the elderly; levels on the same deaths are added', () => {
  const start = { children: 2_500_000, workingAge: 6_500_000, elderly: 1_000_000 };
  const deaths = (levels: Partial<typeof neutralInputs>) => populationChange(start, { ...neutralInputs, ...levels }).deaths;
  assert.deepEqual(deaths({ medicine: 10 }), { children: 6_250, workingAge: 9_750, elderly: 30_000 });
  assert.deepEqual(deaths({ publicHealth: 10 }), { children: 6_250, workingAge: 19_500, elderly: 60_000 });
  assert.deepEqual(deaths({ longevity: 10 }), { children: 12_500, workingAge: 19_500, elderly: 30_000 });
  // 1 + (5 + 10) ÷ 10 = 2.5 for children, 1.5 for the working age, 1 + (5 + 20) ÷ 10 = 3.5 for the elderly.
  assert.deepEqual(deaths({ medicine: 5, publicHealth: 10, longevity: 20 }), { children: 5_000, workingAge: 13_000, elderly: 17_143 });
  assert.deepEqual(deaths({ medicine: 10, foodShortageShare: 0.5 }), { children: 12_500, workingAge: 19_500, elderly: 60_000 }); // famine × 2
  assert.throws(() => deaths({ medicine: NaN }), /finite/);
});

test('each Longevity level is one more working year', () => {
  const aged = (longevity: number) => populationChange({ children: 0, workingAge: 45_000_000, elderly: 0 }, { ...neutralInputs, longevity }).agedToElderly;
  assert.deepEqual([0, 5, 20].map(aged), [1_000_000, 900_000, Math.round(45_000_000 / 65)]);
});

test('the game uses the levels of each country, in the turn they are reached', async () => {
  const { newGame } = await import('../src/game/state.ts');
  const { nextTurn } = await import('../src/game/turn.ts');
  const g = newGame(1);
  const spain = g.countries.find((c) => c.data.id === 'spain') as (typeof g.countries)[number];
  const start = { ...spain.people };
  spain.research.level = { medicine: 2, publicHealth: 3, longevity: 4 };
  nextTurn(g);
  assert.deepEqual(spain.people, populationChange(start, { ...neutralInputs, medicine: 2, publicHealth: 3, longevity: 4 }).end);
  const log = (rule: string) => g.calcLog.entries.find((e) => e.rule === rule && e.subject === 'spain')?.inputs as Record<string, number>;
  assert.deepEqual([log('deaths').healthChildren, log('deaths').healthWorkingAge, log('deaths').healthElderly], [1 / 1.5, 1 / 1.2, 1 / 1.6]);
  assert.ok(Math.abs(log('ageing').shareToElderly - 1 / 49) < 1e-15);
});

test('people are rounded to the nearest whole person and nobody is lost', () => {
  const start = { children: 7, workingAge: 100, elderly: 3 };
  const r = populationChange(start, neutralInputs);
  assert.equal(r.births, 3); // 2.6 → 3
  assert.equal(r.agedToElderly, 2); // 2.22 → 2
  const total = (p: typeof start) => p.children + p.workingAge + p.elderly;
  const deaths = r.deaths.children + r.deaths.workingAge + r.deaths.elderly;
  assert.equal(total(r.end), total(start) + r.births - deaths);
});

test('bad input is refused', () => {
  assert.throws(() => populationChange({ children: 1.5, workingAge: 0, elderly: 0 }, neutralInputs), /whole number/);
  assert.throws(() => populationChange({ children: 0, workingAge: 0, elderly: 0 }, { ...neutralInputs, happiness: NaN }), /finite/);
});

test('one turn: the taxes and department budgets, eleven logged calculations per country in stage 4, diplomacy, spying, the metal purchases, the stocks, GDP and private investment in stage 9, every change explained, same seed same result', async () => {
  const { newGame } = await import('../src/game/state.ts');
  const { nextTurn } = await import('../src/game/turn.ts');
  const { yearlyReport } = await import('../src/game/report.ts');
  const play = () => { const g = newGame(42); for (let i = 0; i < 20; i++) nextTurn(g); return g; };
  const a = play();
  const b = play();
  assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
  const g0 = newGame(42);
  const c0 = g0.countries[0];
  const start = { ...c0.people };
  const startWorkers = { ...c0.workers };
  nextTurn(g0); // nextTurn itself fails if any change is not logged or the totals do not balance
  const entries = g0.calcLog.entries.filter((e) => e.subject === c0.data.id);
  assert.deepEqual(entries.map((e) => e.rule), ['taxes', 'departmentBudget', 'defaultEnrolment', 'extraction', 'resourceUse', 'foodGrown', 'resourceUse', 'researchMetals', 'production', 'homeFood', 'births', 'deaths', 'ageing', 'workforce', 'diplomacyPayment', 'spyingPayment', 'metalPurchase', 'metalPurchase', 'metalPurchase', 'stockCarryOver', 'gdp', 'infrastructure', 'services', 'privateInvestment', 'happiness']);
  const r = populationChange(start, neutralInputs);
  assert.deepEqual(c0.people, r.end);
  assert.deepEqual(c0.workers, workforceChange(startWorkers, r).end);
  const shared = g0.calcLog.entries.filter((e) => !['foodTrade', 'foodSupply', 'stockCarryOver', 'relation'].includes(e.rule));
  assert.equal(shared.length, g0.countries.length * 24 + 1); // + the world prices
  // Every worker move is made by the workforce calculation and goes through outside.population.workers.
  const wf = entries[13];
  assert.ok(wf.moveIds.length > 0);
  for (const m of g0.ledger.moves) {
    if (m.kind === 'farmlandHa' || m.kind === 'waterKm3') {
      const back = m.reason === 'surplus not stored'; // unused at the end of the turn (Phase 4 step 4)
      if (m.reason === 'agriculture') assert.equal(m.to, `outside.use.${m.kind}`);
      else assert.equal(back ? m.to : m.from, `outside.nature.${m.kind}`);
      assert.match(back || m.reason === 'agriculture' ? m.from : m.to, /\.stocks\./);
      continue;
    }
    if (m.kind === 'food' || m.kind === 'money' || m.to.endsWith('.students') || m.reason === 'expert-course teachers') continue; // food, budget and education tests
    assert.equal(m.kind, 'workers');
    assert.ok(m.from === 'outside.population.workers' || m.to === 'outside.population.workers');
    assert.ok(m.calcId !== undefined);
    if (m.from === 'outside.population.workers') assert.match(m.to, /\.workers\.unskilled\.unassigned$/, 'new workers join as unskilled and unassigned');
  }
  const report = yearlyReport(g0, 1, c0.data.id);
  assert.ok(report.significant.length >= 3, 'children, working age and elderly each explained');
});

test('20 turns: each country workforce = round(working age × workforceShare) after each turn', async () => {
  const { newGame } = await import('../src/game/state.ts');
  const { nextTurn } = await import('../src/game/turn.ts');
  const g = newGame(7);
  for (let t = 0; t <= 20; t++) {
    for (const c of g.countries) {
      assert.equal(c.workforce, Math.round(c.people.workingAge * g.settings.workforceShare), `${c.data.id} turn ${g.turn}`);
      assert.equal(c.workers.unskilled + c.workers.skilled + c.workers.expert, c.workforce);
    }
    if (t < 20) nextTurn(g);
  }
});

test('workforce follows working age: deaths and retirement leave in proportion, new workers join as unskilled', () => {
  // 10 million people, neutral inputs; workforce 4,550,000 = 6,500,000 × 70%, split 89/10/1.
  const r = populationChange({ children: 2_500_000, workingAge: 6_500_000, elderly: 1_000_000 }, neutralInputs);
  const start = { unskilled: 4_049_500, skilled: 455_000, expert: 45_500 };
  const w = workforceChange(start, r);
  // End working age 6,502,723 × 70% = 4,551,906.1 → 4,551,906.
  assert.equal(r.end.workingAge, 6_502_723);
  assert.equal(w.target, 4_551_906);
  // Deaths 19,500 × 70% = 13,650; retirement 144,444 × 70% = 101,110.8 → 101,111.
  assert.deepEqual(w.deaths, { unskilled: 12_149, skilled: 1_365, expert: 136 }); // 13,650 split 89/10/1 (largest remainder)
  assert.equal(w.deaths.unskilled + w.deaths.skilled + w.deaths.expert, 13_650);
  assert.equal(w.retirement.unskilled + w.retirement.skilled + w.retirement.expert, 101_111);
  assert.deepEqual(w.rounding, { unskilled: 0, skilled: 0, expert: 0 });
  // New workers = 4,551,906 − (4,550,000 − 13,650 − 101,111) = 116,667, all unskilled.
  assert.equal(w.newWorkers, 116_667);
  assert.equal(w.end.skilled, start.skilled - w.deaths.skilled - w.retirement.skilled);
  assert.equal(w.end.expert, start.expert - w.deaths.expert - w.retirement.expert);
  assert.equal(w.end.unskilled + w.end.skilled + w.end.expert, w.target);
});

test('rounding above the target: the extra leave in proportion, nobody joins', () => {
  const change = { births: 0, deaths: { children: 0, workingAge: 0, elderly: 0 }, agedToWorkingAge: 0, agedToElderly: 0,
    end: { children: 0, workingAge: 10, elderly: 0 } };
  const w = workforceChange({ unskilled: 8, skilled: 1, expert: 1 }, change); // target round(7) = 7
  assert.equal(w.target, 7);
  assert.equal(w.rounding.unskilled + w.rounding.skilled + w.rounding.expert, 3);
  assert.equal(w.newWorkers, 0);
  assert.equal(w.end.unskilled + w.end.skilled + w.end.expert, 7);
});

test('taking in proportion never takes more than a level has, nor more than all workers', () => {
  assert.deepEqual(takeInProportion({ unskilled: 5, skilled: 0, expert: 1 }, 6), { unskilled: 5, skilled: 0, expert: 1 });
  assert.deepEqual(takeInProportion({ unskilled: 5, skilled: 0, expert: 1 }, 99), { unskilled: 5, skilled: 0, expert: 1 });
  assert.deepEqual(takeInProportion({ unskilled: 0, skilled: 0, expert: 0 }, 3), { unskilled: 0, skilled: 0, expert: 0 });
});
