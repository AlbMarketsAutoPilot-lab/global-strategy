// Education (Phase 3 step 5, section 8). Students have their own place in the worker accounts (owner's request):
// skilled-course students are <country>.workers.unskilled.students, expert-course students
// <country>.workers.skilled.students. Each course also keeps its year groups (CountryState.education), which always
// add up to its students place (checkLedger).
//
// Part A: the students place and year groups. Students who die, retire or emigrate during a course leave in
// proportion like any other place, and their year groups shrink in proportion (owner, option 1a, 17 December 2026).
import type { CountryState } from './world-turn1.ts';
import { courseKeys, courseStudentLevel, splitAmount, type CourseKey } from './ledger.ts';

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
