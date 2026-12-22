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
import { labourOnlyGdp } from './budget.ts';
import { courseKeys, courseStudentLevel, placeKeys, roundDown, splitAmount, unitOf, type CourseKey, type PlaceKey, type SkillKey } from './ledger.ts';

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
// has ended graduate, then the students already enrolled are paid, then the allocation orders (workforce.ts), then
// enrolment orders. A country that gives no enrolment order gets the default enrolment at the end of the stage.
//
// Costs (Phase 6 step 4, sections 8 and 11; owner, 22 December 2026): a student place costs courses.<course>.costShare of
// last turn's GDP per worker (turn 1: of the labour-only GDP), every turn, paid by the education department. As with mines,
// budget efficiency raises the price: cost ÷ efficiency is paid and the difference is logged as lost. Students who cannot be
// paid go back to work, newest year group first, in one year group the expert course first. Student costs are not in GDP.
// Course teachers are the same people as the teaching staff of government.ts.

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

/** Last turn's GDP ÷ the whole workforce, students included; on turn 1 the labour-only GDP. */
export function gdpPerWorker(state: GameState, c: CountryState): number {
  const workforce = c.workers.unskilled + c.workers.skilled + c.workers.expert;
  return workforce === 0 ? 0 : (state.turn === 1 ? labourOnlyGdp(c, state.settings) : c.gdp) / workforce;
}

/** Cost of one student place per turn before efficiency losses: a share of last turn's GDP ÷ the whole workforce, students
 *  included. */
export function costPerStudent(state: GameState, c: CountryState, course: CourseKey): number {
  const share = state.settings.courses[course].costShare;
  if (!(Number.isFinite(share) && share >= 0)) throw new Error(`courses.${course}.costShare must be 0 or more: ${share}`);
  return share * gdpPerWorker(state, c);
}

/** What the education department pays for these places, efficiency loss included, whole units rounded up. */
export function placesPrice(state: GameState, c: CountryState, course: CourseKey, students: number): number {
  const unit = unitOf(state, 'money');
  return Math.ceil(students * costPerStudent(state, c, course) / c.budgetEfficiency / unit) * unit;
}

/** How many of `wanted` places this much money pays for. */
function affordable(state: GameState, c: CountryState, course: CourseKey, wanted: number, money: number): number {
  if (placesPrice(state, c, course, wanted) <= money) return wanted;
  let n = Math.min(wanted, Math.floor(money * c.budgetEfficiency / costPerStudent(state, c, course)));
  while (n > 0 && placesPrice(state, c, course, n) > money) n--;
  return n;
}

/** The payments for student places: what reaches the places and what budget efficiency loses. */
function placePayments(state: GameState, c: CountryState, price: number): { places: number; lost: number; moves: { from: string; to: string; amount: number; reason: string; department: 'education' }[] } {
  const places = roundDown(price * c.budgetEfficiency, unitOf(state, 'money'));
  const lost = price - places;
  const pay = { from: `${c.data.id}.money`, to: 'outside.economy.money', department: 'education' as const };
  const moves = [];
  if (places > 0) moves.push({ ...pay, amount: places, reason: 'student places' });
  if (lost > 0) moves.push({ ...pay, amount: lost, reason: 'lost to budget efficiency' });
  return { places, lost, moves };
}

/** Stage 3, after graduation: pays the places of the students already enrolled, oldest year group first. From the first
 *  one that cannot be paid, everyone newer goes back to work (unassigned). One logged "studentPlaces" calculation. */
export function payStudents(state: GameState, c: CountryState): void {
  const id = c.data.id;
  const groups: { course: CourseKey; turn: number; students: number }[] = [];
  for (const course of courseKeys) for (const [turn, students] of yearGroups(c, course)) groups.push({ course, turn, students });
  if (groups.length === 0) return;
  groups.sort((a, b) => a.turn - b.turn || courseKeys.indexOf(a.course) - courseKeys.indexOf(b.course));
  const budget = c.budget.education;
  let price = 0;
  let stopped = false;
  const paid: Record<CourseKey, number> = { skilled: 0, expert: 0 };
  const back: Record<CourseKey, number> = { skilled: 0, expert: 0 };
  const sets: { address: string; value: number }[] = [];
  for (const g of groups) {
    const n = stopped ? 0 : affordable(state, c, g.course, g.students, budget - price);
    price += placesPrice(state, c, g.course, n);
    paid[g.course] += n;
    if (n === g.students) continue;
    stopped = true;
    back[g.course] += g.students - n;
    sets.push({ address: yearGroupAddress(id, g.course, g.turn), value: n });
  }
  const p = placePayments(state, c, price);
  calculate(state, { rule: 'studentPlaces', section: '8', subject: id,
    inputs: { educationBudget: budget, efficiency: c.budgetEfficiency, skilledPlaceCost: costPerStudent(state, c, 'skilled'), expertPlaceCost: costPerStudent(state, c, 'expert') },
    result: { skilledPaid: paid.skilled, expertPaid: paid.expert, skilledBackToWork: back.skilled, expertBackToWork: back.expert, places: p.places, lost: p.lost },
    moves: [...p.moves, ...courseKeys.filter((k) => back[k] > 0).map((k) => {
      const place = `${id}.workers.${courseStudentLevel[k]}`;
      return { from: `${place}.students`, to: `${place}.unassigned`, amount: back[k], reason: 'student place not paid, back to work' };
    })],
    sets });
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
  const price = placesPrice(state, c, o.course, o.amount);
  if (price > c.budget.education) return `not enough education money: ${o.amount} places cost ${price} this turn, the department has ${c.budget.education} left`;
  return '';
}

