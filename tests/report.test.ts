import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/state.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calculate } from '../src/game/calclog.ts';
import { nextTurn, stageNames, stages, type StageName, type Stage } from '../src/game/turn.ts';
import { priceStage } from '../src/game/prices.ts';
import { yearlyReport, countryAddresses, reportText } from '../src/game/report.ts';
import type { GameState } from '../src/game/state.ts';

function setThreshold(g: GameState, t: number): void {
  g.settings = { ...g.settings, significantChange: t } as unknown as Settings;
}

/** Plays one turn whose national-development stage runs the given function, without taxes; of the yearly results only
 *  the prices, so that only the function changes a country. */
function playTurn(g: GameState, f: Stage): void {
  const s = { ...stages } as Record<StageName, Stage>;
  s.nationalDevelopment = f;
  s.taxesAndBudget = () => {};
  s.annualResults = priceStage;
  nextTurn(g, { stages: s });
}

test('default threshold is 0 (every change shown)', () => {
  assert.equal(settings.significantChange, 0);
  assert.equal(newGame(1).settings.significantChange, 0);
});

test('a turn with no changes gives an empty report', () => {
  const g = newGame(1);
  const empty = Object.fromEntries(stageNames.map((n) => [n, () => {}])) as unknown as Record<StageName, Stage>;
  nextTurn(g, { stages: empty });
  const id = g.countries[0].data.id;
  const r = yearlyReport(g, 1, id);
  assert.deepEqual(r, { turn: 1, countryId: id, threshold: 0, significant: [], smallerChanges: 0, spying: { reports: [], caughtBy: [], caught: [], stolen: [], stirred: [], unrest: 0 },
    army: { levels: {}, power: {}, built: {}, disbanded: {}, upkeepDue: 0, upkeepPaid: 0, paid: 0, lost: 0, soldiers: 0, soldiersNeeded: 0, used: {}, bought: {}, missing: {}, materialsCost: 0, shortOf: '' },
    wars: [], defeat: { against: [], years: 0 }, lessons: [], peaces: [], vassalage: { surplus: [], protector: '', fee: null, vassals: [], ended: [] }, conquests: [], loans: [], regions: { list: [], points: 0, penalty: { points: 0, permanent: 0, left: 0 } }, uprisings: [], warOrder: { plan: null, refused: '', bombersWithMissiles: 0, missilesCost: 0 }, weariness: { years: 0, points: 0 },
    quality: { factor: g.countries[0].qualityOfLife, points: 0 }, migration: { arrived: 0, share: 0, points: 0, left: 0, noPlace: 0, closed: false, refused: '' }, supplies: null, oilForAttack: { bought: 0, missing: 0 },
    satellites: { now: 0, goal: 0, built: 0, unpaid: 0, upkeep: 0, paid: 0, forNextYear: 0, shortOf: '', used: 0, lost: 0, destroyed: 0, shares: [], sold: 0, bought: 0, ended: [] },
    civilSatellites: { now: 0, goal: 0, built: 0, unpaid: 0, upkeep: 0, paid: 0, forNextYear: 0, shortOf: '', shares: [], sold: 0, bought: 0, ended: [], helped: 0 },
    atomicBombs: { now: 0, goal: 0, built: 0, unpaid: 0, upkeep: 0, paid: 0, forNextYear: 0, shortOf: '', retaliation: 0, strikes: [], hits: [], penalty: { relation: 0, happiness: 0, relationLeft: 0, happinessLeft: 0 }, harvest: 1, embargo: 0, uraniumBan: false } });
  assert.deepEqual(yearlyReport(g, 2, id).significant, []); // the current turn, not played yet
});

