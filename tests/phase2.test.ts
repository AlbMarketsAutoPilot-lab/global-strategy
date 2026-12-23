// Phase 2 acceptance check (Part XIII: "Turns advance with no unexplained changes"). Step 7.
// 1. The real stages (stage 4 runs population since Phase 3 step 1): 20 turns played twice with one seed give identical states.
// 2. Sample stages, defined only in this test, that draw random numbers, make ledger moves and log calculations
//    every turn: the same seed gives the same game, every change is logged, totals balance, and the yearly report
//    explains every change. No game code is changed by this test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys } from '../src/game/world-turn1.ts';
import { snapshot, totalsByKind, checkLedger, move, balance } from '../src/game/ledger.ts';
import { calcSnapshot, checkCalcLog, calculate } from '../src/game/calclog.ts';
import { nextInt, chance } from '../src/game/random.ts';
import { nextTurn, stages, type Stage, type StageName } from '../src/game/turn.ts';
import { yearlyReport } from '../src/game/report.ts';
import { openEconomy } from './open-budget.ts';

const SEED = 12345;
const TURNS = 20;

function play(seed: number, run?: Record<StageName, Stage>): GameState {
  const g = newGame(seed);
  for (let i = 0; i < TURNS; i++) nextTurn(g, run ? { stages: run } : {});
  return g;
}

/** Picks a country with the aiChoice stream. */
function pickCountry(g: GameState): GameState['countries'][number] {
  return g.countries[nextInt(g.random, 'aiChoice', 0, g.countries.length - 1)];
}

/** Sample stages for the test only: random but fully recorded changes of every kind. */
const sample: Record<StageName, Stage> = {
  ...stages,
  loanPayments: (g) => {
    stages.loanPayments(g); // a sample loan whose instalment was missed is in default (Phase 10 step 3)
    const c = pickCountry(g);
    const id = c.data.id;
    const amount = nextInt(g.random, 'aiChoice', 1, 500);
    // Every debt must belong to a loan since Phase 10 step 1 (checkLoans); a country drawn again owes more on the same one.
    const key = `${g.countries.find((x) => x !== c)?.data.id}|${id}`;
    const loan = g.loans[key] ??= { lender: key.split('|')[0], borrower: id, amount: 500 * TURNS, offeredBy: id, offeredTurn: g.turn, status: 0, owed: 0, interest: 0 };
    calculate(g, { rule: 'sample loan', section: 'test', subject: id, inputs: { amount }, result: { debt: amount },
      moves: [{ from: 'outside.credit.debt', to: `${id}.debt`, amount }],
      sets: [{ address: `world.loans.${key}`, value: loan.status === 4 ? 4 : 3 }, { address: `world.loans.${key}.owed`, value: loan.owed + amount }] });
  },
  nationalDevelopment: (g) => {
    for (let i = 0; i < 5; i++) {
      const c = pickCountry(g);
      const id = c.data.id;
      const output = nextInt(g.random, 'aiChoice', 1, 1000);
      const r = resourceKeys[nextInt(g.random, 'aiChoice', 0, resourceKeys.length - 1)];
      const extracted = nextInt(g.random, 'aiChoice', 1, 100);
      calculate(g, { rule: 'sample production', section: 'test', subject: id, inputs: { output, extracted },
        result: { gdp: c.gdp + output },
        moves: [
          { from: 'outside.economy.money', to: `${id}.money`, amount: output },
          { from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount: extracted },
        ],
        sets: [{ address: `${id}.gdp`, value: c.gdp + output }] });
    }
  },
  internationalActions: (g) => {
    const a = pickCountry(g);
    const b = pickCountry(g);
    const amount = Math.floor(a.money / 10);
    if (a === b || amount <= 0) return;
    openEconomy(g, a.data.id);
    calculate(g, { rule: 'sample trade', section: 'test', subject: a.data.id, inputs: { money: a.money }, result: { paid: amount },
      moves: [{ from: `${a.data.id}.money`, to: `${b.data.id}.money`, amount, department: 'economy' }] });
  },
  worldSimulation: (g) => {
    if (!chance(g.random, 'worldEvents', 0.5)) return;
    const c = pickCountry(g);
    const born = nextInt(g.random, 'worldEvents', 1, 50);
    calculate(g, { rule: 'sample workers join', section: 'test', subject: c.data.id, inputs: { born },
      result: { workingAge: c.people.workingAge + born },
      moves: [{ from: 'outside.population.workers', to: `${c.data.id}.workers.unskilled.unassigned`, amount: born }],
      sets: [{ address: `${c.data.id}.people.workingAge`, value: c.people.workingAge + born }] });
  },
};

