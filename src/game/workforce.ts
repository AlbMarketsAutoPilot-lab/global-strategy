// Workforce allocation (Phase 3 step 4, section 8; stage 3 of section 41). The player or the AI gives orders that move
// workers of one level from one place (unassigned or a sector) to another. Each order is checked against the rules
// of section 8 and either carried out in full through the ledger or refused in full with a reason; both are logged.
//
// Rules:
// - only the jobs a level may do (section 8 table; the 9 economic sectors by the owner, 22 December 2026): unskilled in
//   every economic sector except manufacturing and finance, and in the military; skilled in all 9, the military,
//   administration and teaching (skilled-course teachers); expert everywhere. Going back to unassigned is always
//   allowed;
// - the students place is not a job: allocation orders never move workers into or out of it (Phase 3 step 5);
// - never more workers than the place holds (no over-allocation);
// - teachers may leave teaching only while those left are enough for their course's students (Phase 3 step 5);
// - at most settings.sectorMoveLimit (20%) of a sector's workers leave it per turn, all levels together, measured at
//   the start of stage 3 and rounded down; unassigned workers are not limited unless
//   settings.moveLimitAppliesToUnassigned (OPEN, false).
// Workers still unassigned after the orders are placed automatically (settings.unassignedWorkers "autoPlace", Phase 5
// step 1): unskilled in farming up to the wanted number of farmers (farming.ts), everyone else in services.
// Until players and the AI exist (later phases) there are no orders and no enrolment.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { economicSectorKeys, placeKeys, sectorKeys, skillKeys, type PlaceKey, type SectorKey, type SkillKey } from './ledger.ts';
import { farmersWanted, newFarmers } from './farming.ts';
import { enrol, graduate, teacherReason, type EnrolmentOrder, type EnrolmentResult } from './education.ts';

/** The sectors each level may work in (section 8 table). */
export const allowedSectors: Record<SkillKey, readonly SectorKey[]> = {
  unskilled: ['agriculture', 'industry', 'energy', 'mining', 'services', 'tourism', 'trade', 'military'],
  skilled: [...economicSectorKeys, 'military', 'administration', 'teaching'],
  expert: sectorKeys,
};

/** One order: move `amount` workers of `level` from one place to another. */
export interface WorkforceOrder {
  level: SkillKey;
  from: PlaceKey;
  to: PlaceKey;
  amount: number;
}

