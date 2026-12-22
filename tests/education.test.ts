import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { idleStart } from './idle-start.ts';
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
  const g = newGame(1, idleStart);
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
  const g = newGame(2, idleStart);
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
  const g = newGame(3, idleStart);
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
  const g = newGame(4, idleStart);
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
  const g = newGame(5, idleStart);
  const c = g.countries[0];
  assert.throws(() => yearGroupSets(c, [{ from: 'outside.population.workers', to: `${c.data.id}.workers.unskilled.students`, amount: 1 }]));
});

// 4 turns (before the first graduation, turn 5) with students in several year groups and migration: students who die, retire or emigrate leave in
// proportion (option 1a), their year groups shrink in proportion, and every check passes each turn.
function play(seed: number, turns: number): GameState {
  const g = newGame(seed, idleStart);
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
  for (let t = 0; t < turns; t++) nextTurn(g, { stages: run }); // nextTurn stops on any ledger or log problem
  return g;
}

test('4 turns: students leave in proportion with their year groups; nobody created or lost; same seed, same result', () => {
  const g = play(7, 4);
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
  assert.equal(JSON.stringify(play(7, 4)), JSON.stringify(g));
});

// Phase 3 step 5 part B: graduation and enrolment in stage 3.
import { enrol, courseCapacity, type EnrolmentOrder } from '../src/game/education.ts';
import { workforceStage, type WorkforceOrder } from '../src/game/workforce.ts';
import { openEducation } from './open-budget.ts';

/** The largest country, so that the section 8 example numbers fit. */
function big(g: GameState) {
  let c = g.countries[0];
  for (const x of g.countries) if (x.workforce > c.workforce) c = x;
  return c;
}

test('teachers limit enrolment: 100,000 skilled-course students need 5,000 skilled teachers (section 8 example)', () => {
  const g = newGame(11, idleStart);
  const c = big(g);
  const id = c.data.id;
  openEducation(g, id, 1e12);
  assert.equal(courseCapacity(g, c, 'skilled'), 0);
  assert.equal(enrol(g, id, [{ course: 'skilled', from: 'unassigned', amount: 1 }])[0].done, false); // no teachers
  allocate(g, id, [{ level: 'skilled', from: 'unassigned', to: 'teaching', amount: 4999 }]);
  let r = enrol(g, id, [{ course: 'skilled', from: 'unassigned', amount: 100000 }]);
  assert.equal(r[0].done, false);
  assert.match(r[0].reason, /too few teachers/);
  allocate(g, id, [{ level: 'skilled', from: 'unassigned', to: 'teaching', amount: 1 }]);
  const before = c.jobs.unskilled.unassigned;
  r = enrol(g, id, [{ course: 'skilled', from: 'unassigned', amount: 100000 }, { course: 'skilled', from: 'unassigned', amount: 1 }]);
  assert.deepEqual(r.map((x) => x.done), [true, false]);
  assert.equal(c.jobs.unskilled.students, 100000);
  assert.equal(c.jobs.unskilled.unassigned, before - 100000);
  assert.deepEqual(c.education.skilled, { 1: 100000 });
  const e = g.calcLog.entries.find((x) => x.id === r[0].calcId);
  assert.equal(e?.result.graduationTurn, 5);
  // students and teachers hold no other job: the workforce count is unchanged, nobody created or lost
  assert.equal(c.workers.unskilled + c.workers.skilled + c.workers.expert, c.workforce);
});

test('expert course: skilled students, expert teachers; a teacher may not leave while students need them', () => {
  const g = newGame(12, idleStart);
  const c = big(g);
  const id = c.data.id;
  openEducation(g, id, 1e12);
  allocate(g, id, [{ level: 'expert', from: 'unassigned', to: 'teaching', amount: 10 }]);
  assert.equal(enrol(g, id, [{ course: 'expert', from: 'unassigned', amount: 200 }])[0].done, true);
  assert.equal(c.jobs.skilled.students, 200);
  const out = allocate(g, id, [{ level: 'expert', from: 'teaching', to: 'research', amount: 1 }]);
  assert.equal(out[0].done, false);
  assert.match(out[0].reason, /teachers needed/);
  // skilled teachers teach only the skilled course; experts do not teach it (expertsTeachSkilledCourse false)
  assert.equal(courseCapacity(g, c, 'skilled'), 0);
  assert.equal(enrol(g, id, [{ course: 'skilled', from: 'unassigned', amount: 1 }])[0].done, false);
});

