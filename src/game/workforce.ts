// Workforce allocation (Phase 3 step 4, section 8; stage 3 of section 41). The player or the AI gives orders that move
// workers of one level from one place (unassigned or a sector) to another. Each order is checked against the rules
// of section 8 and either carried out in full through the ledger or refused in full with a reason; both are logged.
//
// Rules:
// - only the jobs a level may do (section 8 table; the 9 economic sectors by the owner, 22 December 2026): unskilled in
//   every economic sector except manufacturing and finance, and in the military; skilled in all 9, the military,
//   administration, health and teaching (skilled-course teachers); expert everywhere. Going back to unassigned is always
//   allowed;
// - the students place is not a job: allocation orders never move workers into or out of it (Phase 3 step 5);
// - never more workers than the place holds (no over-allocation);
// - teachers may leave teaching only while those left are enough for their course's students (Phase 3 step 5);
// - at most settings.sectorMoveLimit (20%) of a sector's workers leave it per turn, all levels together, measured at
//   the start of stage 3 and rounded down; unassigned workers are not limited unless
//   settings.moveLimitAppliesToUnassigned (OPEN, false).
// Workers still unassigned after the orders are placed automatically (settings.unassignedWorkers "autoPlace", Phase 5
// steps 1, 3 and 4) first the government staff still needed (government.ts, Phase 6 step 2),
// then down the priority list settings.placementOrder: unskilled in farming until the country feeds itself, then
// the free jobs of the other sectors (jobs.ts), then farming for export (farming.ts), everyone else in services.
// Last, a country that gave no enrolment order gets the default enrolment (education.ts, Phase 6 step 4). Until players and
// the AI exist (later phases) there are no orders.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { expectedMetals } from './metals.ts';
import { dugLastTurn, placeSoldiers } from './forces.ts';
import { placeScientists, type MetalsFor } from './science.ts';
import { calculate } from './calclog.ts';
import { economicSectorKeys, placeKeys, sectorKeys, skillKeys, type EconomicSectorKey, type PlaceKey, type SectorKey, type SkillKey } from './ledger.ts';
import { newFarmers, type NewFarmers } from './farming.ts';
import { sectorWorkers, type Skills } from './formula.ts';
import { countEfficiency, newStaff } from './government.ts';
import { demandLimits } from './demand.ts';
import { energyNeed, fillFreeJobs, type Joining } from './jobs.ts';
import { basePrices, type Prices } from './prices.ts';
import type { Settings } from './settings.ts';
import { enrol, enrolByDefault, graduate, payStudents, teacherReason, type EnrolmentOrder, type EnrolmentResult } from './education.ts';