/** What happened to one order. */
export interface OrderResult {
  order: WorkforceOrder;
  done: boolean;
  /** Why it was refused; empty when done. */
  reason: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

const isIn = (list: readonly string[], x: unknown): boolean => typeof x === 'string' && list.includes(x);

/** Workers in each place, all levels together. */
function placeTotals(c: CountryState): Record<PlaceKey, number> {
  const t = {} as Record<PlaceKey, number>;
  for (const p of placeKeys) {
    let n = 0;
    for (const k of skillKeys) n += c.jobs[k][p];
    t[p] = n;
  }
  return t;
}

function limited(state: GameState, p: PlaceKey): boolean {
  return p !== 'unassigned' || state.settings.moveLimitAppliesToUnassigned;
}

/** Why an order must be refused, or '' if it may be carried out. `left` = how many may still leave each place. */
export function refusalReason(state: GameState, c: CountryState, o: WorkforceOrder, left: Record<PlaceKey, number>): string {
  if (!isIn(skillKeys, o.level)) return `unknown level: ${String(o.level)}`;
  if (!isIn(placeKeys, o.from)) return `unknown place: ${String(o.from)}`;
  if (!isIn(placeKeys, o.to)) return `unknown place: ${String(o.to)}`;
  if (o.from === 'students' || o.to === 'students') return 'students enter and leave their place only by enrolment and graduation (education)';
  if (o.from === o.to) return `from and to are the same place: ${o.from}`;
  if (!Number.isSafeInteger(o.amount) || o.amount <= 0) return `amount must be a whole number of people, more than 0: ${o.amount}`;
  if (o.to !== 'unassigned' && !allowedSectors[o.level].includes(o.to)) return `${o.level} workers cannot work in ${o.to} (section 8)`;
  const has = c.jobs[o.level][o.from];
  if (o.amount > has) return `over-allocation: ${o.amount} ${o.level} workers asked, ${o.from} has ${has}`;
  if (limited(state, o.from) && o.amount > left[o.from]) {
    return `move limit: at most ${left[o.from]} more people may leave ${o.from} this turn (${state.settings.sectorMoveLimit * 100}% of its workers at the start of the stage)`;
  }
  return teacherReason(state, c, o.level, o.from, o.amount);
}

/**
 * Carries out one country's orders in the order given. Each order is one logged calculation ("workforceAllocation",
 * section 8): done = one ledger move; refused = no change and the reason in the entry's note. The 20% limit counts
 * all orders of the turn together, from the sector sizes before the first order.
 */
export function allocate(state: GameState, countryId: string, orders: readonly WorkforceOrder[], shared: Record<PlaceKey, number> | null = null): OrderResult[] {
  let c: CountryState | null = null;
  for (const x of state.countries) if (x.data.id === countryId) c = x;
  if (c === null) throw new Error(`Unknown country: ${countryId}`);
  const country = c;
  const left = shared ?? moveAllowance(state, country);
  const out: OrderResult[] = [];
  for (const o of orders) {
    const reason = refusalReason(state, country, o, left);
    const levelIndex = skillKeys.indexOf(o.level);
    const inputs = {
      amount: Number.isFinite(o.amount) ? o.amount : 0,
      available: levelIndex >= 0 && isIn(placeKeys, o.from) ? country.jobs[o.level][o.from] : 0,
      mayStillLeave: isIn(placeKeys, o.from) ? left[o.from] : 0,
      sectorMoveLimit: state.settings.sectorMoveLimit,
    };
    const what = `${String(o.level)} ${String(o.from)} → ${String(o.to)}, ${o.amount}`;
    if (reason !== '') {
      const e = calculate(state, { rule: 'workforceAllocation', section: '8', subject: countryId, inputs,
        result: { moved: 0, refused: 1 }, note: `refused: ${what}: ${reason}` });
      out.push({ order: o, done: false, reason, calcId: e.id });
      continue;
    }
    const e = calculate(state, { rule: 'workforceAllocation', section: '8', subject: countryId, inputs,
      result: { moved: o.amount, refused: 0 }, note: `done: ${what}`,
      moves: [{ from: `${countryId}.workers.${o.level}.${o.from}`, to: `${countryId}.workers.${o.level}.${o.to}`,
        amount: o.amount, reason: 'workforce allocation' }] });
    if (limited(state, o.from)) left[o.from] -= o.amount;
    out.push({ order: o, done: true, reason: '', calcId: e.id });
  }
  return out;
}

/** How many people may leave each place this turn: settings.sectorMoveLimit of its workers now, rounded down. */
export function moveAllowance(state: GameState, c: CountryState): Record<PlaceKey, number> {
  const start = placeTotals(c);
  const left = {} as Record<PlaceKey, number>;
  for (const p of placeKeys) left[p] = Math.floor(start[p] * state.settings.sectorMoveLimit + 1e-9);
  return left;
}

/** Places a country's unassigned workers (settings.unassignedWorkers). One logged "autoPlacement" calculation when there
 *  is anyone to place. */
function placeUnassigned(state: GameState, c: CountryState): void {
  const s = state.settings;
  if (s.unassignedWorkers === 'wait') return;
  if (s.unassignedWorkers !== 'autoPlace') throw new Error(`Unknown unassignedWorkers: ${String(s.unassignedWorkers)}`);
  const id = c.data.id;
  const farmers = newFarmers(c, s);
  const inputs: Record<string, number> = { farmersWanted: farmersWanted(c, s).wanted };
  const moves: { from: string; to: string; amount: number; reason: string }[] = [];
  let services = 0;
  for (const k of skillKeys) {
    const idle = c.jobs[k].unassigned;
    inputs[`${k}Unassigned`] = idle;
    const from = `${id}.workers.${k}.unassigned`;
    const farm = k === 'unskilled' ? farmers : 0;
    if (farm > 0) moves.push({ from, to: `${id}.workers.${k}.agriculture`, amount: farm, reason: 'automatic placement' });
    if (idle > farm) moves.push({ from, to: `${id}.workers.${k}.services`, amount: idle - farm, reason: 'automatic placement' });
    services += idle - farm;
  }
  if (moves.length === 0) return;
  calculate(state, { rule: 'autoPlacement', section: '8', subject: id, inputs, result: { agriculture: farmers, services }, moves });
}

/** Orders for each country; none until players and the AI exist. */
export type OrdersOf = (countryId: string) => readonly WorkforceOrder[];
const noOrders: OrdersOf = () => [];
/** Enrolment orders for each country; none (enrolment 0) until a player or the AI chooses. */
export type EnrolmentOf = (countryId: string) => readonly EnrolmentOrder[];
const noEnrolment: EnrolmentOf = () => [];

/**
 * Stage 3 (section 41), country by country: graduation (Phase 3 step 5), then the allocation orders, then the
 * enrolment orders, then the automatic placement of whoever is still unassigned. The 20% move limit counts allocation and enrolment together, from the place sizes after
 * graduation. Returns what happened to each order.
 */
export function workforceStage(state: GameState, ordersOf: OrdersOf = noOrders, enrolmentOf: EnrolmentOf = noEnrolment): { orders: OrderResult[]; enrolment: EnrolmentResult[] } {
  const all: OrderResult[] = [];
  const enrolled: EnrolmentResult[] = [];
  for (const c of state.countries) {
    graduate(state, c);
    const orders = ordersOf(c.data.id);
    const enrolment = enrolmentOf(c.data.id);
    if (orders.length > 0 || enrolment.length > 0) {
      const left = moveAllowance(state, c);
      if (orders.length > 0) for (const r of allocate(state, c.data.id, orders, left)) all.push(r);
      if (enrolment.length > 0) for (const r of enrol(state, c.data.id, enrolment, left)) enrolled.push(r);
    }
    placeUnassigned(state, c);
  }
  return { orders: all, enrolment: enrolled };
}