test('each change points to its calculations, and start + reasons = end', () => {
  const g = newGame(2);
  const a = g.countries[0];
  const b = g.countries[1];
  const A = a.data.id;
  const B = b.data.id;
  const kids0 = a.people.children;
  a.jobs.skilled.services -= 10; // spare administrators, so that more children do not change the budget efficiency
  a.jobs.skilled.administration += 10;
  a.budget.economy = 50;
  playTurn(g, (s) => {
    calculate(s, { rule: 'production', section: '7', subject: A, inputs: { workers: 10 }, result: { output: 300 },
      moves: [{ from: 'outside.economy.money', to: `${A}.money`, amount: 300 }], sets: [{ address: `${A}.people.children`, value: kids0 + 300 }] });
    calculate(s, { rule: 'trade', section: '22', subject: A, inputs: { price: 5 }, result: { paid: 50 },
      moves: [{ from: `${A}.money`, to: `${B}.money`, amount: 50, department: 'economy' }] });
  });
  playTurn(g, (s) => {
    calculate(s, { rule: 'production', section: '7', subject: A, inputs: { workers: 10 }, result: { output: 100 },
      moves: [{ from: 'outside.economy.money', to: `${A}.money`, amount: 100 }] });
  });

  const r1 = yearlyReport(g, 1, A);
  assert.equal(r1.significant.length, 3);
  const paid = r1.significant[2]; // what the department that paid may still spend
  assert.deepEqual([paid.address, paid.start, paid.end, paid.reasons.map((x) => x.rule)], [`${A}.budget.economy`, 50, 0, ['trade']]);
  const money = r1.significant[0];
  assert.equal(money.address, `${A}.money`);
  assert.deepEqual([money.start, money.end, money.change, money.share], [0, 250, 250, null]);
  assert.deepEqual(money.reasons.map((x) => [x.calcId, x.rule, x.section, x.amount]), [[1, 'production', '7', 300], [2, 'trade', '22', -50]]);
  assert.deepEqual(money.reasons[0].inputs, { workers: 10 });
  assert.deepEqual(money.reasons[0].result, { output: 300 });
  const kids = r1.significant[1];
  assert.equal(kids.address, `${A}.people.children`);
  assert.deepEqual([kids.start, kids.end, kids.change], [kids0, kids0 + 300, 300]);
  assert.equal(kids.share, 300 / kids0);
  assert.deepEqual(kids.reasons.map((x) => [x.calcId, x.amount]), [[1, 300]]);

  const rB = yearlyReport(g, 1, B);
  assert.deepEqual(rB.significant.map((l) => [l.address, l.start, l.end]), [[`${B}.money`, 0, 50]]);

  const r2 = yearlyReport(g, 2, A);
  assert.deepEqual(r2.significant.map((l) => [l.address, l.start, l.end, l.share]), [[`${A}.money`, 250, 350, 0.4]]);

  // For every country and turn: start + sum of reasons = end, and the end of a turn is the start of the next.
  for (const c of g.countries.slice(0, 3)) {
    for (const t of [1, 2]) {
      for (const l of yearlyReport(g, t, c.data.id).significant) {
        let sum = 0;
        for (const x of l.reasons) sum += x.amount;
        assert.equal(l.start + sum, l.end, `${l.address} turn ${t}`);
      }
    }
  }
  assert.equal(yearlyReport(g, 3, A).significant.length, 0);
  assert.equal(a.money, 350);
});

test('the threshold sorts changes into significant and smaller', () => {
  const g = newGame(3);
  const A = g.countries[0].data.id;
  const p = g.countries[0].people;
  playTurn(g, (s) => {
    calculate(s, { rule: 'population', section: '8', subject: A, inputs: {}, result: {},
      sets: [{ address: `${A}.people.children`, value: Math.round(p.children * 1.2) },
        { address: `${A}.people.elderly`, value: p.elderly + 1 }] });
    calculate(s, { rule: 'production', section: '7', subject: A, inputs: {}, result: {},
      moves: [{ from: 'outside.economy.money', to: `${A}.money`, amount: 1 }] });
  });
  setThreshold(g, 0.1);
  const r = yearlyReport(g, 1, A);
  assert.equal(r.threshold, 0.1);
  // children +20% counts; money from 0 always counts; elderly +1 is far below 10%.
  assert.deepEqual(r.significant.map((l) => l.address), [`${A}.money`, `${A}.people.children`]);
  assert.equal(r.smallerChanges, 1);
  setThreshold(g, 0.2); // exactly the threshold still counts
  assert.equal(yearlyReport(g, 1, A).significant.length, 2);
  setThreshold(g, 0);
  assert.equal(yearlyReport(g, 1, A).significant.length, 3);
});

test('bad turn, country or threshold is refused', () => {
  const g = newGame(1);
  const A = g.countries[0].data.id;
  assert.throws(() => yearlyReport(g, 0, A), /Turn must be/);
  assert.throws(() => yearlyReport(g, 2, A), /Turn must be/);
  assert.throws(() => yearlyReport(g, 1, 'XXX'), /Unknown country/);
  setThreshold(g, -1);
  assert.throws(() => yearlyReport(g, 1, A), /significantChange/);
});

