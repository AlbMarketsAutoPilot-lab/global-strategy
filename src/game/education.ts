// Education (Phase 3 step 5, section 8). Students have their own place in the worker accounts (owner's request):
// skilled-course students are <country>.workers.unskilled.students, expert-course students
// <country>.workers.skilled.students. Each course also keeps its year groups (CountryState.education), which always
// add up to its students place (checkLedger).
//
// Part A: the students place and year groups. Students who die, retire or emigrate during a course leave in
// proportion like any other place, and their year groups shrink in proportion (owner, option 1a, 17 December 2026).
import type { CountryState } from './world-turn1.ts';
import type { GameState } from './state.ts';
import { calculate } from './calclog.ts';
import { courseKeys, courseStudentLevel, placeKeys, splitAmount, type CourseKey, type PlaceKey, type SkillKey } from './ledger.ts';

/** Value address of one year group (calclog.ts). */
export function yearGroupAddress(countryId: string, course: CourseKey, turnEnrolled: number | string): string {
  return `${countryId}.education.${course}.${turnEnrolled}`;
}

/** A course's year groups as [turn enrolled, students], oldest first. */
export function yearGroups(c: CountryState, course: CourseKey): [number, number][] {
  const out: [number, number][] = [];
  for (const k of Object.keys(c.education[course])) out.push([Number(k), c.education[course][k]]);
  out.sort((a, b) => a[0] - b[0]);
  return out;
}

/** Takes `count` students from a course's year groups in proportion to their size, in whole people that add up
 *  exactly (largest remainder, ties to the older group). Returns the year groups' new sizes, oldest first. */
export function takeFromYearGroups(groups: readonly [number, number][], count: number): [number, number][] {
  let total = 0;
  for (const [, n] of groups) total += n;
  if (!Number.isSafeInteger(count) || count < 0 || count > total) throw new Error(`Cannot take ${count} of ${total} students`);
  if (count === 0) return groups.map(([t, n]) => [t, n]);
  const parts = splitAmount(count, groups.map(([, n]) => n / total), 1);
  return groups.map(([t, n], i) => [t, n - parts[i]]);
}

/**
 * The year-group sets that go with a calculation's moves: for each course, the students its moves take out of the
 * course's students place are taken from the year groups in proportion. Put the result in the same calculation's
 * `sets`, so the change is logged with its cause.
 */
export function yearGroupSets(c: CountryState, moves: readonly { from: string; to: string; amount: number }[]): { address: string; value: number }[] {
  const id = c.data.id;
  const sets: { address: string; value: number }[] = [];
  for (const course of courseKeys) {
    const place = `${id}.workers.${courseStudentLevel[course]}.students`;
    let out = 0;
    for (const m of moves) {
      if (m.from === place) out += m.amount;
      if (m.to === place) throw new Error(`${place} can only be entered by enrolment`);
    }
    if (out === 0) continue;
    const before = yearGroups(c, course);
    const after = takeFromYearGroups(before, out);
    for (let i = 0; i < after.length; i++) {
      if (after[i][1] !== before[i][1]) sets.push({ address: yearGroupAddress(id, course, after[i][0]), value: after[i][1] });
    }
  }
  return sets;
}

// Part B: graduation and enrolment, in stage 3 (section 41), country by country: first the year groups whose course
// has ended graduate, then the allocation orders (workforce.ts), then enrolment. Enrolment is 0 until a player or
// the AI chooses it; the cost per student is charged from Phase 6 (section 8, CLAUDE.md 6c).

/** The level that teaches each course (section 8): skilled teachers for the skilled course, expert for the expert. */
export const courseTeacherLevel: Record<CourseKey, SkillKey> = { skilled: 'skilled', expert: 'expert' };

function checkTeacherSetting(state: GameState): void {
  if (state.settings.expertsTeachSkilledCourse !== false) {
    throw new Error('expertsTeachSkilledCourse is OPEN and only false is defined until the owner decides');
  }
}

/** Students a country's teachers can teach in one course: teachers in teaching × students per teacher. */
export function courseCapacity(state: GameState, c: CountryState, course: CourseKey): number {
  checkTeacherSetting(state);
  return c.jobs[courseTeacherLevel[course]].teaching * state.settings.courses[course].studentsPerTeacher;
}

/**
 * Why `amount` workers of `level` may not leave `from`, or '' if they may: when they are teachers in teaching, the
 * teachers left must still be enough for the course's students now (section 8: teachers set the limit). Used by
 * allocation orders and by enrolment from the teaching sector.
 */
export function teacherReason(state: GameState, c: CountryState, level: SkillKey, from: PlaceKey, amount: number): string {
  if (from !== 'teaching') return '';
  for (const course of courseKeys) {
    if (courseTeacherLevel[course] !== level) continue;
    const students = c.jobs[courseStudentLevel[course]].students;
    const perTeacher = state.settings.courses[course].studentsPerTeacher;
    const left = c.jobs[level].teaching - amount;
    if (students > 0 && left * perTeacher < students) {
      return `teachers needed: ${students} ${course}-course students need ${Math.ceil(students / perTeacher)} ${level} teachers, ${left} would be left`;
    }
  }
  return '';
}

/** Stage 3, first: every year group whose course has ended (turn enrolled + length ≤ this turn) joins the next level,
 *  unassigned. One logged "graduation" calculation per country and course that has graduates. */
