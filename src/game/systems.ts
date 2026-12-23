// Systems of government and tax rates (Phase 6 step 6, sections 12 and 46; owner, 22 December 2026).
// - The six premade systems and their rules are in settings.systems. Productivity multiplies the production formula next to
//   the science boost, in every sector (formula.ts, effects.ts): where land, ore, the energy need or a demand limit caps output, it
//   means fewer workers, not more output. Services efficiency is used in services.ts.
// - A system is chosen when the game is created (newGame). Later it may change only after a revolt (section 46):
//   country.systemChangeOpen counts the turns left for it, set at the end of a revolt (revolts.ts) and by the military phase;
//   one change closes it.
// - Each country has one tax rate; an order changes it in full, or is refused if it is above the system's highest rate. When
//   a system changes and the rate is above the new limit, the rate drops to that limit in the same calculation.
// Both kinds of order run in stage 2 before the taxes, the system first, so they count in the same turn.
import type { GameState } from './state.ts';
import { systemKeys, type CountryState, type SystemKey } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';

export interface SystemRules {
  highestTaxRate: number;
  productivity: number;
  servicesEfficiency: number;
  freedomScore: number;
  freedomWeight: number;
  revoltThreshold: number;
  /** Extra research points, as a share (science.ts). */
  researchSpeed: number;
  /** Extra new power of the forces for the same money, as a share (forces.ts). */
  militaryProduction: number;
  /** Whether it can declare war only with happiness above 0 (section 46). */
  warNeedsHappiness: boolean;
}

/** The rules of a country's system. */
export const systemRules = (c: CountryState, s: Settings): SystemRules => s.systems[c.system];

/** What the country's system multiplies output by. */
export const productivity = (c: CountryState, s: Settings): number => 1 + systemRules(c, s).productivity;

/** Why this system cannot be used, or ''. */
export function systemProblem(key: string, s: Settings): string {
  if (!(systemKeys as readonly string[]).includes(key)) return `unknown system of government: ${key}`;
  const r: SystemRules = s.systems[key as SystemKey];
  if (!(r.highestTaxRate >= 0 && r.highestTaxRate <= 1)) return `${key}.highestTaxRate must be from 0 to 1: ${r.highestTaxRate}`;
  if (!(r.productivity > -1 && Number.isFinite(r.productivity))) return `${key}.productivity must be above -1: ${r.productivity}`;
  if (!(r.servicesEfficiency >= -1 && Number.isFinite(r.servicesEfficiency))) return `${key}.servicesEfficiency must be -1 or more: ${r.servicesEfficiency}`;
  if (!(r.researchSpeed >= -1 && Number.isFinite(r.researchSpeed))) return `${key}.researchSpeed must be -1 or more: ${r.researchSpeed}`;
  if (!(r.militaryProduction > -1 && Number.isFinite(r.militaryProduction))) return `${key}.militaryProduction must be above -1: ${r.militaryProduction}`;
  return '';
}

/** Why a country cannot have this tax rate, or ''. */
export function rateRefusal(c: CountryState, rate: number, s: Settings): string {
  if (!(Number.isFinite(rate) && rate >= 0 && rate <= 1)) return `the tax rate must be a number from 0 to 1: ${rate}`;
  const { highestTaxRate } = systemRules(c, s);
  return rate > highestTaxRate ? `the highest tax rate of ${c.system} is ${highestTaxRate}: ${rate}` : '';
}

/** Why a country cannot change to this system now, or ''. */
export function systemRefusal(c: CountryState, system: string, s: Settings): string {
  const problem = systemProblem(system, s);
  if (problem !== '') return problem;
  if (system === c.system) return `the country already has ${system}`;
  return c.systemChangeOpen > 0 ? '' : 'a system may be changed only after a revolt';
}

/** What happened to one country's order. */
export interface RuleResult<T> {
  countryId: string;
  order: T;
  done: boolean;
  /** Why it was refused; empty when done. */
  reason: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** Changes a country's tax rate, in full or not at all. One logged "taxRate" calculation. */
export function setTaxRate(state: GameState, c: CountryState, rate: number): RuleResult<number> {
  const id = c.data.id;
  const reason = rateRefusal(c, rate, state.settings);
  const inputs: Record<string, number> = { before: c.taxRate, highest: systemRules(c, state.settings).highestTaxRate };
  if (Number.isFinite(rate)) inputs.order = rate;
  const e = calculate(state, { rule: 'taxRate', section: '12', subject: id, inputs, result: { refused: reason === '' ? 0 : 1 },
    note: reason === '' ? `done: tax rate ${rate}` : `refused: tax rate ${rate}: ${reason}`,
    sets: reason === '' && rate !== c.taxRate ? [{ address: `${id}.taxRate`, value: rate }] : [] });
  return { countryId: id, order: rate, done: reason === '', reason, calcId: e.id };
}

/** Changes a country's system of government, or refuses. One logged "system" calculation, which also lowers a tax rate that
 *  is above the new limit. */
export function setSystem(state: GameState, c: CountryState, system: SystemKey): RuleResult<SystemKey> {
  const id = c.data.id;
  const reason = systemRefusal(c, system, state.settings);
  const inputs: Record<string, number> = { before: systemKeys.indexOf(c.system) + 1, order: systemKeys.indexOf(system) + 1, changeOpen: c.systemChangeOpen, taxRate: c.taxRate };
  const result: Record<string, number> = { refused: reason === '' ? 0 : 1 };
  const sets: { address: string; value: number }[] = [];
  if (reason === '') {
    const highest = state.settings.systems[system].highestTaxRate;
    inputs.highestTaxRate = highest;
    result.taxRate = Math.min(c.taxRate, highest);
    sets.push({ address: `${id}.system`, value: systemKeys.indexOf(system) + 1 }, { address: `${id}.systemChangeOpen`, value: 0 });
    if (result.taxRate !== c.taxRate) sets.push({ address: `${id}.taxRate`, value: result.taxRate });
  }
  const e = calculate(state, { rule: 'system', section: '46', subject: id, inputs, result,
    note: reason === '' ? `done: ${c.system} to ${system}` : `refused: ${system}: ${reason}`, sets });
  return { countryId: id, order: system, done: reason === '', reason, calcId: e.id };
}

/** One country's orders of the turn; none until players and the AI exist. */
export interface RuleOrders {
  system?: SystemKey;
  taxRate?: number;
}

/** Stage 2, before the taxes: each country's orders, the system first, so the tax rate follows the new limit. */
export function systemStage(state: GameState, ordersOf: (countryId: string) => RuleOrders = () => ({})): { systems: RuleResult<SystemKey>[]; taxRates: RuleResult<number>[] } {
  const systems: RuleResult<SystemKey>[] = [];
  const taxRates: RuleResult<number>[] = [];
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o.system !== undefined) systems.push(setSystem(state, c, o.system));
    if (o.taxRate !== undefined) taxRates.push(setTaxRate(state, c, o.taxRate));
  }
  return { systems, taxRates };
}
