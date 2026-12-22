// Services and infrastructure (Phase 6 step 5, sections 2 and 11; owner, 22 December 2026). Stage 9, after the tourist fees:
// the health, education and infrastructure departments always spend everything they have; a country spends less only by
// lowering a department's share. This spending is not in GDP.
// - Infrastructure = last stock × 95% + tourists' part (tourism.ts, not reduced) + infrastructure money × budget
//   efficiency ÷ geography cost multiplier, rounded down.
// - Geography cost multiplier = 0.75 + 0.25 × (land per person ÷ world land per person), from 0.75 to 2, from the people
//   there are now.
// - Education money that students did not use goes to schools: services, but no student places.
// - Services per person = (health + all education money of this turn, student places included) × budget efficiency ×
//   staffing × (1 + services efficiency of the system of government, systems.ts) ÷ population. The system changes what the
//   money does, not the money; it can lift the total above 100%. It does not count for infrastructure. New every turn, not stored. Staffing = health and teaching staff ÷ needed, at most 1.
// Both values are used by happiness from step 7.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { staffIn, staffNeeded } from './government.ts';
import { roundDown, unitOf } from './ledger.ts';
import type { Settings } from './settings.ts';
import { systemRules } from './systems.ts';

const population = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;

/** km² per person in the whole world. */
export function worldLandPerPerson(state: GameState): number {
  let land = 0;
  let people = 0;
  for (const c of state.countries) { land += c.data.landKm2; people += population(c); }
  return land / people;
}

/** Section 2: how much more (above 1) or less one unit of infrastructure costs in this country. */
export function geographyMultiplier(c: CountryState, worldAverage: number, s: Settings): number {
  const { base, fromLand, highest } = s.geographyCost;
  if (!(base > 0 && fromLand >= 0 && highest >= base)) throw new Error('geographyCost must have base above 0, fromLand 0 or more and highest at least base');
  const people = population(c);
  return people === 0 ? highest : Math.min(highest, base + fromLand * (c.data.landKm2 / people) / worldAverage);
}

/** Health and teaching staff ÷ needed, at most 1 (section 11). */
export function staffing(c: CountryState, s: Settings): number {
  const needed = staffNeeded(c, s).services;
  return needed === 0 ? 1 : Math.min(1, (staffIn(c, 'health') + staffIn(c, 'teaching')) / needed);
}

type Spending = { from: string; to: string; amount: number; reason: string; department: 'health' | 'education' | 'infrastructure' };

/** Spends everything a department has left: what has effect, and what budget efficiency loses. */
function spendAll(state: GameState, c: CountryState, department: Spending['department'], reason: string): { spent: number; effective: number; lost: number; moves: Spending[] } {
  const spent = c.budget[department];
  const effective = roundDown(spent * c.budgetEfficiency, unitOf(state, 'money'));
  const lost = spent - effective;
  const pay = { from: `${c.data.id}.money`, to: 'outside.economy.money', department };
  const moves: Spending[] = [];
  if (effective > 0) moves.push({ ...pay, amount: effective, reason });
  if (lost > 0) moves.push({ ...pay, amount: lost, reason: 'lost to budget efficiency' });
  return { spent, effective, lost, moves };
}

/** Wear, the tourists' part and the infrastructure department's money. One logged "infrastructure" calculation. */
function buildInfrastructure(state: GameState, c: CountryState, worldAverage: number): void {
  const s = state.settings;
  for (const [k, v] of [['tourism.infrastructureShare', s.tourism.infrastructureShare], ['infrastructureWear', s.infrastructureWear]] as const) {
    if (!(v >= 0 && v <= 1)) throw new Error(`${k} must be a number from 0 to 1: ${v}`);
  }
  const before = c.infrastructure;
  const fromTourists = c.output.tourism * s.tourism.infrastructureShare;
  const { spent, effective, lost, moves } = spendAll(state, c, 'infrastructure', 'infrastructure');
  if (before === 0 && fromTourists === 0 && spent === 0) return;
  const multiplier = geographyMultiplier(c, worldAverage, s);
  const infrastructure = roundDown(before * (1 - s.infrastructureWear) + fromTourists + effective / multiplier, unitOf(state, 'money'));
  calculate(state, { rule: 'infrastructure', section: '11', subject: c.data.id,
    inputs: { before, wearRate: s.infrastructureWear, fromTourists, budget: spent, efficiency: c.budgetEfficiency, geographyMultiplier: multiplier },
    result: { infrastructure, effective, lost }, moves,
    sets: infrastructure !== before ? [{ address: `${c.data.id}.infrastructure`, value: infrastructure }] : [] });
}

/** This turn's services. `students` = what the education department paid for student places. One logged "services" calculation. */
function provideServices(state: GameState, c: CountryState, students: number): void {
  const id = c.data.id;
  const health = spendAll(state, c, 'health', 'health services');
  const schools = spendAll(state, c, 'education', 'schools');
  const money = health.spent + schools.spent + students;
  if (money === 0 && c.servicesPerPerson === 0) return;
  const people = population(c);
  const staffed = staffing(c, state.settings);
  const effective = money * c.budgetEfficiency;
  const system = 1 + systemRules(c, state.settings).servicesEfficiency;
  const services = effective * staffed * system;
  const servicesPerPerson = people === 0 ? 0 : services / people;
  calculate(state, { rule: 'services', section: '11', subject: id,
    inputs: { health: health.spent, studentPlaces: students, schools: schools.spent, efficiency: c.budgetEfficiency, staffing: staffed, system, population: people },
    result: { servicesPerPerson, services, lostToEfficiency: money - effective, lostToStaffing: effective - effective * staffed, fromSystem: services - effective * staffed },
    moves: [...health.moves, ...schools.moves],
    sets: servicesPerPerson !== c.servicesPerPerson ? [{ address: `${id}.servicesPerPerson`, value: servicesPerPerson }] : [] });
}

/** Stage 9: infrastructure and services of every country. */
export function servicesStage(state: GameState): void {
  const students = new Map<string, number>();
  for (let i = state.ledger.moves.length - 1; i >= 0 && state.ledger.moves[i].turn === state.turn; i--) {
    const m = state.ledger.moves[i];
    if (m.department === 'education') students.set(m.from, (students.get(m.from) ?? 0) + m.amount);
  }
  const worldAverage = worldLandPerPerson(state);
  for (const c of state.countries) {
    buildInfrastructure(state, c, worldAverage);
    provideServices(state, c, students.get(`${c.data.id}.money`) ?? 0);
  }
}