test('enrolment refusals are logged with a reason and change nothing', () => {
  const g = newGame(13, idleStart);
  const c = big(g);
  const id = c.data.id;
  allocate(g, id, [{ level: 'skilled', from: 'unassigned', to: 'teaching', amount: 100 }]);
  const jobs = JSON.stringify(c.jobs);
  const bad = [
    { course: 'doctor', from: 'unassigned', amount: 1 },
    { course: 'skilled', from: 'nowhere', amount: 1 },
    { course: 'skilled', from: 'students', amount: 1 },
    { course: 'skilled', from: 'unassigned', amount: 0 },
    { course: 'skilled', from: 'unassigned', amount: 1.5 },
    { course: 'skilled', from: 'industry', amount: 1 },
  ] as unknown as EnrolmentOrder[];
  const r = enrol(g, id, bad);
  for (const x of r) {
    assert.equal(x.done, false);
    assert.ok(x.reason.length > 0);
    assert.match(g.calcLog.entries.find((e) => e.id === x.calcId)?.note ?? '', /^refused/);
  }
  assert.equal(JSON.stringify(c.jobs), jobs);
  assert.throws(() => courseCapacity({ ...g, settings: { ...g.settings, expertsTeachSkilledCourse: true } } as unknown as GameState, c, 'skilled'));
});

test('the 20% move limit counts allocation and enrolment together', () => {
  const g = newGame(14, idleStart);
  const c = big(g);
  const id = c.data.id;
  openEducation(g, id, 1e12);
  allocate(g, id, [
    { level: 'unskilled', from: 'unassigned', to: 'industry', amount: 1000 },
    { level: 'skilled', from: 'unassigned', to: 'teaching', amount: 1000 },
  ]);
  const res = workforceStage(g,
    (x) => x === id ? [{ level: 'unskilled', from: 'industry', to: 'agriculture', amount: 150 }] : [],
    (x) => x === id ? [{ course: 'skilled', from: 'industry', amount: 51 }, { course: 'skilled', from: 'industry', amount: 50 }] : []);
  assert.equal(res.orders[0].done, true);
  assert.deepEqual(res.enrolment.map((x) => x.done), [false, true]);
  assert.match(res.enrolment[0].reason, /move limit/);
});

// Full turns: enrolment on chosen turns, graduation on the right turn, every check of nextTurn passing.
function playEducation(seed: number, turns: number, enrolOn: (turn: number) => boolean): GameState {
  const g = newGame(seed, idleStart);
  const teach: WorkforceOrder[] = [
    { level: 'skilled', from: 'unassigned', to: 'teaching', amount: 0 },
    { level: 'expert', from: 'unassigned', to: 'teaching', amount: 0 },
  ];
  const run = {
    ...stages,
    workforce: (s: GameState) => {
      workforceStage(s,
        (id) => {
          if (s.turn !== 1) return [];
          const c = s.countries.find((x) => x.data.id === id)!;
          return teach.map((o) => ({ ...o, amount: Math.floor(c.jobs[o.level].unassigned / 10) })).filter((o) => o.amount > 0);
        },
        (id) => {
          if (!enrolOn(s.turn)) return [];
          const c = s.countries.find((x) => x.data.id === id)!;
          const room = (course: 'skilled' | 'expert', level: 'unskilled' | 'skilled') =>
            Math.min(c.jobs[level].unassigned, Math.floor((courseCapacity(s, c, course) - c.jobs[level].students) / 4));
          const o: EnrolmentOrder[] = [];
          const a = room('skilled', 'unskilled'), b = room('expert', 'skilled');
          if (a > 0) o.push({ course: 'skilled', from: 'unassigned', amount: a });
          if (b > 0) o.push({ course: 'expert', from: 'unassigned', amount: b });
          return o;
        });
    },
  };
  for (let t = 0; t < turns; t++) nextTurn(g, { stages: run }); // stops on any ledger or log problem
  return g;
}

