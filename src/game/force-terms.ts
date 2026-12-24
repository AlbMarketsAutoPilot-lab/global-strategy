// The fixed terms of the seven forces (Phase 12 step 1, sections 11 and 48; owner, 23 December 2026): price, soldiers, upkeep and
// who may use which force. Only type imports, so that calclog.ts can check an upkeep payment against them.
import type { Settings } from './settings.ts';
import type { CountryState, ForceKey } from './world-turn1.ts';

export type Forces = Record<ForceKey, number>;

export const noForces = (): Forces => ({ ground: 0, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 });

/** The rule, the reason and the only shape of the one payment for the army that no department makes. */
export const upkeepRule = 'forcesUpkeep';
export const upkeepReason = 'upkeep of the forces';

const keys = (f: Forces): ForceKey[] => Object.keys(f) as ForceKey[];

/** All forces together, units of power. */
export const totalPower = (f: Forces): number => keys(f).reduce((n, k) => n + f[k], 0);

/** Soldiers that this much power needs. */
export const soldiersFor = (f: Forces, s: Settings): number => keys(f).reduce((n, k) => n + f[k] * s.forces.kinds[k].soldiers, 0);

/** A year's upkeep, whole money units rounded up. It follows the list price: no efficiency, system or science changes it. */
export function upkeepOf(f: Forces, s: Settings): number {
  const share: number = s.forces.upkeepShare;
  if (!(share >= 0 && share <= 1)) throw new Error(`forces.upkeepShare must be from 0 to 1: ${share}`);
  const exact = keys(f).reduce((n, k) => n + f[k] * s.forces.kinds[k].price, 0) * share;
  const near = Math.round(exact);
  return Math.abs(exact - near) <= 1e-9 * Math.max(1, exact) ? near : Math.ceil(exact);
}

/** What a country pays with this much money, and the forces it keeps: with too little, all are cut by the same share, rounded down. */
export function upkeepPlan(c: CountryState, s: Settings, money: number): { due: number; paid: number; kept: Forces } {
  const due = upkeepOf(c.forces, s);
  if (money >= due) return { due, paid: due, kept: { ...c.forces } };
  const kept = { ...c.forces };
  for (const k of keys(kept)) kept[k] = Math.floor((kept[k] * money) / due);
  return { due, paid: upkeepOf(kept, s), kept };
}

/** Of these forces, the units that there are soldiers for: all forces cut alike. */
export function manned(c: CountryState, f: Forces, s: Settings): Forces {
  const out = { ...f };
  const need = soldiersFor(out, s);
  const there = soldiersOf(c);
  if (there < need) for (const k of keys(out)) out[k] = Math.floor((out[k] * there) / need);
  return out;
}

/** People in the military, all skill levels. */
export const soldiersOf = (c: CountryState): number => c.jobs.unskilled.military + c.jobs.skilled.military + c.jobs.expert.military;
