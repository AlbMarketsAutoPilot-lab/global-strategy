// Government staff and budget efficiency (Phase 6 step 2, sections 8 and 11; owner, 22 December 2026). Skilled and expert
// workers in administration, health and teaching are staff; each counts as one person. They make no GDP. Staffing of the
// services (section 11) is used in services.ts, the efficiency from step 3. Artificial intelligence adds to the efficiency, at
// most to 100% (Phase 7 step 4, section 47), so a country at 100% needs fewer administrators to stay there.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import type { PlaceKey } from './ledger.ts';
import { levelOf } from './effects.ts';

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

/** Efficiency that Artificial intelligence adds, before the limit of 100%. */
function efficiencyFromAi(c: CountryState, s: Settings): number {
  const per: number = s.budgetEfficiency.perAiLevel;
  if (!(Number.isFinite(per) && per >= 0)) throw new Error(`budgetEfficiency.perAiLevel must be 0 or more: ${per}`);
  return per * levelOf(c, 'artificialIntelligence');
}

/** Administrators that automatic placement aims for: no more than 100% efficiency takes with the country's Artificial intelligence.
 *  Those already there stay until an order moves them. */
export function administratorsWanted(c: CountryState, s: Settings): number {
  const ai = efficiencyFromAi(c, s);
  const needed = staffNeeded(c, s).administration;
  const { base, fromStaff }: { base: number; fromStaff: number } = s.budgetEfficiency;
  if (ai === 0 || fromStaff === 0) return needed;
  return Math.max(0, Math.ceil(needed * Math.min(1, (1 - base - ai) / fromStaff) - 1e-6));
}

/** Of `skilled` workers without a place, how many go to each staff place: administration first, then health and teaching. */
export function newStaff(c: CountryState, skilled: number, s: Settings): Record<'administration' | 'health' | 'teaching', number> {
  const need = staffNeeded(c, s);
  const administration = Math.min(skilled, Math.max(0, administratorsWanted(c, s) - staffIn(c, 'administration')));
  const teachers = staffIn(c, 'teaching');
  const services = Math.min(skilled - administration, Math.max(0, need.services - staffIn(c, 'health') - teachers));
  // With too few for both, each gets its share of those who come.
  const teaching = Math.min(services, Math.max(0, need.teaching - teachers), Math.ceil(services * s.governmentStaff.teachingShare));
  return { administration, health: services - teaching, teaching };
}

/** Efficiency = 80% + 20% × administration workers ÷ needed + 5% per level of Artificial intelligence, at most 100% (sections 11 and 47). */
export function budgetEfficiency(c: CountryState, s: Settings): { administrators: number; needed: number; fromAi: number; efficiency: number } {
  const { base, fromStaff } = s.budgetEfficiency;
  if (!(base >= 0 && fromStaff >= 0 && base + fromStaff <= 1)) throw new Error('budgetEfficiency must be 0 or more and add up to at most 1');
  const administrators = staffIn(c, 'administration');
  const needed = staffNeeded(c, s).administration;
  const fromAi = efficiencyFromAi(c, s);
  return { administrators, needed, fromAi, efficiency: Math.min(1, base + fromStaff * (needed > 0 ? Math.min(1, administrators / needed) : 1) + fromAi) };
}

/** Stage 3, after all placements. One logged "budgetEfficiency" calculation per country when it changes. */
export function countEfficiency(state: GameState, c: CountryState): void {
  const { base, fromStaff } = state.settings.budgetEfficiency;
  const { administrators, needed, fromAi, efficiency } = budgetEfficiency(c, state.settings);
  if (efficiency === c.budgetEfficiency) return;
  calculate(state, { rule: 'budgetEfficiency', section: '11', subject: c.data.id, inputs: { administrators, needed, base, fromStaff, ...(fromAi > 0 ? { fromAi } : {}) },
    result: { efficiency }, sets: [{ address: `${c.data.id}.budgetEfficiency`, value: efficiency }] });
}
