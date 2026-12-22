// Government staff and budget efficiency (Phase 6 step 2, sections 8 and 11; owner, 22 December 2026). Skilled and expert
// workers in administration, health and teaching are staff; each counts as one person. They make no GDP. Staffing of the
// services (section 11) is used in services.ts, the efficiency from step 3.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import type { PlaceKey } from './ledger.ts';

/** Skilled and expert workers in a staff place. */
export const staffIn = (c: CountryState, place: PlaceKey): number => c.jobs.skilled[place] + c.jobs.expert[place];

/** Staff a country needs, whole people rounded up. `services` = health and teaching together, of which `teaching` is the
 *  part automatic placement sends to teaching. */
export interface StaffNeeded {
  administration: number;
  services: number;
  teaching: number;
}

export function staffNeeded(c: CountryState, s: Settings): StaffNeeded {
  const g = s.governmentStaff;
  for (const [k, v] of Object.entries(g)) if (!(Number.isFinite(v) && v > 0)) throw new Error(`governmentStaff.${k} must be above 0: ${v}`);
  if (g.teachingShare > 1) throw new Error(`governmentStaff.teachingShare must be at most 1: ${g.teachingShare}`);
  const people = c.people.children + c.people.workingAge + c.people.elderly;
  const services = Math.ceil(people / g.peoplePerServiceWorker);
  return { administration: Math.ceil(people / g.peoplePerAdministrator), services, teaching: Math.round(services * g.teachingShare) };
}

/** Of `skilled` workers without a place, how many go to each staff place: administration first, then health and teaching. */
export function newStaff(c: CountryState, skilled: number, s: Settings): Record<'administration' | 'health' | 'teaching', number> {
  const need = staffNeeded(c, s);
  const administration = Math.min(skilled, Math.max(0, need.administration - staffIn(c, 'administration')));
  const teachers = staffIn(c, 'teaching');
  const services = Math.min(skilled - administration, Math.max(0, need.services - staffIn(c, 'health') - teachers));
  // With too few for both, each gets its share of those who come.
  const teaching = Math.min(services, Math.max(0, need.teaching - teachers), Math.ceil(services * s.governmentStaff.teachingShare));
  return { administration, health: services - teaching, teaching };
}

/** Efficiency = 80% + 20% × administration workers ÷ needed, at most 100% (section 11; the AI part comes with Phase 7). */
export function budgetEfficiency(c: CountryState, s: Settings): { administrators: number; needed: number; efficiency: number } {
  const { base, fromStaff } = s.budgetEfficiency;
  if (!(base >= 0 && fromStaff >= 0 && base + fromStaff <= 1)) throw new Error('budgetEfficiency must be 0 or more and add up to at most 1');
  const administrators = staffIn(c, 'administration');
  const needed = staffNeeded(c, s).administration;
  return { administrators, needed, efficiency: base + fromStaff * (needed > 0 ? Math.min(1, administrators / needed) : 1) };
}

/** Stage 3, after all placements. One logged "budgetEfficiency" calculation per country when it changes. */
export function countEfficiency(state: GameState, c: CountryState): void {
  const { base, fromStaff } = state.settings.budgetEfficiency;
  const { administrators, needed, efficiency } = budgetEfficiency(c, state.settings);
  if (efficiency === c.budgetEfficiency) return;
  calculate(state, { rule: 'budgetEfficiency', section: '11', subject: c.data.id, inputs: { administrators, needed, base, fromStaff },
    result: { efficiency }, sets: [{ address: `${c.data.id}.budgetEfficiency`, value: efficiency }] });
}
