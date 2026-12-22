// Accounting and rounding (Phase 2 step 3, section 42 rule 3): every amount of money, resource, worker and debt is
// accounted for and nothing is counted twice. The only way to change one is a recorded move: from one account to
// another, with an amount and a reason. Amounts that enter or leave the game go through named outside accounts, so
// the total of each kind across all accounts never changes.
//
// Account addresses (plain text, saved with the game):
//   <country>.money   <country>.debt   <country>.stocks.<resource or food>   <country>.workers.<skill>.<place>
//   (place = unassigned, one of the 14 workplaces, or students; Phase 3 step 4, approved by the owner on 17 December
//   2026; 13 instead of 7 since Phase 5 step 1, owner, 22 December 2026; students added in Phase 3 step 5, owner's request: students have their own place in the account)
//   alliance.<id>.budget
//   outside.<name>.<kind>   e.g. outside.nature.coalKt, outside.population.workers
import type { GameState } from './state.ts';
import type { CountryState, DepartmentKey, GoodKey } from './world-turn1.ts';
import { goodKeys } from './world-turn1.ts';

/** The fixed list of outside accounts. Any other name is refused; new ones are added only with the owner's approval. */
export const outsideNames = [
  'nature', //     resources extracted from nature or returned to it; food grown, and food nobody bought
  'economy', //    money created by production or spent outside the game's accounts
  'population', // workers who join or leave the workforce (births, deaths, ageing)
  'credit', //     debt taken on or repaid
  'migration', //  workers moving between countries (emigration, immigration); nets to 0 every turn (owner, 17 December 2026)
  'use', //        resources used up by sectors, the military, research or wonders, and food eaten (owner, 22 December 2026)
] as const;
export type OutsideName = (typeof outsideNames)[number];

export const skillKeys = ['unskilled', 'skilled', 'expert'] as const;
export type SkillKey = (typeof skillKeys)[number];

/** The 9 economic sectors of section 6: the ones that produce output. */
export const economicSectorKeys = [
  'agriculture', 'industry', 'manufacturing', 'energy', 'mining', 'services', 'tourism', 'trade', 'finance',
] as const;
export type EconomicSectorKey = (typeof economicSectorKeys)[number];

/** The 14 workplaces workers are allocated to: the 9 economic sectors and 5 public ones (health since Phase 6 step 2; section 8; Phase 5 step 1,
 *  owner, 22 December 2026; 7 before). */
export const sectorKeys = [...economicSectorKeys, 'military', 'administration', 'research', 'teaching', 'health'] as const;
export type SectorKey = (typeof sectorKeys)[number];

/** Where a worker of one level can be: not yet allocated, in one sector, or studying (Phase 3 step 5). Students
 *  count in their level but hold no job; they enter and leave this place only by enrolment and graduation (and, like
 *  every place, by deaths, retirement and emigration in proportion; owner, option 1a, 17 December 2026). */
export const placeKeys = ['unassigned', ...sectorKeys, 'students'] as const;
export type PlaceKey = (typeof placeKeys)[number];

/** The two courses of section 8, named by the level their graduates reach (Phase 3 step 5). */
export const courseKeys = ['skilled', 'expert'] as const;
export type CourseKey = (typeof courseKeys)[number];
/** The level a course's students come from (section 8): unskilled for the skilled course, skilled for the expert. */
export const courseStudentLevel: Record<CourseKey, SkillKey> = { skilled: 'unskilled', expert: 'skilled' };

/** Workers of one level in each place. */
export type Places = Record<PlaceKey, number>;

/** Places with everyone unassigned. */
export function allUnassigned(count: number): Places {
  const p = { unassigned: count } as Places;
  for (const k of sectorKeys) p[k] = 0;
  p.students = 0;
  return p;
}

/** Sum of the workers of one level across its places. */
export function placesTotal(p: Places): number {
  let t = 0;
  for (const k of placeKeys) t += p[k];
  return t;
}

/** Takes a number of workers from one level's places in proportion to what each place holds, in whole people
 *  (splitAmount), never more than a place holds. Phase 3 step 4 (owner, 17 December 2026): deaths, retirement and
 *  emigration leave every place of their level in proportion. */
export function takeFromPlaces(places: Places, count: number): Places {
  const total = placesTotal(places);
  if (!Number.isSafeInteger(count) || count < 0 || count > total) throw new Error(`Cannot take ${count} of ${total} workers`);
  const out = allUnassigned(0);
  if (count === 0) return out;
  const shares: number[] = [];
  for (const k of placeKeys) shares.push(places[k] / total);
  const parts = splitAmount(count, shares, 1);
  for (let i = 0; i < placeKeys.length; i++) out[placeKeys[i]] = parts[i];
  return out;
}

