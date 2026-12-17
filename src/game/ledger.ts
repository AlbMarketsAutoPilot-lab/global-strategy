// Accounting and rounding (Phase 2 step 3, section 42 rule 3): every amount of money, resource, worker and debt is
// accounted for and nothing is counted twice. The only way to change one is a recorded move: from one account to
// another, with an amount and a reason. Amounts that enter or leave the game go through named outside accounts, so
// the total of each kind across all accounts never changes.
//
// Account addresses (plain text, saved with the game):
//   <country>.money   <country>.debt   <country>.stocks.<resource>   <country>.workers.<skill>
//   alliance.<id>.budget
//   outside.<name>.<kind>   e.g. outside.nature.coalKt, outside.population.workers
import type { GameState } from './state.ts';
import type { CountryState, ResourceKey } from './world-turn1.ts';
import { resourceKeys } from './world-turn1.ts';

/** The fixed list of outside accounts. Any other name is refused; new ones are added only with the owner's approval. */
export const outsideNames = [
  'nature', //     resources extracted from nature or returned to it
  'economy', //    money created by production or spent outside the game's accounts
  'population', // workers who join or leave the workforce (births, deaths, ageing)
  'credit', //     debt taken on or repaid
] as const;
export type OutsideName = (typeof outsideNames)[number];

export const skillKeys = ['unskilled', 'skilled', 'expert'] as const;
export type SkillKey = (typeof skillKeys)[number];

/** What an account holds. Both sides of a move must hold the same kind. */
export type Kind = 'money' | 'debt' | 'workers' | ResourceKey;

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

/** The game state as the ledger needs it. */
export type Accounts = GameState & { ledger: Ledger };

function isKind(k: string): k is Kind {
  return k === 'money' || k === 'debt' || k === 'workers' || (resourceKeys as readonly string[]).includes(k);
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
  if (p.length === 3 && p[1] === 'stocks' && (resourceKeys as readonly string[]).includes(p[2])) {
    const r = p[2] as ResourceKey;
    return { kind: r, outside: false, get: () => c.stocks[r], set: (v) => { c.stocks[r] = v; } };
  }
  if (p.length === 3 && p[1] === 'workers' && (skillKeys as readonly string[]).includes(p[2])) {
    const s = p[2] as SkillKey;
    return { kind: 'workers', outside: false, get: () => c.workers[s], set: (v) => { c.workers[s] = v; }, workersOf: c };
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
 *  (for example 100 × 0.29 = 28.999999999999996) counts as that whole unit. */
function wholeUnits(amount: number, unit: number): number {
  const q = amount / unit;
  const r = Math.round(q);
  if (Math.abs(q - r) <= 1e-9 * Math.max(1, Math.abs(q))) return r;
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
    if (c) c.workforce = c.workers.unskilled + c.workers.skilled + c.workers.expert;
  }
  const rec: Move = { id: state.ledger.nextId, turn: state.turn, kind: from.kind, from: m.from, to: m.to, amount: m.amount, reason: m.reason };
  state.ledger.nextId++;
  state.ledger.moves.push(rec);
  return rec;
}