test('the report reads only: the state is unchanged', () => {
  const g = newGame(4);
  const A = g.countries[0].data.id;
  playTurn(g, (s) => {
    calculate(s, { rule: 'production', section: '7', subject: A, inputs: {}, result: {},
      moves: [{ from: 'outside.economy.money', to: `${A}.money`, amount: 5 }] });
  });
  const before = JSON.stringify(g);
  yearlyReport(g, 1, A);
  assert.equal(JSON.stringify(g), before);
  assert.equal(countryAddresses(A).length, 2 + 18 + 3 * 16 + 18 + 4 + 9 + 8 + 5 + 13 + 16 + 5 * 139 + 2 + 3 * 23 + 2 * 7 + 1 + 2 + 3 + 2 + 6 + 1); // years after a lost war since step 9b; six values of atomic bombs since step 8; quality of life and closed borders since step 5e-4; civil satellites, the number wanted and how many help since step 5e-3; satellites and the number wanted since step 5e; years of war weariness since Phase 12 step 5c; defence department and power and share of the 5 forces since Phase 12 step 1; the turn of the last theft from each of the 139 other countries since Phase 11 step 4; spying department and a spying share for counter-spying, actions and each of the 139 other countries since Phase 11 step 1; a trade agreement with each of the 139 other countries since Phase 8 step 4; a relation with each of them since step 2; diplomacy department, national income and a diplomacy share for each of the 139 other countries since Phase 8 step 1; science department since Phase 7 step 2; level, points and share of 23 sub-branches since Phase 7 step 1; shares and budgets of 4 departments since Phase 6 step 3; 16 places per level, 9 outputs and 8 capitals since Phase 5 step 1; 2 unemployment values since step 3; food in stock and 5 food values since step 4; resource sales since step 5; the people’s money since step 6; health workers and the budget efficiency since Phase 6 step 2; services per person since step 5; tax rate, system and whether it may change since step 6; happiness since step 7; unhappy turns, revolt and strike since step 8
  assert.ok(stageNames.length === 9);
});

test('plain-text report', () => {
  const g = newGame(5, { ...settings, qualityOfLife: { ...settings.qualityOfLife, power: 0 } } as unknown as typeof settings); // no lines about it
  const A = g.countries[0].data.id;
  const k0 = g.countries[0].people.children;
  g.countries[0].budget.economy = 200;
  playTurn(g, (s) => {
    calculate(s, { rule: 'production', section: '7', subject: A, inputs: { workers: 10 }, result: { output: 1200 },
      moves: [{ from: 'outside.economy.money', to: `${A}.money`, amount: 1200 }] });
    calculate(s, { rule: 'trade', section: '22', subject: A, inputs: {}, result: {},
      moves: [{ from: `${A}.money`, to: `${g.countries[1].data.id}.money`, amount: 200, department: 'economy' }] });
  });
  playTurn(g, (s) => {
    calculate(s, { rule: 'production', section: '7', subject: A, inputs: {}, result: {},
      moves: [{ from: 'outside.economy.money', to: `${A}.money`, amount: 250 }] });
    calculate(s, { rule: 'population', section: '8', subject: A, inputs: {}, result: {},
      sets: [{ address: `${A}.people.children`, value: k0 - 1 }] });
  });
  assert.deepEqual(reportText(yearlyReport(g, 1, A)), [
    `Yearly report: ${A}, turn 1 (significant change: 0% or more)`,
    'money: 0 → 1,000 (+1,000, from 0)',
    '  why: production (section 7, calculation 1) +1,200; inputs: workers 10; result: output 1,200',
    '  why: trade (section 22, calculation 2) −200; inputs: none; result: none',
    'budget.economy: 200 → 0 (−200, −100%)',
    '  why: trade (section 22, calculation 2) −200; inputs: none; result: none',
  ]);
  setThreshold(g, 0.05);
  assert.deepEqual(reportText(yearlyReport(g, 2, A)), [
    `Yearly report: ${A}, turn 2 (significant change: 5% or more)`,
    'money: 1,000 → 1,250 (+250, +25%)',
    '  why: production (section 7, calculation 4) +250; inputs: none; result: none',
    'Smaller changes: 1',
  ]);
  assert.deepEqual(reportText(yearlyReport(g, 3, A)).slice(1), ['No significant changes.']);
});