/** Keeps a country's level totals and workforce equal to the sum of its places. */
function syncWorkers(c: CountryState): void {
  for (const k of skillKeys) c.workers[k] = placesTotal(c.jobs[k]);
  c.workforce = c.workers.unskilled + c.workers.skilled + c.workers.expert;
}

/** What an account holds. Both sides of a move must hold the same kind. */
export type Kind = 'money' | 'debt' | 'workers' | GoodKey;

/** One recorded change. */
export interface Move {
  /** Unique, counted from 1 for the whole game: the same move is never counted twice. */
  id: number;
  turn: number;
  kind: Kind;
  from: string;
  to: string;
  /** Always more than 0 and a whole multiple of the kind's rounding unit. */
  amount: number;
  reason: string;
  /** The department that pays, for every payment from a country's money made by a calculation (departments.ts). */
  department?: DepartmentKey;
  /** The calculation that made this move (calclog.ts). Every move made in a turn must have one (checkCalcLog). */
  calcId?: number;
}

/** The record of moves and the balances of the outside accounts. */
export interface Ledger {
  nextId: number;
  moves: Move[];
  /** Outside account balances by address. A missing address is 0. They may go below 0: that records how much
   *  entered the game from outside. */
  outside: Record<string, number>;
}

export function newLedger(): Ledger {
  return { nextId: 1, moves: [], outside: {} };
}

/** The game state: the ledger is kept in it (state.ledger). */
export type Accounts = GameState;

function isKind(k: string): k is Kind {
  return k === 'money' || k === 'debt' || k === 'workers' || (goodKeys as readonly string[]).includes(k);
}

interface Slot {
  kind: Kind;
  outside: boolean;
  get(): number;
  set(v: number): void;
  /** Country whose workforce must follow its workers. */
  workersOf?: CountryState;
}

function findCountry(state: Accounts, id: string): CountryState {
  for (const c of state.countries) if (c.data.id === id) return c;
  throw new Error(`Unknown country in account: ${id}`);
}

function resolve(state: Accounts, address: string): Slot {
  const p = address.split('.');
  if (p[0] === 'outside') {
    if (p.length !== 3 || !(outsideNames as readonly string[]).includes(p[1]) || !isKind(p[2])) {
      throw new Error(`Unknown outside account: ${address}`);
    }
    const o = state.ledger.outside;
    return { kind: p[2], outside: true, get: () => o[address] ?? 0, set: (v) => { o[address] = v; } };
  }
  if (p[0] === 'alliance') {
    if (p.length !== 3 || p[2] !== 'budget') throw new Error(`Unknown alliance account: ${address}`);
    let a = null;
    for (const x of state.alliances) if (x.id === p[1]) a = x;
    if (a === null) throw new Error(`Unknown alliance in account: ${address}`);
    const al = a;
    return { kind: 'money', outside: false, get: () => al.budget, set: (v) => { al.budget = v; } };
  }
  const c = findCountry(state, p[0]);
  if (p.length === 2 && p[1] === 'money') {
    return { kind: 'money', outside: false, get: () => c.money, set: (v) => { c.money = v; } };
  }
  if (p.length === 2 && p[1] === 'debt') {
    return { kind: 'debt', outside: false, get: () => c.debt, set: (v) => { c.debt = v; } };
  }
  if (p.length === 3 && p[1] === 'stocks' && (goodKeys as readonly string[]).includes(p[2])) {
    const r = p[2] as GoodKey;
    return { kind: r, outside: false, get: () => c.stocks[r], set: (v) => { c.stocks[r] = v; } };
  }
  if (p.length === 4 && p[1] === 'workers' && (skillKeys as readonly string[]).includes(p[2]) && (placeKeys as readonly string[]).includes(p[3])) {
    const s = p[2] as SkillKey;
    const pl = p[3] as PlaceKey;
    return { kind: 'workers', outside: false, get: () => c.jobs[s][pl], set: (v) => { c.jobs[s][pl] = v; }, workersOf: c };
  }
  throw new Error(`Unknown account: ${address}`);
}

/** Current balance of one account. */
export function balance(state: Accounts, address: string): number {
  return resolve(state, address).get();
}

/** The rounding unit of a kind (settings.roundingUnit; workers are whole people). */
export function unitOf(state: Accounts, kind: Kind): number {
  const u = kind === 'workers' ? 1
    : kind === 'money' || kind === 'debt' ? state.settings.roundingUnit.money
      : state.settings.roundingUnit.resources;
  if (!Number.isSafeInteger(u) || u < 1) throw new Error(`Rounding unit must be a whole number, 1 or more: ${u}`);
  return u;
}

