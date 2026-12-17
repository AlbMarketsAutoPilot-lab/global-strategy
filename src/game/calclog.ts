// Calculation log (Phase 2 step 4; section 41 item 9, section 42 rule 5): the game says why a value changed. Every
// change is made by one calculation, which records the rule, its inputs and its result, then makes the change:
// money, debt, resources and workers through ledger moves (ledger.ts), every other value by a recorded set with its
// value before and after. The yearly report (step 6) is built from this log.
//
// Value addresses (plain text, saved with the game), for values that are not ledger accounts:
//   <country>.gdp  .industry  .infrastructure  .science  .military  .culture  .diplomaticInfluence  .timberM3
//   <country>.people.<children|workingAge|elderly>
//   <country>.extractionCapacity.<resource>
// Money, debt, stocks and workers are never set here: they change only through ledger moves.
import type { GameState } from './state.ts';
import type { CountryState, ResourceKey } from './world-turn1.ts';
import { resourceKeys } from './world-turn1.ts';
import { move, rollbackTo } from './ledger.ts';

export const plainValueKeys = [
  'gdp', 'industry', 'infrastructure', 'science', 'military', 'culture', 'diplomaticInfluence', 'timberM3',
] as const;
export type PlainValueKey = (typeof plainValueKeys)[number];

export const peopleKeys = ['children', 'workingAge', 'elderly'] as const;
export type PeopleKey = (typeof peopleKeys)[number];

/** One value changed by a calculation. */
export interface ValueChange {
  address: string;
  before: number;
  after: number;
}

/** One calculation: which rule, for whom, from which inputs, with which result, and what it changed. */
export interface CalcEntry {
  /** Unique, counted from 1 for the whole game. */
  id: number;
  turn: number;
  /** Name of the rule, for example "production". */
  rule: string;
  /** Master-concept section that defines the rule, for example "7". */
  section: string;
  /** Who the calculation is for: a country id, "alliance.<id>" or "world". */
  subject: string;
  /** Named numbers that went into the calculation. */
  inputs: Record<string, number>;
  /** Named numbers that came out of it. */
  result: Record<string, number>;
  /** Ledger moves made by this calculation, by move id. */
  moveIds: number[];
  /** Other values changed by this calculation, in the order they were set. */
  changes: ValueChange[];
}

export interface CalcLog {
  nextId: number;
  entries: CalcEntry[];
}

export function newCalcLog(): CalcLog {
  return { nextId: 1, entries: [] };
}

interface ValueSlot {
  get(): number;
  set(v: number): void;
}

function findCountry(state: GameState, id: string): CountryState {
  for (const c of state.countries) if (c.data.id === id) return c;
  throw new Error(`Unknown country in value address: ${id}`);
}

function resolveValue(state: GameState, address: string): ValueSlot {
  const p = address.split('.');
  const c = findCountry(state, p[0]);
  if (p.length === 2 && (plainValueKeys as readonly string[]).includes(p[1])) {
    const k = p[1] as PlainValueKey;
    return { get: () => c[k], set: (v) => { c[k] = v; } };
  }
  if (p.length === 3 && p[1] === 'people' && (peopleKeys as readonly string[]).includes(p[2])) {
    const k = p[2] as PeopleKey;
    return { get: () => c.people[k], set: (v) => { c.people[k] = v; } };
  }
  if (p.length === 3 && p[1] === 'extractionCapacity' && (resourceKeys as readonly string[]).includes(p[2])) {
    const r = p[2] as ResourceKey;
    return { get: () => c.extractionCapacity[r], set: (v) => { c.extractionCapacity[r] = v; } };
  }
  if (p.length >= 2 && (p[1] === 'money' || p[1] === 'debt' || p[1] === 'stocks' || p[1] === 'workers' || p[1] === 'workforce')) {
    throw new Error(`${address} is a ledger account: change it with a move, not a set`);
  }
  throw new Error(`Unknown value address: ${address}`);
}

/** Current value at a value address. */
export function valueAt(state: GameState, address: string): number {
  return resolveValue(state, address).get();
}

function checkSubject(state: GameState, subject: string): void {
  if (subject === 'world') return;
  const p = subject.split('.');
  if (p[0] === 'alliance' && p.length === 2) {
    for (const a of state.alliances) if (a.id === p[1]) return;
    throw new Error(`Unknown alliance as subject: ${subject}`);
  }
  if (p.length === 1) {
    findCountry(state, subject);
    return;
  }
  throw new Error(`Unknown subject: ${subject}`);
}

function checkNumbers(what: string, rec: Record<string, number>): void {
  if (rec === null || typeof rec !== 'object') throw new Error(`${what} must be named numbers`);
  for (const k of Object.keys(rec)) {
    if (k === '') throw new Error(`${what} need names`);
    if (typeof rec[k] !== 'number' || !Number.isFinite(rec[k])) throw new Error(`${what} ${k} must be a finite number: ${rec[k]}`);
  }
}

export interface Calculation {
  rule: string;
  section: string;
  subject: string;
  inputs: Record<string, number>;
  result: Record<string, number>;
  /** Ledger moves to make; a move without a reason gets the rule's name. */
  moves?: { from: string; to: string; amount: number; reason?: string }[];
  /** Other values to set, in order. Each new value must be a finite number, 0 or more. */
  sets?: { address: string; value: number }[];
}

/**
 * Records one calculation and makes its changes: first the moves (through the ledger), then the sets. Refused, with
 * nothing changed, if the rule, section or subject is missing or unknown, an input or result is not a finite number,
 * a move is refused by the ledger, or a set has an unknown address, names a ledger account or a value that is not a
 * finite number 0 or more.
 */
export function calculate(state: GameState, calc: Calculation): CalcEntry {
  if (typeof calc.rule !== 'string' || calc.rule.trim() === '') throw new Error('A calculation needs a rule');
  if (typeof calc.section !== 'string' || calc.section.trim() === '') throw new Error('A calculation needs a section');
  checkSubject(state, calc.subject);
  checkNumbers('Inputs', calc.inputs);
  checkNumbers('Results', calc.result);
  const slots: ValueSlot[] = [];
  for (const s of calc.sets ?? []) {
    slots.push(resolveValue(state, s.address));
    if (typeof s.value !== 'number' || !Number.isFinite(s.value) || s.value < 0) {
      throw new Error(`${s.address} must be set to a finite number, 0 or more: ${s.value}`);
    }
  }

  const startMoveId = state.ledger.nextId;
  const outsideBefore = { ...state.ledger.outside };
  const moveIds: number[] = [];
  try {
    for (const m of calc.moves ?? []) {
      const reason = m.reason === undefined ? calc.rule : m.reason;
      moveIds.push(move(state, { from: m.from, to: m.to, amount: m.amount, reason }).id);
    }
  } catch (e) {
    rollbackTo(state, startMoveId);
    state.ledger.outside = outsideBefore;
    throw e;
  }

  const changes: ValueChange[] = [];
  const sets = calc.sets ?? [];
  for (let i = 0; i < sets.length; i++) {
    const before = slots[i].get();
    slots[i].set(sets[i].value);
    changes.push({ address: sets[i].address, before, after: sets[i].value });
  }

  const entry: CalcEntry = {
    id: state.calcLog.nextId,
    turn: state.turn,
    rule: calc.rule,
    section: calc.section,
    subject: calc.subject,
    inputs: { ...calc.inputs },
    result: { ...calc.result },
    moveIds,
    changes,
  };
  state.calcLog.nextId++;
  state.calcLog.entries.push(entry);
  return entry;
}