test('graduates arrive on the right turn and join the next level: enrolled turn 2 → skilled turn 6, expert turn 8', () => {
  // teachers are placed on turn 1; orders are given before stage 3 runs, so enrolment starts on turn 2
  const g = playEducation(15, 8, (t) => t === 2);
  const grads = g.calcLog.entries.filter((e) => e.rule === 'graduation');
  assert.ok(grads.some((e) => e.turn === 6) && grads.some((e) => e.turn === 8)); // both courses graduate
  for (const e of grads) {
    const note = e.note ?? '';
    if (note.startsWith('skilled course')) assert.equal(e.turn, 6);
    else if (note.startsWith('expert course')) assert.equal(e.turn, 8);
    else assert.fail(note);
  }
  for (const c of g.countries) {
    for (const k of skillKeys) assert.equal(c.jobs[k].students, 0, `${c.data.id} ${k}`);
    for (const course of courseKeys) assert.deepEqual(c.education[course], {});
  }
  const enrolled = g.calcLog.entries.filter((e) => e.rule === 'enrolment').reduce((n, e) => n + e.result.enrolled, 0);
  const graduated = grads.reduce((n, e) => n + e.result.graduates, 0);
  const left = g.ledger.moves.filter((m) => m.from.endsWith('.students') && !m.reason.endsWith('graduation')).reduce((n, m) => n + m.amount, 0);
  assert.ok(enrolled > 0);
  assert.equal(enrolled, graduated + left); // every student graduates or leaves (death, retirement, emigration)
  const gm = g.ledger.moves.filter((m) => m.reason.endsWith('graduation'));
  for (const m of gm) assert.match(m.to, m.reason.startsWith('skilled') ? /\.workers\.skilled\.unassigned$/ : /\.workers\.expert\.unassigned$/);
});

test('20 turns with enrolment every turn: teachers never short at enrolment, totals balance, same seed same result', () => {
  const g = playEducation(16, 20, () => true);
  const done = g.calcLog.entries.filter((e) => e.rule === 'enrolment' && e.result.enrolled > 0);
  assert.ok(done.length > 0);
  for (const e of done) assert.ok(e.inputs.studentsBefore + e.result.enrolled <= e.inputs.teachers * e.inputs.studentsPerTeacher);
  for (const c of g.countries) {
    assert.equal(c.workers.unskilled + c.workers.skilled + c.workers.expert, c.workforce);
    assert.equal(c.workforce, Math.round(c.people.workingAge * g.settings.workforceShare));
  }
  assert.equal(JSON.stringify(playEducation(16, 20, () => true)), JSON.stringify(g));
});

// Phase 6 step 4: costs and the default enrolment.
import { settings, type Settings } from '../src/game/settings.ts';
import { departmentStage } from '../src/game/departments.ts';
import { taxStage } from '../src/game/budget.ts';
import { costPerStudent, payStudents } from '../src/game/education.ts';

const get = (g: GameState, id: string) => g.countries.find((c) => c.data.id === id)!;
const workers = (c: GameState['countries'][number]): number => c.workers.unskilled + c.workers.skilled + c.workers.expert;

test('a place costs 30% or 60% of GDP per worker; turn 1 uses the labour-only GDP, later turns last turn’s GDP', () => {
  const g = newGame(20);
  const c = get(g, 'spain');
  // 89% ×1, 10% ×2 and 1% ×3 = 1.12 effective workers per worker, 1,000 money units each.
  assert.ok(Math.abs(costPerStudent(g, c, 'skilled') - 0.3 * 1120) < 0.01);
  assert.ok(Math.abs(costPerStudent(g, c, 'expert') - 0.6 * 1120) < 0.01);
  c.gdp = workers(c) * 2000;
  g.turn = 2;
  assert.equal(costPerStudent(g, c, 'skilled'), 600);
  assert.equal(costPerStudent(g, c, 'expert'), 1200);
});