/** The sectors each level may work in (section 8 table). */
export const allowedSectors: Record<SkillKey, readonly SectorKey[]> = {
  unskilled: ['agriculture', 'industry', 'energy', 'mining', 'services', 'tourism', 'trade', 'military'],
  skilled: [...economicSectorKeys, 'military', 'administration', 'teaching', 'health'],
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

/** The placement list, checked: every economic sector exactly once. */
function placementOrder(s: Settings): readonly EconomicSectorKey[] {
  const order: readonly EconomicSectorKey[] = s.placementOrder;
  if (order.length !== economicSectorKeys.length || !economicSectorKeys.every((k) => order.includes(k))) {
    throw new Error('placementOrder must list each economic sector exactly once');
  }
  return order;
}

/** Of these workers, those whose level may work in the sector. */
function allowed(w: Skills, place: SectorKey): Skills {
  const out: Skills = { ...w };
  for (const k of skillKeys) if (!allowedSectors[k].includes(place)) out[k] = 0;
  return out;
}

/** Places a country's unassigned workers (settings.unassignedWorkers) down the priority list. One logged
 *  "autoPlacement" calculation when there is anyone to place. `farmers` = how many of them should farm; those for
 *  export come just before services, so they never take a worker from a free job. */
function placeUnassigned(state: GameState, c: CountryState, farmers: NewFarmers, base: Prices): void {
  const s = state.settings;
  const id = c.data.id;
  const order = placementOrder(s);
  const left = sectorWorkers(c, 'unassigned');
  if (left.unskilled + left.skilled + left.expert === 0) return;
  const inputs: Record<string, number> = { newFarmersWanted: farmers.own, forExportWanted: farmers.forExport };
  for (const k of skillKeys) inputs[`${k}Unassigned`] = left[k];
  const result: Record<string, number> = { agriculture: 0, services: 0 };
  const moves: { from: string; to: string; amount: number; reason: string }[] = [];
  const put = (place: SectorKey, go: Skills, reason: string): void => {
    for (const k of skillKeys) {
      if (go[k] === 0) continue;
      left[k] -= go[k];
      result[place] = (result[place] ?? 0) + go[k];
      moves.push({ from: `${id}.workers.${k}.unassigned`, to: `${id}.workers.${k}.${place}`, amount: go[k], reason });
    }
  };
  for (const [place, n] of Object.entries(newStaff(c, left.skilled, s))) put(place as SectorKey, { unskilled: 0, skilled: n, expert: 0 }, 'automatic placement, government staff');
  const joining: Joining = {};
  /** Who joins the power plants. Their need depends on the jobs still to be filled in the sectors after them, and those get
   *  who is left; three passes settle it, the last one on the side of enough energy. */
  const powerWorkers = (offered: Skills): Skills => {
    const limits = demandLimits(state, c);
    let go: Skills = { unskilled: 0, skilled: 0, expert: 0 };
    for (let pass = 0; pass < 3; pass++) {
      const rest: Skills = { unskilled: left.unskilled - go.unskilled, skilled: left.skilled - go.skilled, expert: left.expert - go.expert };
      const all: Joining = { ...joining };
      for (const k of order.slice(order.indexOf('energy') + 1)) {
        if (k === 'services') break;
        if (k === 'agriculture') continue;
        const w = fillFreeJobs(state, c, k, allowed(rest, k), base, 0);
        all[k] = w;
        for (const l of skillKeys) rest[l] -= w[l];
      }
      go = fillFreeJobs(state, c, 'energy', offered, base, energyNeed(state, c, base, limits, all));
    }
    return go;
  };
  for (const place of order) {
    let go: Skills;
    if (place === 'services') {
      put('agriculture', { unskilled: Math.min(left.unskilled, farmers.forExport), skilled: 0, expert: 0 }, 'automatic placement, farming for export');
      go = { ...left };
    } else if (place === 'agriculture') go = { unskilled: Math.min(left.unskilled, farmers.own), skilled: 0, expert: 0 };
    else {
      const offered = allowed(left, place);
      go = place === 'energy' ? powerWorkers(offered) : fillFreeJobs(state, c, place, offered, base, 0);
      joining[place] = go;
    }
    put(place, go, 'automatic placement');
  }
  calculate(state, { rule: 'autoPlacement', section: '8', subject: id, inputs, result, moves });
}

/** Orders for each country; none until players and the AI exist. */
export type OrdersOf = (countryId: string) => readonly WorkforceOrder[];
const noOrders: OrdersOf = () => [];
/** Enrolment orders for each country: null = no order, so the default enrolment; an empty list = enrol nobody. */
export type EnrolmentOf = (countryId: string) => readonly EnrolmentOrder[] | null;
const noEnrolment: EnrolmentOf = () => null;

/**
 * Stage 3 (section 41), country by country: graduation (Phase 3 step 5), then the student places already taken are paid (Phase 6 step 4), then the allocation orders, then the
 * enrolment orders; then, when every country has given its orders, the automatic placement of whoever is still unassigned, the default enrolment, the budget efficiency that follows from the staff, and the default scientists (Phase 7 step 2; not in a country that gave an order into or out of research). Soldiers (Phase 12 step 1; not after an order into or out of the military) come from the unassigned before the automatic placement, then last from services. The 20% move limit counts allocation and enrolment together, from the place sizes after
 * graduation. Returns what happened to each order.
 */
export function workforceStage(state: GameState, ordersOf: OrdersOf = noOrders, enrolmentOf: EnrolmentOf = noEnrolment, metalsFor: MetalsFor = expectedMetals(state)): { orders: OrderResult[]; enrolment: EnrolmentResult[] } {
  const all: OrderResult[] = [];
  const enrolled: EnrolmentResult[] = [];
  const byDefault: [CountryState, Record<PlaceKey, number>][] = [];
  const byDefaultScience: [CountryState, Record<PlaceKey, number>][] = [];
  const byDefaultSoldiers: [CountryState, Record<PlaceKey, number>][] = [];
  const dug = dugLastTurn(state);
  const base = basePrices(state); // for the free jobs of the mines
  for (const c of state.countries) {
    graduate(state, c);
    payStudents(state, c);
    const orders = ordersOf(c.data.id);
    const enrolment = enrolmentOf(c.data.id);
    const left = moveAllowance(state, c);
    if (enrolment === null) byDefault.push([c, left]);
    const ownResearch = orders.some((o) => o.from === 'research' || o.to === 'research') || (enrolment ?? []).some((o) => o.from === 'research');
    if (!ownResearch) byDefaultScience.push([c, left]);
    const ownMilitary = orders.some((o) => o.from === 'military' || o.to === 'military') || (enrolment ?? []).some((o) => o.from === 'military');
    if (!ownMilitary) byDefaultSoldiers.push([c, left]);
    if (orders.length > 0) for (const r of allocate(state, c.data.id, orders, left)) all.push(r);
    if (enrolment !== null && enrolment.length > 0) for (const r of enrol(state, c.data.id, enrolment, left)) enrolled.push(r);
  }
  const mode: string = state.settings.unassignedWorkers;
  if (mode !== 'wait' && mode !== 'autoPlace') throw new Error(`Unknown unassignedWorkers: ${mode}`);
  if (mode === 'autoPlace') {
    for (const [c, left] of byDefaultSoldiers) placeSoldiers(state, c, 'unassigned', left, dug.get(c.data.id) ?? {});
    const farmers = newFarmers(state.countries, state.settings); // after every country's orders: export farming is shared by the world
    for (const c of state.countries) placeUnassigned(state, c, farmers.get(c.data.id) as NewFarmers, base);
  }
  for (const [c, left] of byDefault) enrolByDefault(state, c, left);
  for (const c of state.countries) countEfficiency(state, c);
  for (const [c, left] of byDefaultScience) placeScientists(state, c, left, metalsFor(c.data.id));
  for (const [c, left] of byDefaultSoldiers) placeSoldiers(state, c, 'services', left, dug.get(c.data.id) ?? {});
  return { orders: all, enrolment: enrolled };
}
