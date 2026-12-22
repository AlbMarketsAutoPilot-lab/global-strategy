// Phase 3 acceptance check (Part XIII: "No country allocates more people than it has"). Step 6.
// 20 turns with the real stages, given test inputs: happiness values (so people emigrate and immigrate, and one turn
// where nobody can take them in), workforce orders, enrolment, and orders that must be refused. The inputs exist only
// in this test; they are not game rules. No game code is changed by this test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { idleStart } from './idle-start.ts';
import { snapshot, totalsByKind, skillKeys, placeKeys, courseKeys, courseStudentLevel } from '../src/game/ledger.ts';
import { calcSnapshot, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { nextTurn, stages, type Stage, type StageName } from '../src/game/turn.ts';
import { populationStage, migrationAccount, neutralInputs, type PopulationInputs } from '../src/game/population.ts';
import { workforceStage, type WorkforceOrder, type OrderResult } from '../src/game/workforce.ts';
import { courseCapacity, type EnrolmentOrder, type EnrolmentResult } from '../src/game/education.ts';

const SEED = 12345;
const TURNS = 20;
/** Countries (by index) that get workforce orders and enrolment every turn. */
const ACTIVE = 6;
/** A country (by index) with no teachers ever: its enrolment must be refused. */
const NO_TEACHERS = 6;
/** On this turn no country is above +20, so emigrants stay home (emigrantsWithNoDestination "stayHome"). */
const NO_DESTINATION_TURN = 7;

type Expect = RegExp | null; // null = must be done; a pattern = must be refused with a matching reason

interface Run {
  game: GameState;
  orders: { result: OrderResult; expect: Expect; turn: number }[];
  enrolment: { result: EnrolmentResult; expect: Expect; turn: number }[];
  problems: string[];
}

/** Test happiness: by country index and turn. */
function happinessOf(index: number, turn: number): number {
  const h = [0, -40, -10, 30, 60, 0, 0, 0, 0, 0][index % 10];
  return turn === NO_DESTINATION_TURN && h > 20 ? 10 : h;
}

/** Problems with any country's places: negatives, places not adding up, more workers than working age. */
function placeProblems(g: GameState, when: string): string[] {
  const out: string[] = [];
  for (const c of g.countries) {
    const id = c.data.id;
    let all = 0;
    for (const k of skillKeys) {
      let sum = 0;
      for (const p of placeKeys) {
        const n = c.jobs[k][p];
        if (!Number.isSafeInteger(n) || n < 0) out.push(`${when}: ${id} ${k} ${p} is ${n}`);
        sum += n;
      }
      if (sum !== c.workers[k]) out.push(`${when}: ${id} ${k} places add up to ${sum}, workers ${c.workers[k]}`);
      all += sum;
    }
    if (all !== c.workforce) out.push(`${when}: ${id} workers add up to ${all}, workforce ${c.workforce}`);
    if (c.workforce > c.people.workingAge) out.push(`${when}: ${id} workforce ${c.workforce} is more than working age ${c.people.workingAge}`);
    for (const course of courseKeys) {
      let groups = 0;
      for (const n of Object.values(c.education[course])) {
        if (n <= 0) out.push(`${when}: ${id} ${course} has an empty or negative year group`);
        groups += n;
      }
      if (groups !== c.jobs[courseStudentLevel[course]].students) out.push(`${when}: ${id} ${course} year groups add up to ${groups}`);
    }
  }
  return out;
}

function play(seed: number): Run {
  const game = newGame(seed, idleStart);
  const run: Run = { game, orders: [], enrolment: [], problems: [] };
  const index = new Map<string, number>();
  game.countries.forEach((c, i) => index.set(c.data.id, i));
  const inputsOf = (id: string): PopulationInputs => ({ ...neutralInputs, happiness: happinessOf(index.get(id) as number, game.turn) });

  // Orders are built from the places after graduation, before any order of the turn runs.
  const expectOrders = new Map<string, Expect[]>();
  const expectEnrol = new Map<string, Expect[]>();
  const ordersOf = (id: string): WorkforceOrder[] => {
    const i = index.get(id) as number;
    if (i >= ACTIVE) return [];
    const j = game.countries[i].jobs;
    const list: [WorkforceOrder, Expect][] = [];
    const add = (o: WorkforceOrder, e: Expect) => { if (o.amount > 0) list.push([o, e]); };
    // Must be refused: more than the place holds, and over the 20% limit (first, before other orders change the places).
    add({ level: 'unskilled', from: 'agriculture', to: 'industry', amount: j.unskilled.agriculture + 1 }, /^over-allocation/);
    if (j.unskilled.industry >= 10) add({ level: 'unskilled', from: 'industry', to: 'military', amount: Math.floor(j.unskilled.industry * 0.2) + 1 }, /^move limit/);
    // Must be done.
    add({ level: 'unskilled', from: 'unassigned', to: 'industry', amount: Math.floor(j.unskilled.unassigned * 0.3) }, null);
    add({ level: 'unskilled', from: 'unassigned', to: 'agriculture', amount: Math.floor(j.unskilled.unassigned * 0.2) }, null);
    add({ level: 'unskilled', from: 'industry', to: 'services', amount: Math.floor(j.unskilled.industry * 0.05) }, null);
    add({ level: 'skilled', from: 'unassigned', to: 'teaching', amount: Math.floor(j.skilled.unassigned * 0.3) }, null);
    add({ level: 'expert', from: 'unassigned', to: 'teaching', amount: Math.floor(j.expert.unassigned * 0.3) }, null);
    add({ level: 'expert', from: 'unassigned', to: 'research', amount: Math.floor(j.expert.unassigned * 0.2) }, null);
    // Must be refused: a job the level may not do; into students by an order.
    add({ level: 'unskilled', from: 'unassigned', to: 'research', amount: 1 }, /cannot work in research/);
    add({ level: 'skilled', from: 'unassigned', to: 'students', amount: 1 }, /^students enter and leave/);
    expectOrders.set(id, list.map((x) => x[1]));
    return list.map((x) => x[0]);
  };
  const enrolmentOf = (id: string): EnrolmentOrder[] => {
    const i = index.get(id) as number;
    const c = game.countries[i];
    const list: [EnrolmentOrder, Expect][] = [];
    if (i === NO_TEACHERS) list.push([{ course: 'skilled', from: 'unassigned', amount: 1 }, /^too few teachers/]);
    if (i < ACTIVE) {
      for (const course of courseKeys) {
        const level = courseStudentLevel[course];
        const room = courseCapacity(game, c, course) - c.jobs[level].students;
        const amount = Math.min(room, Math.floor(c.jobs[level].unassigned * 0.1));
        if (amount > 0) list.push([{ course, from: 'unassigned', amount }, null]);
      }
    }
    expectEnrol.set(id, list.map((x) => x[1]));
    return list.map((x) => x[0]);
  };

  const workforce: Stage = (g) => {
    const r = workforceStage(g, ordersOf, enrolmentOf);
    const seen = new Map<string, number>();
    for (const o of r.orders) {
      const id = (g.calcLog.entries.find((e) => e.id === o.calcId) as CalcEntry).subject;
      const n = seen.get(id) ?? 0;
      seen.set(id, n + 1);
      run.orders.push({ result: o, expect: (expectOrders.get(id) as Expect[])[n], turn: g.turn });
    }
    seen.clear();
    for (const o of r.enrolment) {
      const id = (g.calcLog.entries.find((e) => e.id === o.calcId) as CalcEntry).subject;
      const n = seen.get(id) ?? 0;
      seen.set(id, n + 1);
      run.enrolment.push({ result: o, expect: (expectEnrol.get(id) as Expect[])[n], turn: g.turn });
    }
    run.problems.push(...placeProblems(g, `turn ${g.turn} after stage 3`));
  };
  const run3: Record<StageName, Stage> = { ...stages, workforce, nationalDevelopment: (g) => populationStage(g, inputsOf) };
  for (let t = 0; t < TURNS; t++) {
    nextTurn(game, { stages: run3 });
    run.problems.push(...placeProblems(game, `end of turn ${game.turn - 1}`));
  }
  return run;
}

const first = play(SEED);
const g = first.game;

test('20 turns played twice with one seed are identical', () => {
  const second = play(SEED);
  assert.equal(g.turn, TURNS + 1);
  assert.equal(JSON.stringify(second.game), JSON.stringify(g));
});

test('no country, level or sector is ever over-allocated; places add up; year groups add up', () => {
  assert.deepEqual(first.problems, []);
});

test('good orders are done; bad orders are refused with a reason and change nothing', () => {
  const byId = new Map(g.calcLog.entries.map((e) => [e.id, e]));
  const kinds = new Map<string, number>();
  let done = 0;
  for (const x of [...first.orders, ...first.enrolment]) {
    const e = byId.get(x.result.calcId) as CalcEntry;
    const what = `turn ${x.turn} ${e.subject} ${JSON.stringify(x.result.order)}`;
    if (x.expect === null) {
      assert.equal(x.result.done, true, `${what} should be done: ${x.result.reason}`);
      assert.ok(e.moveIds.length === 1, `${what} made one move`);
      done++;
    } else {
      assert.equal(x.result.done, false, `${what} should be refused`);
      assert.match(x.result.reason, x.expect, what);
      assert.ok(e.note?.startsWith('refused: ') && e.note.endsWith(`: ${x.result.reason}`), `${what} has the reason in its note`);
      assert.deepEqual([e.moveIds.length, e.changes.length], [0, 0], `${what} changed nothing`);
      kinds.set(String(x.expect), (kinds.get(String(x.expect)) ?? 0) + 1);
    }
  }
  assert.ok(done > 0);
  // Every kind of refusal happened at least once.
  assert.equal(kinds.size, 5, `refusal kinds seen: ${[...kinds.keys()].join(', ')}`);
  // Students graduated and studied through the 20 turns.
  assert.ok(g.calcLog.entries.some((e) => e.rule === 'graduation'));
});

test('population change = births − deaths − emigrants + immigrants, every country and turn; world migration nets to 0', () => {
  // Start from the turn-1 population; each turn's end population comes from the people values its calculations set.
  const h = newGame(SEED, idleStart);
  const values = new Map(h.countries.map((c) => [c.data.id, c.people.children + c.people.workingAge + c.people.elderly]));
  let migrated = 0;
  for (let turn = 1; turn <= TURNS; turn++) {
    const entries = g.calcLog.entries.filter((e) => e.turn === turn);
    let worldOut = 0;
    let worldIn = 0;
    for (const c of g.countries) {
      const id = c.data.id;
      let births = 0, deaths = 0, out = 0, inn = 0;
      for (const e of entries) {
        if (e.subject !== id) continue;
        if (e.rule === 'births') births += e.result.births;
        if (e.rule === 'deaths') deaths += e.result.children + e.result.workingAge + e.result.elderly;
        if (e.rule === 'emigration') out += e.result.emigrants;
        if (e.rule === 'immigration') inn += e.result.immigrants;
      }
      worldOut += out;
      worldIn += inn;
      // The people values this turn's calculations left behind (last change of each address).
      const end = { children: -1, workingAge: -1, elderly: -1 } as Record<string, number>;
      for (const e of entries) for (const ch of e.changes) {
        const m = ch.address.match(/^(.+)\.people\.(children|workingAge|elderly)$/);
        if (m && m[1] === id) end[m[2]] = ch.after;
      }
      const before = values.get(id) as number;
      const after = end.children + end.workingAge + end.elderly;
      assert.ok(end.children >= 0 && end.workingAge >= 0 && end.elderly >= 0, `turn ${turn} ${id} people logged`);
      assert.equal(after - before, births - deaths - out + inn, `turn ${turn} ${id}`);
      values.set(id, after);
    }
    assert.equal(worldOut, worldIn, `turn ${turn}: world emigrants = immigrants`);
    if (turn === NO_DESTINATION_TURN) {
      assert.equal(worldOut, 0, 'nobody leaves when no country is above +20');
      assert.ok(entries.some((e) => e.rule === 'emigration' && e.result.noDestinationStayHome === 1));
    }
    migrated += worldOut;
  }
  assert.ok(migrated > 0, 'people migrated');
  for (const c of g.countries) {
    assert.equal(values.get(c.data.id), c.people.children + c.people.workingAge + c.people.elderly, `${c.data.id} end of game`);
  }
  assert.equal(g.ledger.outside[migrationAccount] ?? 0, 0);
});

test('totals balance and every change is logged over all 20 turns', () => {
  const h = newGame(SEED, idleStart);
  const before = snapshot(h);
  assert.deepEqual(totalsByKind(snapshot(g)), totalsByKind(before));
  assert.deepEqual(checkCalcLog(calcSnapshot(h), g), []);
  const ids = new Set(g.calcLog.entries.map((e) => e.id));
  for (const m of g.ledger.moves) assert.ok(m.calcId !== undefined && ids.has(m.calcId), `move ${m.id} has a calculation`);
  assert.ok(g.ledger.moves.length > 0);
});