test('an enrolment order pays its places ÷ efficiency; one above the money is refused in full', () => {
  const g = newGame(21);
  const c = get(g, 'spain');
  const id = 'spain';
  c.budgetEfficiency = 0.9;
  const price = Math.ceil(1000 * costPerStudent(g, c, 'skilled') / 0.9);
  openEducation(g, id, price - 1);
  const [no] = enrol(g, id, [{ course: 'skilled', from: 'services', amount: 1000 }]);
  assert.match(no.reason, /^not enough education money/);
  assert.equal(c.money, price - 1);
  openEducation(g, id, 1);
  assert.equal(enrol(g, id, [{ course: 'skilled', from: 'services', amount: 1000 }])[0].done, true);
  assert.equal(c.money, 0);
  const paid = g.ledger.moves.filter((m) => m.department === 'education');
  assert.deepEqual(paid.map((m) => m.reason), ['student places', 'lost to budget efficiency']);
  assert.ok(Math.abs(paid[0].amount - 1000 * costPerStudent(g, c, 'skilled')) <= 1);
});

test('students already enrolled are paid first; without money the newest go back, the expert course first', () => {
  const g = newGame(22, idleStart);
  const c = get(g, 'spain');
  c.budgetEfficiency = 1;
  seedStudents(g, 'spain', 'skilled', 1, 1000);
  seedStudents(g, 'spain', 'expert', 1, 100);
  seedStudents(g, 'spain', 'skilled', 2, 500);
  seedStudents(g, 'spain', 'expert', 2, 100);
  const sk = costPerStudent(g, c, 'skilled'), ex = costPerStudent(g, c, 'expert');
  openEducation(g, 'spain', Math.ceil(1000 * sk + 100 * ex + 500 * sk + 40 * ex) + 4);
  payStudents(g, c);
  assert.deepEqual(c.education, { skilled: { 1: 1000, 2: 500 }, expert: { 1: 100, 2: 40 } });
  assert.equal(c.jobs.skilled.students, 140);
  openEducation(g, 'spain', Math.ceil(1000 * sk + 30 * ex) + 2);
  payStudents(g, c);
  assert.deepEqual(c.education, { skilled: { 1: 1000 }, expert: { 1: 30 } }); // nobody newer than the first unpaid one stays
  assert.equal(c.jobs.unskilled.unassigned + c.jobs.unskilled.students, c.workers.unskilled);
});

test('default enrolment: 2% of the workforce, 90% skilled, only from services, with expert teachers; an empty order enrols nobody', () => {
  const play = (orders: boolean): GameState => {
    const g = newGame(23);
    taxStage(g);
    departmentStage(g);
    workforceStage(g, () => [], (id) => (orders && id === 'spain' ? [] : null));
    return g;
  };
  const a = play(false), b = play(true);
  const c = get(a, 'spain'), d = get(b, 'spain');
  const target = Math.floor(workers(c) * 0.02);
  assert.equal(c.jobs.skilled.students, Math.round(target * 0.1));
  assert.equal(c.jobs.unskilled.students, target - Math.round(target * 0.1));
  assert.equal(c.jobs.expert.teaching, Math.ceil(c.jobs.skilled.students / 20));
  assert.equal(d.jobs.unskilled.students + d.jobs.skilled.students, 0);
  assert.equal(d.budget.education, Math.floor(d.money * 0.15));
  for (const k of skillKeys) for (const p of placeKeys) if (!['services', 'students'].includes(p) && !(k === 'expert' && p === 'teaching')) assert.equal(c.jobs[k][p], d.jobs[k][p], `${k} ${p}`);
});

