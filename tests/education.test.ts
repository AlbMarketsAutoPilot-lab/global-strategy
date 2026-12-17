import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { populationStage, neutralInputs } from '../src/game/population.ts';
import { calculate, calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { snapshot, checkLedger, placeKeys, skillKeys, courseKeys, courseStudentLevel } from '../src/game/ledger.ts';
import { allocate } from '../src/game/workforce.ts';
import { takeFromYearGroups, yearGroups, yearGroupSets, yearGroupAddress } from '../src/game/education.ts';
import type { CourseKey } from '../src/game/ledger.ts';

// Phase 3 step 5 part A: the students place and year groups (section 8). Enrolment comes in part B, so these tests
// put students in place with a logged test calculation that stands in for it.

function seedStudents(g: GameState, id: string, course: CourseKey, turnEnrolled: number, n: number): void {
  const level = courseStudentLevel[course];
  calculate(g, { rule: 'testEnrolment', section: '8', subject: id, inputs: {}, result: { n },
    moves: [{ from: `${id}.workers.${level}.unassigned`, to: `${id}.workers.${level}.students`, amount: n }],
    sets: [{ address: yearGroupAddress(id, course, turnEnrolled), value: n }] });
}

test('turn 1: every students place is 0 and no course has year groups', () => {
  const g = newGame(1);
  assert.ok((placeKeys as readonly string[]).includes('students'));
  for (const c of g.countries) {
    for (const k of skillKeys) assert.equal(c.jobs[k].students, 0);
    for (const course of courseKeys) assert.deepEqual(c.education[course], {});
  }
});

test('takeFromYearGroups: whole people in proportion, adding up exactly, never below 0', () => {
  assert.deepEqual(takeFromYearGroups([[1, 300], [2, 100]], 4), [[1, 297], [2, 99]]);
  assert.deepEqual(takeFromYearGroups([[1, 1], [2, 1]], 1), [[1, 0], [2, 1]]); // tie: older group first
  assert.deepEqual(takeFromYearGroups([[1, 5]], 5), [[1, 0]]);
  for (let n = 0; n <= 37; n++) {
    const after = takeFromYearGroups([[3, 7], [4, 19], [5, 11]], n);
    let taken = 0;
    for (const [i, [, v]] of after.entries()) { assert.ok(v >= 0 && Number.isInteger(v)); taken += [7, 19, 11][i] - v; }
    assert.equal(taken, n);
  }
  assert.throws(() => takeFromYearGroups([[1, 5]], 6));
});

test('year groups are logged values: a set to 0 removes the group; the log and ledger checks pass', () => {
  const g = newGame(2);
  const c = g.countries[0];
  const id = c.data.id;
  const lb = snapshot(g), cb = calcSnapshot(g);
  seedStudents(g, id, 'skilled', 1, 1000);
  seedStudents(g, id, 'expert', 1, 50);
  assert.equal(c.jobs.unskilled.students, 1000);
  assert.equal(c.jobs.skilled.students, 50);
  assert.deepEqual(c.education.skilled, { 1: 1000 });
  assert.deepEqual(checkLedger(lb, g), []);
  assert.deepEqual(checkCalcLog(cb, g), []);
  calculate(g, { rule: 'testGraduation', section: '8', subject: id, inputs: {}, result: {},
    moves: [{ from: `${id}.workers.skilled.students`, to: `${id}.workers.expert.unassigned`, amount: 50 }],
    sets: [{ address: yearGroupAddress(id, 'expert', 1), value: 0 }] });
  assert.deepEqual(c.education.expert, {});
  assert.deepEqual(checkLedger(lb, g), []);
  assert.deepEqual(checkCalcLog(cb, g), []);
});

test('checkLedger finds year groups that do not match the students place, and expert students', () => {
  const g = newGame(3);
  const c = g.countries[0];
  const lb = snapshot(g);
  seedStudents(g, c.data.id, 'skilled', 1, 100);
  c.education.skilled['1'] = 99;
  assert.ok(checkLedger(lb, g).some((p) => p.includes('year groups add up to 99')));
  c.education.skilled['1'] = 100;
  calculate(g, { rule: 'test', section: '8', subject: c.data.id, inputs: {}, result: {},
    moves: [{ from: `${c.data.id}.workers.expert.unassigned`, to: `${c.data.id}.workers.expert.students`, amount: 1 }] });
  assert.ok(checkLedger(lb, g).some((p) => p.includes('expert students')));
});

test('allocation orders never move workers into or out of the students place', () => {
  const g = newGame(4);
  const id = g.countries[0].data.id;
  seedStudents(g, id, 'skilled', 1, 100);
  const r = allocate(g, id, [
    { level: 'unskilled', from: 'unassigned', to: 'students', amount: 10 },
    { level: 'unskilled', from: 'students', to: 'industry', amount: 10 },
  ]);
  for (const x of r) { assert.equal(x.done, false); assert.match(x.reason, /enrolment and graduation/); }
  assert.equal(g.countries[0].jobs.unskilled.students, 100);
});

test('yearGroupSets refuses a move into the students place that is not an enrolment', () => {
  const g = newGame(5);
  const c = g.countries[0];
  assert.throws(() => yearGroupSets(c, [{ from: 'outside.population.workers', to: `${c.data.id}.workers.unskilled.students`, amount: 1 }]));
});

// 20 turns with students in several year groups and migration: students who die, retire or emigrate leave in
// proportion (option 1a), their year groups shrink in proportion, and every check passes each turn.
function play(seed: number): GameState {
  const g = newGame(seed);
  const n = g.countries.length;
  const h = (id: string) => { const i = g.countries.findIndex((c) => c.data.id === id); return i % 3 === 0 ? -40 : i % 3 === 1 ? 50 : 0; };
  for (const [i, c] of g.countries.entries()) {
    if (i % 2 !== 0) continue;
    const u = c.jobs.unskilled.unassigned, s = c.jobs.skilled.unassigned;
    if (Math.floor(u / 10) > 0) seedStudents(g, c.data.id, 'skilled', 1, Math.floor(u / 10));
    if (Math.floor(u / 20) > 0) seedStudents(g, c.data.id, 'skilled', 2, Math.floor(u / 20));
    if (Math.floor(s / 10) > 0) seedStudents(g, c.data.id, 'expert', 1, Math.floor(s / 10));
  }
  assert.ok(n > 0);
  const run = { ...stages, nationalDevelopment: (st: GameState) => populationStage(st, (id) => ({ ...neutralInputs, happiness: h(id) })) };
  for (let t = 0; t < 20; t++) nextTurn(g, { stages: run }); // nextTurn stops on any ledger or log problem
  return g;
}

test('20 turns: students leave in proportion with their year groups; nobody created or lost; same seed, same result', () => {
  const g = play(7);
  let shrank = 0;
  for (const c of g.countries) {
    for (const course of courseKeys) {
      let sum = 0;
      for (const [, v] of yearGroups(c, course)) { assert.ok(v > 0 && Number.isInteger(v)); sum += v; }
      assert.equal(sum, c.jobs[courseStudentLevel[course]].students);
    }
    assert.equal(c.jobs.expert.students, 0);
    const g1 = c.education.skilled['1'];
    if (g1 !== undefined && c.jobs.unskilled.students > 0) shrank++;
  }
  assert.ok(shrank > 0);
  const studentMoves = g.ledger.moves.filter((m) => m.from.endsWith('.students'));
  assert.ok(studentMoves.some((m) => m.reason === 'emigration'));
  assert.ok(studentMoves.some((m) => m.reason === 'deaths'));
  assert.ok(studentMoves.some((m) => m.reason === 'retirement'));
  assert.ok(g.calcLog.entries.some((e) => e.rule === 'emigration' && e.changes.some((ch) => ch.address.includes('.education.'))));
  assert.equal(JSON.stringify(play(7)), JSON.stringify(g));
});