/** Whole units in an amount, rounded down. A value a hair below a whole unit because of floating-point error
 *  (for example 100 × 0.29 = 28.999999999999996) counts as that whole unit. The tolerance is only as large as that
 *  error, so big amounts are rounded down too (fixed in Phase 5 step 7; above about 500 million they went to the nearest
 *  unit before). */
function wholeUnits(amount: number, unit: number): number {
  const q = amount / unit;
  const r = Math.round(q);
  if (Math.abs(q - r) <= Math.max(1e-9, 4 * Number.EPSILON * Math.abs(q))) return r;
  return Math.floor(q);
}

/** Rounds a computed amount (0 or more) down to the rounding unit. The part not moved stays with the payer, so
 *  nothing is lost. */
export function roundDown(amount: number, unit: number): number {
  if (!Number.isFinite(amount) || amount < 0) throw new Error(`Amount must be 0 or more: ${amount}`);
  return wholeUnits(amount, unit) * unit;
}

/**
 * Splits an amount (a whole multiple of the unit) by shares that add up to 1, into whole units that add up exactly
 * to it: each part is rounded down, then the units left over go one each to the parts with the largest remainders
 * (ties: earlier part first).
 */
export function splitAmount(total: number, shares: readonly number[], unit: number): number[] {
  if (!Number.isSafeInteger(total) || total < 0 || total % unit !== 0) {
    throw new Error(`Total must be a whole multiple of ${unit}: ${total}`);
  }
  let sum = 0;
  for (const s of shares) {
    if (!(s >= 0)) throw new Error(`Shares must be 0 or more: ${s}`);
    sum += s;
  }
  if (shares.length === 0 || Math.abs(sum - 1) > 1e-9) throw new Error(`Shares must add up to 1: ${sum}`);
  const units = total / unit;
  const parts: number[] = [];
  const rems: { i: number; rem: number }[] = [];
  let used = 0;
  for (let i = 0; i < shares.length; i++) {
    const raw = units * shares[i];
    const whole = wholeUnits(raw, 1);
    parts.push(whole);
    rems.push({ i, rem: raw - whole });
    used += whole;
  }
  rems.sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (let k = 0; used < units; k++, used++) parts[rems[k % rems.length].i]++;
  for (let k = rems.length - 1; used > units; k--, used--) parts[rems[(k + rems.length) % rems.length].i]--;
  const out: number[] = [];
  for (const p of parts) out.push(p * unit);
  return out;
}

/**
 * Records one move and applies it. Refused, with nothing changed, if: the reason is empty, an account is unknown,
 * the two accounts are the same or hold different kinds, the amount is not more than 0 or not a whole multiple of
 * the rounding unit, or a country or alliance account would go below 0.
 */
export function move(state: Accounts, m: { from: string; to: string; amount: number; reason: string }): Move {
  if (typeof m.reason !== 'string' || m.reason.trim() === '') throw new Error('A move needs a reason');
  if (m.from === m.to) throw new Error(`A move needs two different accounts: ${m.from}`);
  const from = resolve(state, m.from);
  const to = resolve(state, m.to);
  if (from.kind !== to.kind) throw new Error(`Cannot move ${from.kind} into ${to.kind}: ${m.from} → ${m.to}`);
  const unit = unitOf(state, from.kind);
  if (!Number.isSafeInteger(m.amount) || m.amount <= 0 || m.amount % unit !== 0) {
    throw new Error(`Amount must be more than 0 and a whole multiple of ${unit}: ${m.amount}`);
  }
  const fromAfter = from.get() - m.amount;
  const toAfter = to.get() + m.amount;
  if (!from.outside && fromAfter < 0) throw new Error(`${m.from} would go below 0: ${from.get()} − ${m.amount}`);
  if (!Number.isSafeInteger(fromAfter) || !Number.isSafeInteger(toAfter)) throw new Error('Amount too large');
  from.set(fromAfter);
  to.set(toAfter);
  for (const s of [from, to]) {
    const c = s.workersOf;
    if (c) syncWorkers(c);
  }
  const rec: Move = { id: state.ledger.nextId, turn: state.turn, kind: from.kind, from: m.from, to: m.to, amount: m.amount, reason: m.reason };
  state.ledger.nextId++;
  state.ledger.moves.push(rec);
  return rec;
}

/** Undoes every move numbered `nextId` or later, newest first, as if they had never been made: balances, workforce,
 *  the record and the move numbers go back. Only for a calculation that failed part-way (calclog.ts). */
export function rollbackTo(state: Accounts, nextId: number): void {
  const moves = state.ledger.moves;
  while (moves.length > 0 && moves[moves.length - 1].id >= nextId) {
    const m = moves.pop() as Move;
    const from = resolve(state, m.from);
    const to = resolve(state, m.to);
    from.set(from.get() + m.amount);
    to.set(to.get() - m.amount);
    for (const s of [from, to]) {
      const c = s.workersOf;
      if (c) syncWorkers(c);
    }
  }
  state.ledger.nextId = nextId;
}