test('too little money or teachers cut the default enrolment', () => {
  const g = newGame(24);
  const c = get(g, 'spain');
  const target = Math.floor(workers(c) * 0.02);
  const full = Math.round(target * 0.9) * costPerStudent(g, c, 'skilled') + Math.round(target * 0.1) * costPerStudent(g, c, 'expert');
  openEducation(g, 'spain', Math.floor(full / 2));
  workforceStage(g);
  assert.ok(Math.abs(c.jobs.unskilled.students / (target * 0.45) - 1) < 0.001);
  assert.ok(Math.abs(c.jobs.skilled.students / (target * 0.05) - 1) < 0.001);
  assert.ok(c.budget.education < 2 * costPerStudent(g, c, 'expert'), 'nearly all of the money is used');
  const few = { ...settings.courses, skilled: { ...settings.courses.skilled, studentsPerTeacher: 1 } };
  const h = newGame(24, { ...settings, courses: few } as unknown as Settings);
  const e = get(h, 'spain');
  openEducation(h, 'spain', 1e12);
  workforceStage(h);
  assert.ok(e.jobs.skilled.teaching < target * 0.9);
  assert.equal(e.jobs.unskilled.students, e.jobs.skilled.teaching);
});

test('20 turns without orders: every place is paid from the education share, enrolment stays at 2%, staff and efficiency recover', (t) => {
  const g = newGame(25);
  let unpaid = 0, reduced = 0;
  const efficiency: number[] = [];
  const run = { ...stages, workforce: (s: GameState): void => {
    const from = s.ledger.moves.length;
    const calcs = s.calcLog.entries.length;
    stages.workforce(s);
    const paid = new Map<string, number>();
    for (let i = from; i < s.ledger.moves.length; i++) {
      const m = s.ledger.moves[i];
      if (m.reason === 'student places') paid.set(m.from, (paid.get(m.from) ?? 0) + m.amount);
    }
    for (let i = calcs; i < s.calcLog.entries.length; i++) { const e = s.calcLog.entries[i]; if (e.rule === 'studentPlaces' && e.result.skilledBackToWork + e.result.expertBackToWork > 0) unpaid++; }
    let people = 0, sum = 0;
    for (const c of s.countries) {
      const w = workers(c);
      const perWorker = (s.turn === 1 ? 1000 * (c.workers.unskilled + 2 * c.workers.skilled + 3 * c.workers.expert) : c.gdp) / w;
      const owed = perWorker * (0.3 * c.jobs.unskilled.students + 0.6 * c.jobs.skilled.students);
      assert.ok(Math.abs((paid.get(`${c.data.id}.money`) ?? 0) - owed) <= 16, `turn ${s.turn} ${c.data.id}`);
      const now = (c.education.skilled[s.turn] ?? 0) + (c.education.expert[s.turn] ?? 0);
      assert.ok(now <= w * 0.02);
      if (now < Math.floor(w * 0.02)) reduced++;
      people += w;
      sum += w * c.budgetEfficiency;
    }
    efficiency.push(sum / people);
  } };
  for (let i = 0; i < 20; i++) nextTurn(g, { stages: run });
  const all = g.countries.reduce((a, c) => a + workers(c), 0);
  const pct = (n: number): string => `${(n / all * 100).toFixed(1)}%`;
  assert.ok(efficiency[19] > 0.99, 'enough administrators at the end');
  t.diagnostic(`world efficiency turn 4 ${efficiency[3].toFixed(3)}, 5 ${efficiency[4].toFixed(3)}, 10 ${efficiency[9].toFixed(3)}, 20 ${efficiency[19].toFixed(3)}; turn 20 skilled ${pct(g.countries.reduce((a, c) => a + c.workers.skilled, 0))}, expert ${pct(g.countries.reduce((a, c) => a + c.workers.expert, 0))}, students ${pct(g.countries.reduce((a, c) => a + c.jobs.unskilled.students + c.jobs.skilled.students, 0))}; below 2% in ${reduced} and unpaid students in ${unpaid} of 2800 country turns`);
});