export function graduate(state: GameState, c: CountryState): void {
  const id = c.data.id;
  for (const course of courseKeys) {
    const length = state.settings.courses[course].length;
    const level = courseStudentLevel[course];
    const moves: { from: string; to: string; amount: number; reason: string }[] = [];
    const sets: { address: string; value: number }[] = [];
    let graduates = 0;
    let groups = 0;
    for (const [t, n] of yearGroups(c, course)) {
      if (t + length > state.turn) continue;
      graduates += n;
      groups++;
      sets.push({ address: yearGroupAddress(id, course, t), value: 0 });
    }
    if (graduates === 0) continue;
    moves.push({ from: `${id}.workers.${level}.students`, to: `${id}.workers.${course}.unassigned`, amount: graduates, reason: `${course}-course graduation` });
    calculate(state, { rule: 'graduation', section: '8', subject: id,
      inputs: { courseLength: length, turn: state.turn, yearGroups: groups },
      result: { graduates }, note: `${course} course: ${graduates} ${level} students become ${course} workers`, moves, sets });
  }
}

/** One enrolment order: `amount` workers of the course's student level start the course, taken from `from`. */
export interface EnrolmentOrder {
  course: CourseKey;
  from: PlaceKey;
  amount: number;
}

export interface EnrolmentResult {
  order: EnrolmentOrder;
  done: boolean;
  reason: string;
  calcId: number;
}

const isIn = (list: readonly string[], x: unknown): boolean => typeof x === 'string' && list.includes(x);

/** Why an enrolment order must be refused, or '' if it may be carried out. `left` = how many may still leave each
 *  place this turn (shared with the allocation orders); null = no move limit. */
export function enrolmentReason(state: GameState, c: CountryState, o: EnrolmentOrder, left: Record<PlaceKey, number> | null): string {
  if (!isIn(courseKeys, o.course)) return `unknown course: ${String(o.course)}`;
  if (!isIn(placeKeys, o.from)) return `unknown place: ${String(o.from)}`;
  if (o.from === 'students') return 'students are already studying';
  if (!Number.isSafeInteger(o.amount) || o.amount <= 0) return `amount must be a whole number of people, more than 0: ${o.amount}`;
  const level = courseStudentLevel[o.course];
  const has = c.jobs[level][o.from];
  if (o.amount > has) return `over-allocation: ${o.amount} ${level} workers asked, ${o.from} has ${has}`;
  if (left !== null && (o.from !== 'unassigned' || state.settings.moveLimitAppliesToUnassigned) && o.amount > left[o.from]) {
    return `move limit: at most ${left[o.from]} more people may leave ${o.from} this turn (${state.settings.sectorMoveLimit * 100}% of its workers at the start of the stage)`;
  }
  const t = teacherReason(state, c, level, o.from, o.amount);
  if (t !== '') return t;
  const students = c.jobs[level].students;
  const cap = courseCapacity(state, c, o.course);
  if (students + o.amount > cap) {
    return `too few teachers: ${students + o.amount} ${o.course}-course students would need ${Math.ceil((students + o.amount) / state.settings.courses[o.course].studentsPerTeacher)} ${courseTeacherLevel[o.course]} teachers, teaching has ${c.jobs[courseTeacherLevel[o.course]].teaching}`;
  }
  return '';
}

/**
 * Carries out one country's enrolment orders in the order given. Each is one logged "enrolment" calculation: done =
 * one ledger move into the students place and the year group of this turn grows; refused = no change and the reason
 * in the note. Every order notes that the cost is charged from Phase 6.
 */
export function enrol(state: GameState, countryId: string, orders: readonly EnrolmentOrder[], left: Record<PlaceKey, number> | null = null): EnrolmentResult[] {
  let c: CountryState | null = null;
  for (const x of state.countries) if (x.data.id === countryId) c = x;
  if (c === null) throw new Error(`Unknown country: ${countryId}`);
  const country = c;
  const out: EnrolmentResult[] = [];
  for (const o of orders) {
    const reason = enrolmentReason(state, country, o, left);
    const known = isIn(courseKeys, o.course);
    const level = known ? courseStudentLevel[o.course] : null;
    const inputs = {
      amount: Number.isFinite(o.amount) ? o.amount : 0,
      available: level !== null && isIn(placeKeys, o.from) ? country.jobs[level][o.from] : 0,
      studentsBefore: level !== null ? country.jobs[level].students : 0,
      teachers: known ? country.jobs[courseTeacherLevel[o.course]].teaching : 0,
      studentsPerTeacher: known ? state.settings.courses[o.course].studentsPerTeacher : 0,
      courseLength: known ? state.settings.courses[o.course].length : 0,
    };
    const what = `${String(o.course)} course from ${String(o.from)}, ${o.amount}`;
    const cost = 'cost per student charged from Phase 6';
    if (reason !== '') {
      const e = calculate(state, { rule: 'enrolment', section: '8', subject: countryId, inputs,
        result: { enrolled: 0, refused: 1 }, note: `refused: ${what}: ${reason}` });
      out.push({ order: o, done: false, reason, calcId: e.id });
      continue;
    }
    const lv = level as SkillKey;
    const address = yearGroupAddress(countryId, o.course, state.turn);
    const e = calculate(state, { rule: 'enrolment', section: '8', subject: countryId, inputs,
      result: { enrolled: o.amount, refused: 0, graduationTurn: state.turn + inputs.courseLength }, note: `done: ${what}; ${cost}`,
      moves: [{ from: `${countryId}.workers.${lv}.${o.from}`, to: `${countryId}.workers.${lv}.students`, amount: o.amount, reason: `${o.course}-course enrolment` }],
      sets: [{ address, value: (country.education[o.course][String(state.turn)] ?? 0) + o.amount }] });
    if (left !== null && (o.from !== 'unassigned' || state.settings.moveLimitAppliesToUnassigned)) left[o.from] -= o.amount;
    out.push({ order: o, done: true, reason: '', calcId: e.id });
  }
  return out;
}