/** Every account balance at one moment, and how far the move numbers had got. Plain data. */
export interface Snapshot {
  nextId: number;
  /** Balance by address; an address missing here is 0. */
  balances: Record<string, number>;
}

function kindOfAddress(address: string): Kind {
  const p = address.split('.');
  if (p[0] === 'outside') return p[2] as Kind;
  if (p[0] === 'alliance') return 'money';
  if (p[1] === 'stocks') return p[2] as Kind;
  return p[1] as Kind; // money, debt or workers
}

/** Takes a snapshot of every account: country money, debt, stocks and workers; alliance budgets; outside accounts. */
export function snapshot(state: Accounts): Snapshot {
  const b: Record<string, number> = {};
  for (const c of state.countries) {
    const id = c.data.id;
    b[`${id}.money`] = c.money;
    b[`${id}.debt`] = c.debt;
    for (const r of goodKeys) b[`${id}.stocks.${r}`] = c.stocks[r];
    for (const k of skillKeys) for (const pl of placeKeys) b[`${id}.workers.${k}.${pl}`] = c.jobs[k][pl];
  }
  for (const a of state.alliances) b[`alliance.${a.id}.budget`] = a.budget;
  for (const addr of Object.keys(state.ledger.outside)) b[addr] = state.ledger.outside[addr];
  return { nextId: state.ledger.nextId, balances: b };
}

/** Total of each kind across all accounts, outside accounts included. Recorded moves never change it. */
export function totalsByKind(s: Snapshot): Record<string, number> {
  const t: Record<string, number> = {};
  for (const addr of Object.keys(s.balances)) {
    const k = kindOfAddress(addr);
    t[k] = (t[k] ?? 0) + s.balances[addr];
  }
  return t;
}

/**
 * Checks the accounts against an earlier snapshot (section 42 rule 3). Returns the problems found; an empty list
 * means the accounts balance:
 * - every balance now equals its balance then plus the recorded moves in between (nothing changed without a move);
 * - the total of each kind is unchanged;
 * - the moves in between are all there, numbered without gaps, each counted once;
 * - every country's level totals equal the sum of their places, and its workforce the sum of its workers;
 * - every country's students of each course equal the sum of the course's year groups, and experts never study.
 */
export function checkLedger(before: Snapshot, state: Accounts): string[] {
  const problems: string[] = [];
  const now = snapshot(state);
  const expected: Record<string, number> = { ...before.balances };
  let id = before.nextId;
  for (const m of state.ledger.moves) {
    if (m.id < before.nextId) continue;
    if (m.id !== id) problems.push(`Move ${id} is missing or out of order (found ${m.id})`);
    id = m.id + 1;
    expected[m.from] = (expected[m.from] ?? 0) - m.amount;
    expected[m.to] = (expected[m.to] ?? 0) + m.amount;
  }
  if (id !== now.nextId) problems.push(`Moves ${id} to ${now.nextId - 1} are missing from the record`);
  const addresses = new Set([...Object.keys(expected), ...Object.keys(now.balances)]);
  for (const addr of addresses) {
    const want = expected[addr] ?? 0;
    const got = now.balances[addr] ?? 0;
    if (want !== got) problems.push(`${addr} is ${got}, but the recorded moves give ${want}`);
  }
  const t0 = totalsByKind(before);
  const t1 = totalsByKind(now);
  for (const k of new Set([...Object.keys(t0), ...Object.keys(t1)])) {
    if ((t0[k] ?? 0) !== (t1[k] ?? 0)) problems.push(`Total ${k} changed from ${t0[k] ?? 0} to ${t1[k] ?? 0}`);
  }
  for (const c of state.countries) {
    for (const k of skillKeys) {
      const t = placesTotal(c.jobs[k]);
      if (c.workers[k] !== t) problems.push(`${c.data.id} ${k} workers are ${c.workers[k]}, but their places add up to ${t}`);
    }
    const sum = c.workers.unskilled + c.workers.skilled + c.workers.expert;
    if (c.workforce !== sum) problems.push(`${c.data.id} workforce is ${c.workforce}, but its workers add up to ${sum}`);
    for (const course of courseKeys) {
      let groups = 0;
      for (const n of Object.values(c.education[course])) groups += n;
      const students = c.jobs[courseStudentLevel[course]].students;
      if (groups !== students) problems.push(`${c.data.id} ${course}-course year groups add up to ${groups}, but ${students} are studying`);
    }
    if (c.jobs.expert.students !== 0) problems.push(`${c.data.id} has ${c.jobs.expert.students} expert students, but no course takes experts`);
  }
  return problems;
}