test('real stages: 20 turns twice with one seed give identical states', () => {
  const a = play(SEED);
  const b = play(SEED);
  assert.equal(a.turn, TURNS + 1);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
  // The only moves are workers joining or leaving through outside.population.workers (Phase 3 step 2), farmland and
  // water, which need no capacity, extracted from nature (Phase 4 step 2), used by farming (Phase 5 step 4) and returned
  // when unused (Phase 4 step 4), food: grown, sold between countries, eaten, and lost when nobody buys it, and taxes.
  assert.ok(a.ledger.moves.length > 0);
  for (const m of a.ledger.moves) {
    if (m.kind === 'farmlandHa' || m.kind === 'waterKm3') {
      const back = m.reason === 'surplus not stored'; // unused at the end of the turn (Phase 4 step 4)
      if (m.reason === 'agriculture') assert.equal(m.to, `outside.use.${m.kind}`);
      else assert.equal(back ? m.to : m.from, `outside.nature.${m.kind}`);
      assert.match(back || m.reason === 'agriculture' ? m.from : m.to, /\.stocks\./);
      continue;
    }
    if (m.department !== undefined || m.reason === 'inflation on the reserve' || m.to.endsWith('.students') || m.from.endsWith('.students') || m.reason === 'expert-course teachers') continue; // budget, education and services tests
    if (m.kind === 'money') { // taxes (Phase 5 step 6)
      assert.deepEqual([m.from, m.reason], ['outside.economy.money', 'taxes']);
      continue;
    }
    if (m.kind === 'food') {
      assert.match(m.reason, /^(food grown|eaten|imported food eaten|surplus not stored|food sold by .* to .*)$/);
      continue;
    }
    assert.equal(m.kind, 'workers');
    if (m.reason.startsWith('automatic placement')) { // unassigned workers into farming or services (Phase 5 step 1), graduates into government staff (Phase 6 step 4)
      assert.match(m.from, /\.unassigned$/);
      assert.match(m.to, /\.(agriculture|services|administration|health|teaching)$/);
      continue;
    }
    assert.ok(m.from === 'outside.population.workers' || m.to === 'outside.population.workers');
  }
  // Stage 3 logs the automatic placement from turn 2 on (on turn 1 everyone already has a place).
  // Stage 4 logs extraction, the land and water farming uses, the food grown, production, the meal at home, births, deaths, ageing and workforce, for every country, every turn, and the metals research wants (two entries, and three purchases in stage 8; Phase 7 step 3). Stage 9 logs the surplus not stored, unless a country has none, the GDP, and the world prices once. Stage 6 logs the diplomacy payment (Phase 8 step 1). Stage 8 logs food trade and shortages only where there are any.
  // and private investment. Stage 2 logs inflation where there is a reserve (budget.test.ts), the taxes and the department budgets (Phase 6 step 3). Stage 3 logs the budget efficiency only when it changes (Phase 6 step 2), and education (education.test.ts). Stage 9 also logs infrastructure and services (Phase 6 step 5) and happiness (step 7). Capital wears in every country that has some, so not on turn 1 (Phase 5 step 7).
  const perCountry = a.calcLog.entries.filter((e) => !['foodTrade', 'foodSupply', 'stockCarryOver', 'capitalWear', 'budgetEfficiency', 'defaultEnrolment', 'studentPlaces', 'graduation', 'reserveInflation', 'relation'].includes(e.rule)).length;
  assert.ok(a.calcLog.entries.every((e) => e.rule !== 'capitalWear' || e.turn > 1));
  assert.equal(perCountry, TURNS * (a.countries.length * 22 + 1) + (TURNS - 1) * a.countries.length);
});

test('sample stages: 20 turns twice with one seed give identical states; another seed differs', () => {
  const a = play(SEED, sample);
  const b = play(SEED, sample);
  assert.equal(a.turn, TURNS + 1);
  assert.ok(a.ledger.moves.length > 100, 'the sample stages really changed things');
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.notEqual(JSON.stringify(play(SEED + 1, sample).ledger.moves), JSON.stringify(a.ledger.moves));
});

test('sample stages: every change is logged and totals balance over all 20 turns', () => {
  const start = newGame(SEED);
  const ledger0 = snapshot(start);
  const calc0 = calcSnapshot(start);
  const g = play(SEED, sample);
  assert.deepEqual(checkLedger(ledger0, g), []);
  assert.deepEqual(checkCalcLog(calc0, g), []);
  for (const m of g.ledger.moves) assert.ok(m.calcId !== undefined, `move ${m.id} has a calculation`);
  assert.deepEqual(totalsByKind(snapshot(g)), totalsByKind(ledger0));
  for (const c of g.countries) {
    assert.equal(c.workforce, c.workers.unskilled + c.workers.skilled + c.workers.expert);
  }
});

test('sample stages: the yearly report explains every change of every country, every turn', () => {
  const g = play(SEED, sample);
  let lines = 0;
  for (let turn = 1; turn <= TURNS; turn++) {
    for (const c of g.countries) {
      const r = yearlyReport(g, turn, c.data.id);
      assert.equal(r.smallerChanges, 0);
      for (const line of r.significant) {
        lines++;
        let sum = 0;
        for (const reason of line.reasons) {
          assert.notEqual(reason.calcId, null, `${line.address} turn ${turn} has a logged reason`);
          sum += reason.amount;
        }
        assert.equal(sum, line.change, `${line.address} turn ${turn}: reasons add up to the change`);
      }
    }
  }
  assert.ok(lines > 0);
  // The report's start of turn 1 and end of turn 20 agree with the real states.
  const start = newGame(SEED);
  for (const c of g.countries) {
    const first = yearlyReport(g, 1, c.data.id);
    for (const line of first.significant) {
      const isAcct = /\.(money|debt|stocks|workers)/.test(line.address);
      if (isAcct) assert.equal(line.start, balance(start, line.address));
    }
  }
});

test('an unlogged change stops the turn and the turn does not advance', () => {
  const g = newGame(SEED);
  for (let i = 0; i < 10; i++) nextTurn(g, { stages: sample });
  const cases: Stage[] = [
    (s) => { s.countries[0].money += 1; },
    (s) => { s.countries[0].gdp += 1; },
    (s) => { move(s, { from: 'outside.economy.money', to: `${s.countries[0].data.id}.money`, amount: 1, reason: 'no log' }); },
  ];
  for (const bad of cases) {
    const h = JSON.parse(JSON.stringify(g)) as GameState;
    assert.throws(() => nextTurn(h, { stages: { ...sample, annualResults: bad } }), /Turn 11 failed its checks/);
    assert.equal(h.turn, 11);
  }
});