/**
 * Carries out one country's enrolment orders in the order given. Each is one logged "enrolment" calculation: done =
 * one ledger move into the students place, the year group of this turn grows and this turn's places are paid; refused =
 * no change and the reason in the note.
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
    if (reason !== '') {
      const e = calculate(state, { rule: 'enrolment', section: '8', subject: countryId, inputs,
        result: { enrolled: 0, refused: 1 }, note: `refused: ${what}: ${reason}` });
      out.push({ order: o, done: false, reason, calcId: e.id });
      continue;
    }
    const lv = level as SkillKey;
    const address = yearGroupAddress(countryId, o.course, state.turn);
    const p = placePayments(state, country, placesPrice(state, country, o.course, o.amount));
    const e = calculate(state, { rule: 'enrolment', section: '8', subject: countryId, inputs,
      result: { enrolled: o.amount, refused: 0, graduationTurn: state.turn + inputs.courseLength, places: p.places, lost: p.lost }, note: `done: ${what}`,
      moves: [{ from: `${countryId}.workers.${lv}.${o.from}`, to: `${countryId}.workers.${lv}.students`, amount: o.amount, reason: `${o.course}-course enrolment` }, ...p.moves],
      sets: [{ address, value: (country.education[o.course][String(state.turn)] ?? 0) + o.amount }] });
    if (left !== null && (o.from !== 'unassigned' || state.settings.moveLimitAppliesToUnassigned)) left[o.from] -= o.amount;
    out.push({ order: o, done: true, reason: '', calcId: e.id });
  }
  return out;
}

/**
 * Default enrolment (settings.defaultEnrolment), at the end of stage 3, for a country that gave no enrolment order: a share
 * of the workforce starts a course, split between the two courses, only from services and within the move limit (`left`), so
 * no other sector loses anyone; `left` goes down by who leaves. Teachers limit it; expert teachers still needed come from the experts in services. With too
 * little room or money both courses are cut by the same factor. One logged "defaultEnrolment" calculation.
 */
export function enrolByDefault(state: GameState, c: CountryState, left: Record<PlaceKey, number>): void {
  const s = state.settings;
  const { workforceShare, expertShare } = s.defaultEnrolment;
  for (const [k, v] of Object.entries(s.defaultEnrolment)) if (!(v >= 0 && v <= 1)) throw new Error(`defaultEnrolment.${k} must be from 0 to 1: ${v}`);
  const id = c.data.id;
  const budget = c.budget.education;
  const target = Math.floor((c.workers.unskilled + c.workers.skilled + c.workers.expert) * workforceShare);
  if (target === 0 || budget === 0) return;
  checkTeacherSetting(state);
  const wantExpert = Math.round(target * expertShare);
  const perTeacher = s.courses.expert.studentsPerTeacher;
  const studying = c.jobs.skilled.students;
  const experts = c.jobs.expert;
  const newTeachers = (n: number): number => (n === 0 ? 0 : Math.max(0, Math.ceil((studying + n) / perTeacher) - experts.teaching));
  let skilled = Math.min(target - wantExpert, c.jobs.unskilled.services, Math.max(0, courseCapacity(state, c, 'skilled') - c.jobs.unskilled.students));
  let expert = Math.min(wantExpert, c.jobs.skilled.services, Math.max(0, (experts.teaching + experts.services) * perTeacher - studying));
  const cut = (factor: number): void => {
    if (factor >= 1) return;
    skilled = Math.floor(skilled * factor);
    expert = Math.floor(expert * factor);
  };
  const price = (): number => placesPrice(state, c, 'skilled', skilled) + placesPrice(state, c, 'expert', expert);
  const leaving = (): number => skilled + expert + newTeachers(expert);
  if (leaving() > left.services) cut(left.services / leaving());
  while (leaving() > left.services && expert > 0) expert--; // teachers are whole people
  if (price() > budget) cut(budget / price());
  while (price() > budget && skilled + expert > 0) { if (expert > 0) expert--; else skilled--; } // payments are rounded up
  if (skilled + expert === 0) return;
  const teachers = newTeachers(expert);
  left.services -= leaving();
  const p = placePayments(state, c, price());
  const moves: { from: string; to: string; amount: number; reason: string; department?: 'education' }[] = [];
  const sets: { address: string; value: number }[] = [];
  if (teachers > 0) moves.push({ from: `${id}.workers.expert.services`, to: `${id}.workers.expert.teaching`, amount: teachers, reason: 'expert-course teachers' });
  for (const [course, n] of [['skilled', skilled], ['expert', expert]] as const) {
    if (n === 0) continue;
    const level = `${id}.workers.${courseStudentLevel[course]}`;
    moves.push({ from: `${level}.services`, to: `${level}.students`, amount: n, reason: `${course}-course enrolment, default` });
    sets.push({ address: yearGroupAddress(id, course, state.turn), value: (c.education[course][String(state.turn)] ?? 0) + n });
  }
  moves.push(...p.moves);
  calculate(state, { rule: 'defaultEnrolment', section: '8', subject: id,
    inputs: { target, expertShare, mayLeaveServices: left.services, educationBudget: budget, efficiency: c.budgetEfficiency,
      skilledPlaceCost: costPerStudent(state, c, 'skilled'), expertPlaceCost: costPerStudent(state, c, 'expert') },
    result: { skilled, expert, expertTeachers: teachers, places: p.places, lost: p.lost }, moves, sets });
}
