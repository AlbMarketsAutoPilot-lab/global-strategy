// Calculation log (Phase 2 step 4; section 41 item 9, section 42 rule 5): the game says why a value changed. Every
// change is made by one calculation, which records the rule, its inputs and its result, then makes the change:
// money, debt, resources and workers through ledger moves (ledger.ts), every other value by a recorded set with its
// value before and after. The yearly report (step 6) is built from this log.
//
// Value addresses (plain text, saved with the game), for values that are not ledger accounts:
//   <country>.gdp  .resourceSales  .peopleMoney  .nationalIncome  .industry  .infrastructure  .science  .military  .culture  .diplomaticInfluence  .timberM3  .unemployed  .unemploymentRate  .budgetEfficiency  .servicesPerPerson  .taxRate  .systemChangeOpen  .happiness  .unhappyTurns  .revolt  .strike
//   <country>.system   (Phase 6 step 6; the system of government as its number in systemKeys, from 1)
//   <country>.qualityOfLife  .bordersClosed   (Phase 12 step 5e-4; 1 = no immigration)
//   <country>.people.<children|workingAge|elderly>
//   <country>.output.<sector>   (Phase 5 step 1; the 9 economic sectors)
//   <country>.capital.<sector>   (Phase 5 step 1; every economic sector except mining)
//   <country>.food.<needed|fish|farmed|imported|shortage>   (Phase 5 step 4)
//   <country>.departmentShares.<department>  .budget.<department>   (Phase 6 step 3; what the department may still spend)
//   <country>.diplomacyShares.<other country>   (Phase 8 step 1; missing = 0, set to 0 removes it)
//   <country>.spyingShares.<counterSpying|actions|other country>   (Phase 11 step 1; missing = 0, set to 0 removes it)
//   <country>.thefts.<other country>   (Phase 11 step 4; the turn of the last theft; missing = 0, set to 0 removes it)
//   <country>.forces.<force>  .forceShares.<force>   (Phase 12 step 1; a missing share = 0, set to 0 removes it)
//   <country>.research.<level|points|share>.<sub-branch>   (Phase 7 step 1; missing = 0, set to 0 removes it)
//   <country>.extractionCapacity.<resource>
//   <country>.capacityBuilds.<resource>.<turn ready>   (capacity being built, Phase 4 step 2; missing = 0, set to 0 removes it)
//   <country>.education.<skilled|expert>.<turn enrolled>   (a year group, Phase 3 step 5; missing = 0, set to 0 removes it)
//   world.uprisings.<conquered country>.<angry|fighters|front|years|rest|army>   (Phase 12 step 12; missing = 0; removed when all are 0)
//   world.prices.<resource or food>   (Phase 4 step 5; only goods with a price)
//   world.relations.<country>|<country>   (Phase 8 step 2; −100 to 100; in alphabetical order; missing = 0, set to 0 removes it)
//   world.deals.<number>   (Phase 8 step 3; 1 = open offer, 2 = agreed; set to 0 removes the deal)
//   world.agreements.<country>|<country>   (Phase 8 step 4; trade agreement: 1 = proposed, 2 = in force; missing = 0, set to 0 removes it)
//   world.alliances.<country>|<country>  .ends  .renewal   (Phase 9; 1 = proposed, 2 = in force; missing = 0, set to 0 removes it)
//   world.satelliteShares.<giver>|<receiver>   (Phase 12 step 5e-2; 1 = offered, 2 = in force; missing = 0, set to 0 removes it)
//   world.civilShares.<giver>|<receiver>   (Phase 12 step 5e-3; the same for civil satellites)
//   world.sanctions.<by>|<target>   (Phase 8 step 5; 1 = in force; missing = 0, set to 0 removes it)
//   <country>.warPlan   <country>.warYears   <country>.defeatYears   world.wars.<attacker>|<defender>  .front  .winner  .offer  .helping  .supporting  .attacked   (Phase 12 steps 3, 4, 9, 9b and 9c; front from −1 to 1; missing = 0, set to 0 removes the war)
//   world.warQuestions.<asker>|<ally>   (Phase 12 step 9c; 1 = open, 2 = yes, 3 = no; missing = 0, set to 0 removes it)
//   world.vassals.<protector>|<vassal>   (Phase 12 step 10; 1 = proposed, 2 = in force, 3 = just over; missing = 0, set to 0 removes it)
//   world.peaces.<country>|<country>  .missed   (Phase 12 step 4; the turns left; missing = 0, set to 0 removes the peace)
//   world.conquered.<id>   (Phase 12 step 6; the region's share of the people; missing = 0)
//   world.bombings.<turn>|<by>|<target>   <country>.atomicBombs  .atomicBombGoal  .retaliation  .embargoUntil  .uraniumBanSince  .harvest   (Phase 12 step 8; the bombs that started)
//   world.loans.<lender>|<borrower>  .owed  .interest  .missed   (Phase 10; 1 = offer or request, 2 = agreed, 3 = running; missing = 0, set to 0 removes it)
// Money, debt, stocks and workers are never set here: they change only through ledger moves.
import { uprisingFields, type UprisingField } from './uprising-terms.ts';
import type { GameState } from './state.ts';
import type { CapitalKey, CountryState, DepartmentKey, FoodRecordKey, ForceKey, GoodKey, ResearchKey, ResourceKey, SubBranchKey } from './world-turn1.ts';
import { capitalKeys, departmentKeys, foodRecordKeys, forceKeys, goodKeys, researchKeys, resourceKeys, subBranchKeys, systemKeys } from './world-turn1.ts';
import { earlyPayment, loanAddress, loansOf, paymentOf, payoutMoves, repayMoves, type Payment } from './loan-terms.ts';
import { tributeMoves, tributePlan, tributeRule } from './peace-terms.ts';
import { feeMoves, feePlan, feeRule } from './vassal-terms.ts';
import { totalPower, upkeepPlan, upkeepReason, upkeepRule } from './force-terms.ts';
import { conquestMoves, conquestRule, heirOf, isAdded } from './conquest-terms.ts';
import { satelliteKindKeys, satelliteKinds, satelliteUpkeepPlan } from './satellite-terms.ts';
import { courseKeys, economicSectorKeys, move, rollbackTo, type CourseKey, type EconomicSectorKey, type Move } from './ledger.ts';

export const plainValueKeys = [
  'gdp', 'resourceSales', 'peopleMoney', 'nationalIncome', 'industry', 'infrastructure', 'science', 'military', 'culture', 'diplomaticInfluence', 'timberM3',
  'unemployed', 'unemploymentRate', 'budgetEfficiency', 'servicesPerPerson', 'taxRate', 'systemChangeOpen', 'happiness',
  'unhappyTurns', 'revolt', 'strike', 'warPlan', 'warYears', 'defeatYears', 'milSatellites', 'milSatelliteGoal', 'civilSatellites', 'civilSatelliteGoal', 'civilBenefit', 'atomicBombs', 'atomicBombGoal', 'retaliation', 'embargoUntil', 'uraniumBanSince', 'harvest', 'qualityOfLife', 'bordersClosed',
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
  /** Who the calculation is for: a country id or "world". */
  subject: string;
  /** Named numbers that went into the calculation. */
  inputs: Record<string, number>;
  /** Named numbers that came out of it. */
  result: Record<string, number>;
  /** Ledger moves made by this calculation, by move id. */
  moveIds: number[];
  /** Other values changed by this calculation, in the order they were set. */
  changes: ValueChange[];
  /** Plain-text explanation, for example why an order was refused (Phase 3 step 4). Only present when given. */
  note?: string;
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
  if (p[0] === 'world' && p[1] === 'relations' && p.length === 3) {
    const [a, b, more] = p[2].split('|');
    if (b === undefined || more !== undefined || a >= b) throw new Error(`Unknown value address: ${address}`);
    findCountry(state, a);
    findCountry(state, b);
    return { get: () => state.relations[p[2]] ?? 0, set: (v) => { if (v === 0) delete state.relations[p[2]]; else state.relations[p[2]] = v; } };
  }
  if (p[0] === 'world' && p[1] === 'agreements' && p.length === 3) {
    const [a, b, more] = p[2].split('|');
    if (b === undefined || more !== undefined || a >= b) throw new Error(`Unknown value address: ${address}`);
    findCountry(state, a);
    findCountry(state, b);
    return { get: () => state.agreements[p[2]]?.status ?? 0, set: (v) => {
      if (v === 0) { delete state.agreements[p[2]]; return; }
      if (state.agreements[p[2]] === undefined) throw new Error(`No trade agreement or proposal to change: ${address}`);
      state.agreements[p[2]].status = v;
    } };
  }
  if (p[0] === 'world' && p[1] === 'alliances' && (p.length === 3 || (p.length === 4 && (p[3] === 'ends' || p[3] === 'renewal')))) {
    const [a, b, more] = p[2].split('|');
    if (b === undefined || more !== undefined || a >= b) throw new Error(`Unknown value address: ${address}`);
    findCountry(state, a);
    findCountry(state, b);
    const what = (p[3] ?? 'status') as 'status' | 'ends' | 'renewal';
    return { get: () => state.alliances[p[2]]?.[what] ?? 0, set: (v) => {
      if (what === 'status' && v === 0) { delete state.alliances[p[2]]; return; }
      if (state.alliances[p[2]] === undefined) throw new Error(`No alliance or proposal to change: ${address}`);
      state.alliances[p[2]][what] = v;
    } };
  }
  if (p[0] === 'world' && p[1] === 'sanctions' && p.length === 3) {
    const [a, b, more] = p[2].split('|');
    if (b === undefined || more !== undefined || a === b) throw new Error(`Unknown value address: ${address}`);
    findCountry(state, a);
    findCountry(state, b);
    return { get: () => state.sanctions[p[2]]?.status ?? 0, set: (v) => {
      if (v === 0) { delete state.sanctions[p[2]]; return; }
      if (state.sanctions[p[2]] === undefined) throw new Error(`No sanction to change: ${address}`);
      state.sanctions[p[2]].status = v;
    } };
  }
  if (p[0] === 'world' && (p[1] === 'satelliteShares' || p[1] === 'civilShares') && p.length === 3) {
    const shares = state[p[1]];
    const parties = p[2].split('|');
    if (parties.length !== 2 || parties[0] === parties[1]) throw new Error(`Unknown value address: ${address}`);
    for (const x of parties) findCountry(state, x);
    return { get: () => shares[p[2]]?.status ?? 0, set: (v) => {
      if (v === 0) { delete shares[p[2]]; return; }
      if (shares[p[2]] === undefined) throw new Error(`No shared satellites or offer to change: ${address}`);
      shares[p[2]].status = v;
    } };
  }
  if (p[0] === 'world' && p[1] === 'wars' && (p.length === 3 || (p.length === 4 && (p[3] === 'front' || p[3] === 'winner' || p[3] === 'offer' || p[3] === 'helping' || p[3] === 'supporting' || p[3] === 'attacked')))) {
    const parties = p[2].split('|');
    if (parties.length !== 2 || parties[0] === parties[1]) throw new Error(`Unknown value address: ${address}`);
    for (const x of parties) findCountry(state, x);
    const what = (p[3] ?? 'status') as 'status' | 'front' | 'winner' | 'offer' | 'helping' | 'supporting' | 'attacked';
    return { get: () => state.wars[p[2]]?.[what] ?? 0, set: (v) => {
      if (what === 'status' && v === 0) { delete state.wars[p[2]]; return; }
      if (state.wars[p[2]] === undefined) throw new Error(`No war to change: ${address}`);
      state.wars[p[2]][what] = v;
    } };
  }
  if (p[0] === 'world' && p[1] === 'warQuestions' && p.length === 3) {
    const parties = p[2].split('|');
    if (parties.length !== 2 || parties[0] === parties[1]) throw new Error(`Unknown value address: ${address}`);
    for (const x of parties) findCountry(state, x);
    return { get: () => state.warQuestions[p[2]]?.status ?? 0, set: (v) => {
      if (v === 0) { delete state.warQuestions[p[2]]; return; }
      if (state.warQuestions[p[2]] === undefined) throw new Error(`No question to change: ${address}`);
      state.warQuestions[p[2]].status = v;
    } };
  }
  if (p[0] === 'world' && p[1] === 'vassals' && p.length === 3) {
    const parties = p[2].split('|');
    if (parties.length !== 2 || parties[0] === parties[1]) throw new Error(`Unknown value address: ${address}`);
    for (const x of parties) findCountry(state, x);
    return { get: () => state.vassals[p[2]]?.status ?? 0, set: (v) => {
      if (v === 0) { delete state.vassals[p[2]]; return; }
      if (state.vassals[p[2]] === undefined) throw new Error(`No vassal or proposal to change: ${address}`);
      state.vassals[p[2]].status = v;
    } };
  }
  if (p[0] === 'world' && p[1] === 'peaces' && (p.length === 3 || (p.length === 4 && p[3] === 'missed'))) {
    const parties = p[2].split('|');
    if (parties.length !== 2 || parties[0] === parties[1]) throw new Error(`Unknown value address: ${address}`);
    for (const x of parties) findCountry(state, x);
    const what = p.length === 4 ? 'missed' : 'left';
    return { get: () => state.peaces[p[2]]?.[what] ?? 0, set: (v) => {
      if (state.peaces[p[2]] === undefined) throw new Error(`No peace to change: ${address}`);
      state.peaces[p[2]][what] = v;
      if (what === 'left' && v === 0) delete state.peaces[p[2]];
    } };
  }
  if (p[0] === 'world' && p[1] === 'conquered' && p.length === 3) {
    return { get: () => state.conquered[p[2]]?.share ?? 0, set: (v) => {
      if (state.conquered[p[2]] === undefined) throw new Error(`No conquered country to change: ${address}`);
      state.conquered[p[2]].share = v;
    } };
  }
  if (p[0] === 'world' && p[1] === 'uprisings' && p.length === 4 && (uprisingFields as readonly string[]).includes(p[3])) {
    const what = p[3] as UprisingField;
    return { get: () => state.uprisings[p[2]]?.[what] ?? 0, set: (v) => {
      if (state.conquered[p[2]] === undefined) throw new Error(`No conquered country to rise: ${address}`);
      const u = (state.uprisings[p[2]] ??= { angry: 0, fighters: 0, front: 0, years: 0, rest: 0, army: 0 });
      u[what] = v;
      if (uprisingFields.every((k) => u[k] === 0)) delete state.uprisings[p[2]];
    } };
  }
  if (p[0] === 'world' && p[1] === 'bombings' && p.length === 3) {
    return { get: () => state.bombings[p[2]]?.launched ?? 0, set: (v) => {
      if (state.bombings[p[2]] === undefined) throw new Error(`No strike to change: ${address}`);
      state.bombings[p[2]].launched = v;
    } };
  }
  if (p[0] === 'world' && p[1] === 'loans' && (p.length === 3 || (p.length === 4 && (p[3] === 'owed' || p[3] === 'interest' || p[3] === 'missed')))) {
    const [lender, borrower, freed] = p[2].split('|'); // the key names the two that made the loan, also after a conquest; `freed` = the turn in which one of them was freed
    if (borrower === undefined || lender === borrower || (freed !== undefined && !/^[1-9][0-9]*(\|[1-9][0-9]*)*$/.test(freed))) throw new Error(`Unknown value address: ${address}`);
    for (const x of [lender, borrower]) findCountry(state, heirOf(state, x));
    const what = p.length === 4 ? p[3] as 'owed' | 'interest' | 'missed' : 'status';
    return { get: () => state.loans[p[2]]?.[what] ?? 0, set: (v) => {
      if (state.loans[p[2]] === undefined) throw new Error(`No loan or offer to change: ${address}`);
      state.loans[p[2]][what] = v;
      if (what === 'status' && v === 0) delete state.loans[p[2]];
    } };
  }
  if (p[0] === 'world' && p[1] === 'deals' && p.length === 3) {
    const d = state.deals[p[2]];
    if (d === undefined) throw new Error(`Unknown value address: ${address}`);
    return { get: () => d.status, set: (v) => { d.status = v; if (v === 0) delete state.deals[p[2]]; } };
  }
  if (p[0] === 'world') {
    const r = p[2] as GoodKey;
    if (p.length !== 3 || p[1] !== 'prices' || state.prices[r] === undefined) throw new Error(`Unknown value address: ${address}`);
    return { get: () => state.prices[r] as number, set: (v) => { state.prices[r] = v; } };
  }
  const c = findCountry(state, p[0]);
  if (p.length === 2 && (plainValueKeys as readonly string[]).includes(p[1])) {
    const k = p[1] as PlainValueKey;
    return { get: () => c[k], set: (v) => { c[k] = v; } };
  }
  if (p.length === 2 && p[1] === 'system') return { get: () => systemKeys.indexOf(c.system) + 1, set: (v) => { c.system = systemKeys[v - 1]; } };
  if (p.length === 3 && p[1] === 'people' && (peopleKeys as readonly string[]).includes(p[2])) {
    const k = p[2] as PeopleKey;
    return { get: () => c.people[k], set: (v) => { c.people[k] = v; } };
  }
  if (p.length === 3 && p[1] === 'output' && (economicSectorKeys as readonly string[]).includes(p[2])) {
    const k = p[2] as EconomicSectorKey;
    return { get: () => c.output[k], set: (v) => { c.output[k] = v; } };
  }
  if (p.length === 3 && p[1] === 'capital' && (capitalKeys as readonly string[]).includes(p[2])) {
    const k = p[2] as CapitalKey;
    return { get: () => c.capital[k], set: (v) => { c.capital[k] = v; } };
  }
  if (p.length === 3 && (p[1] === 'budget' || p[1] === 'departmentShares') && (departmentKeys as readonly string[]).includes(p[2])) {
    const of = c[p[1]];
    const k = p[2] as DepartmentKey;
    return { get: () => of[k], set: (v) => { of[k] = v; } };
  }
  if (p.length === 3 && p[1] === 'diplomacyShares' && p[2] !== p[0]) {
    const of = c.diplomacyShares;
    const other = findCountry(state, p[2]).data.id;
    return { get: () => of[other] ?? 0, set: (v) => { if (v === 0) delete of[other]; else of[other] = v; } };
  }
  if (p.length === 3 && p[1] === 'thefts' && p[2] !== p[0]) {
    const of = c.thefts;
    const other = findCountry(state, p[2]).data.id;
    return { get: () => of[other] ?? 0, set: (v) => { if (v === 0) delete of[other]; else of[other] = v; } };
  }
  if (p.length === 3 && p[1] === 'spyingShares' && p[2] !== p[0]) {
    const of = c.spyingShares;
    const use = p[2] === 'counterSpying' || p[2] === 'actions' ? p[2] : findCountry(state, p[2]).data.id;
    return { get: () => of[use] ?? 0, set: (v) => { if (v === 0) delete of[use]; else of[use] = v; } };
  }
  if (p.length === 3 && (p[1] === 'forces' || p[1] === 'forceShares') && (forceKeys as readonly string[]).includes(p[2])) {
    const k = p[2] as ForceKey;
    if (p[1] === 'forces') return { get: () => c.forces[k], set: (v) => { c.forces[k] = v; } };
    return { get: () => c.forceShares[k] ?? 0, set: (v) => { if (v === 0) delete c.forceShares[k]; else c.forceShares[k] = v; } };
  }
  if (p.length === 3 && p[1] === 'food' && (foodRecordKeys as readonly string[]).includes(p[2])) {
    const k = p[2] as FoodRecordKey;
    return { get: () => c.food[k], set: (v) => { c.food[k] = v; } };
  }
  if (p.length === 3 && p[1] === 'extractionCapacity' && (resourceKeys as readonly string[]).includes(p[2])) {
    const r = p[2] as ResourceKey;
    return { get: () => c.extractionCapacity[r], set: (v) => { c.extractionCapacity[r] = v; } };
  }
  if (p.length === 4 && p[1] === 'capacityBuilds' && (resourceKeys as readonly string[]).includes(p[2]) && /^[1-9][0-9]*$/.test(p[3])) {
    const b = c.capacityBuilds[p[2] as ResourceKey];
    const key = p[3];
    return { get: () => b[key] ?? 0, set: (v) => { if (v === 0) delete b[key]; else b[key] = v; } };
  }
  if (p.length === 4 && p[1] === 'research' && (researchKeys as readonly string[]).includes(p[2]) && (subBranchKeys as readonly string[]).includes(p[3])) {
    const of = c.research[p[2] as ResearchKey];
    const k = p[3] as SubBranchKey;
    return { get: () => of[k] ?? 0, set: (v) => { if (v === 0) delete of[k]; else of[k] = v; } };
  }
  if (p.length === 4 && p[1] === 'education' && (courseKeys as readonly string[]).includes(p[2]) && /^[1-9][0-9]*$/.test(p[3])) {
    const g = c.education[p[2] as CourseKey];
    const key = p[3];
    return { get: () => g[key] ?? 0, set: (v) => { if (v === 0) delete g[key]; else g[key] = v; } };
  }
  if (p.length >= 2 && (p[1] === 'money' || p[1] === 'debt' || p[1] === 'stocks' || p[1] === 'workers' || p[1] === 'workforce')) {
    throw new Error(`${address} is a ledger account: change it with a move, not a set`);
  }
  throw new Error(`Unknown value address: ${address}`);
}

/** Current value at a value address; 0 if it names a conquered country, which has none any more. */
export function valueAt(state: GameState, address: string): number {
  if (!address.startsWith('world.conquered.') && !address.startsWith('world.uprisings.') && !address.startsWith('world.loans.') && !address.startsWith('world.bombings.') && address.split(/[.|]/).some((x) => Object.hasOwn(state.conquered, x))) return 0;
  return resolveValue(state, address).get();
}

function checkSubject(state: GameState, subject: string): void {
  if (subject === 'world') return;
  if (subject.includes('.')) throw new Error(`Unknown subject: ${subject}`);
  findCountry(state, subject);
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
  /** Ledger moves to make; a move without a reason gets the rule's name. A payment from a country's money must name the
   *  department that pays (except inflation on the reserve, payments of loans, tribute, vassal fees and the upkeep of the forces and satellites); what that department may still spend goes down by the same amount. */
  moves?: { from: string; to: string; amount: number; reason?: string; department?: DepartmentKey }[];
  /** Other values to set, in order. Each new value must be a finite number, 0 or more; happiness and relations from −100 to 100, the front of a war from −1 to 1. */
  sets?: { address: string; value: number }[];
  /** Optional plain-text explanation kept with the entry, for example why an order was refused. */
  note?: string;
  /** The key of the loan that a loan payment is for; needed only when the country has several (section 35.3). Not kept in the entry: its changes name the loan. */
  loan?: string;
}

/** Only these calculations may take money from a country without a department: inflation on the reserve, which is a loss and not a
 *  payment (Phase 6 step 5b, budget.ts), loans, tribute, vassal fees and the upkeep of the forces and satellites (below). */
export const inflationRule = 'reserveInflation';
export const inflationReason = 'inflation on the reserve';

/** Is this exactly that loss: one move of the country's own money out of the economy, with its fixed reason? */
function isInflation(calc: Calculation): boolean {
  if (calc.rule !== inflationRule) return false;
  const m = calc.moves ?? [];
  if (m.length !== 1 || m[0].from !== `${calc.subject}.money` || m[0].to !== 'outside.economy.money' || m[0].reason !== inflationReason || m[0].department !== undefined) {
    throw new Error(`${inflationRule} must be one move from ${calc.subject}.money to outside.economy.money with the reason "${inflationReason}"`);
  }
  return true;
}

/** Phase 10 step 1: the rules that move the money of a loan (section 11: before the departments). The subject is the borrower. */
export const loanRules = { payout: 'loanPayout', instalment: 'loanInstalment', missed: 'loanMissed', repayment: 'loanRepayment' } as const;

/** Is this one of those rules? Then its moves must be exactly the ones the terms of the borrower's loan give: the whole loan, this
 *  year's payment out of the money it had (inputs.money), or an early repayment of at most what is owed. A missed instalment is one the
 *  money was not enough for. Returns the new state of the loan as values to set, else null. */
function loanSets(state: GameState, calc: Calculation): { address: string; value: number }[] | null {
  if (!(Object.values(loanRules) as string[]).includes(calc.rule)) return null;
  const fits = loansOf(state, calc.subject).filter((l) => l.status === (calc.rule === loanRules.payout ? 2 : 3) && (calc.loan === undefined || state.loans[calc.loan] === l));
  if (fits.length > 1) throw new Error(`${calc.rule} of ${calc.subject} must name the loan: it has ${fits.length}`);
  const loan = fits[0];
  if (loan === undefined) throw new Error(`${calc.subject} has no loan for ${calc.rule}`);
  const given = calc.moves ?? [];
  let pay: Payment = { due: 0, accrued: 0, interest: 0, repaid: 0 };
  if (calc.rule === loanRules.repayment) {
    pay = earlyPayment(loan, given.reduce((n, m) => n + (m.from === `${loan.borrower}.money` ? m.amount : 0), 0));
    if (!(pay.interest + pay.repaid > 0 && pay.interest + pay.repaid <= loan.owed)) throw new Error(`${calc.subject} cannot repay ${pay.interest + pay.repaid}: it owes ${loan.owed}`);
  } else if (calc.rule !== loanRules.payout) {
    const money = calc.inputs.money;
    if (!(money >= 0 && money <= findCountry(state, calc.subject).money)) throw new Error(`${calc.rule} of ${calc.subject} needs the money it had: ${String(money)}`);
    pay = paymentOf(loan, state.settings, money);
    if ((pay.interest + pay.repaid < pay.due) !== (calc.rule === loanRules.missed)) throw new Error(`${calc.subject} pays ${pay.interest + pay.repaid} of ${pay.due}: this is not ${calc.rule}`);
  }
  const right = calc.rule === loanRules.payout ? payoutMoves(loan) : repayMoves(loan, pay);
  const same = given.length === right.length && right.every((r, i) => {
    const m = given[i];
    return m.from === r.from && m.to === r.to && m.amount === r.amount && m.reason === r.reason && m.department === undefined;
  });
  if (!same) throw new Error(`${calc.rule} of ${calc.subject} must make exactly these moves: ${JSON.stringify(right)}`);
  const address = loanAddress(state, loan);
  if (calc.rule === loanRules.payout) return [{ address, value: 3 }, { address: `${address}.owed`, value: loan.amount }];
  const owed = loan.owed + pay.accrued - pay.interest - pay.repaid;
  const interest = loan.interest + pay.accrued - pay.interest;
  const missed = calc.rule === loanRules.missed ? loan.missed + 1 : calc.rule === loanRules.instalment ? 0 : loan.missed;
  const changed = [[`${address}.owed`, owed, loan.owed], [`${address}.interest`, interest, loan.interest], [`${address}.missed`, missed, loan.missed]] as const;
  return [...changed.filter(([, now, before], i) => i === 0 || now !== before).map(([a, value]) => ({ address: a, value })), ...(owed === 0 ? [{ address, value: 0 }] : [])];
}

/** Is this the yearly upkeep (section 11: automatic, before the departments)? Then it must be exactly the one payment that the money of
 *  the country allows (force-terms.ts). Returns the forces it keeps as values to set, else null. */
function upkeepSets(state: GameState, calc: Calculation): { address: string; value: number }[] | null {
  if (calc.rule !== upkeepRule) return null;
  const c = findCountry(state, calc.subject);
  const { paid, kept } = upkeepPlan(c, state.settings, c.money);
  const m = calc.moves ?? [];
  const right = paid === 0 ? m.length === 0 : m.length === 1 && m[0].from === `${calc.subject}.money` && m[0].to === 'outside.economy.money' && m[0].amount === paid && m[0].reason === upkeepReason && m[0].department === undefined;
  if (!right) throw new Error(`${upkeepRule} of ${calc.subject} must be one move of ${paid} from its money to outside.economy.money with the reason "${upkeepReason}"`);
  const less = forceKeys.filter((k) => kept[k] !== c.forces[k]).map((k) => ({ address: `${calc.subject}.forces.${k}`, value: kept[k] }));
  return less.length === 0 ? [] : [...less, { address: `${calc.subject}.military`, value: totalPower(kept) }];
}

/** The same for the satellites, which are paid right after the forces (satellite-terms.ts). */
function satelliteSets(state: GameState, calc: Calculation): { address: string; value: number }[] | null {
  const kind = satelliteKindKeys.find((k) => satelliteKinds[k].upkeepRule === calc.rule);
  if (kind === undefined) return null;
  const { count, upkeepReason: reason } = satelliteKinds[kind];
  const c = findCountry(state, calc.subject);
  const { paid, kept } = satelliteUpkeepPlan(c, state.settings, c.money, kind);
  const m = calc.moves ?? [];
  const right = paid === 0 ? m.length === 0 : m.length === 1 && m[0].from === `${calc.subject}.money` && m[0].to === 'outside.economy.money' && m[0].amount === paid && m[0].reason === reason && m[0].department === undefined;
  if (!right) throw new Error(`${calc.rule} of ${calc.subject} must be one move of ${paid} from its money to outside.economy.money with the reason "${reason}"`);
  return kept === c[count] ? [] : [{ address: `${calc.subject}.${count}`, value: kept }];
}

/** Is this the yearly tribute (section 11: automatic, after the loan and before the upkeep)? Then its moves must be exactly those of the
 *  terms (peace-terms.ts) for the money it had (inputs.money). Returns the years of peace left and missed as values to set, else null. */
function tributeSets(state: GameState, calc: Calculation): { address: string; value: number }[] | null {
  if (calc.rule !== tributeRule) return null;
  const c = findCountry(state, calc.subject);
  const { money } = calc.inputs;
  if (!(money >= 0 && money <= c.money)) throw new Error(`${tributeRule} of ${calc.subject} needs the money it had: ${String(money)}`);
  const plan = tributePlan(state, c, money);
  const right = tributeMoves(plan);
  const given = calc.moves ?? [];
  const same = given.length === right.length && right.every((r, i) => {
    const m = given[i];
    return m.from === r.from && m.to === r.to && m.amount === r.amount && m.reason === r.reason && m.department === undefined;
  });
  if (plan.length === 0 || !same) throw new Error(`${tributeRule} of ${calc.subject} must make exactly these moves: ${JSON.stringify(right)}`);
  return plan.flatMap(({ peace, left, missed }) => {
    const address = `world.peaces.${peace.first}|${peace.second}`;
    return [...(missed !== peace.missed ? [{ address: `${address}.missed`, value: missed }] : []), ...(left !== peace.left ? [{ address, value: left }] : [])];
  });
}

/** Is this the yearly fee of a vassal (section 26: automatic, after loan and tribute)? Then its move must be exactly that of vassal-terms.ts. Nothing else to set. */
function feeSets(state: GameState, calc: Calculation): { address: string; value: number }[] | null {
  if (calc.rule !== feeRule) return null;
  const plan = feePlan(state, findCountry(state, calc.subject));
  if (plan === null) throw new Error(`${calc.subject} is no vassal and owes no fee`);
  const right = feeMoves(plan);
  if (JSON.stringify(calc.moves ?? []) !== JSON.stringify(right)) throw new Error(`${feeRule} of ${calc.subject} must make exactly these moves: ${JSON.stringify(right)}`);
  return [];
}

/** Is this a conquest (section 29)? Then its moves must be exactly those of conquest-terms.ts: no department pays, and nothing is left behind. */
function isConquest(state: GameState, calc: Calculation): boolean {
  if (calc.rule !== conquestRule) return false;
  const loser = Object.keys(state.conquered).at(-1) as string;
  const right = conquestMoves(state, calc.subject, loser);
  if (JSON.stringify(calc.moves) !== JSON.stringify(right)) throw new Error(`${conquestRule} of ${loser} must make exactly these moves: ${JSON.stringify(right)}`);
  return true;
}

/** What the departments have left after these payments, as values to set. Fails if a payment names no department, or more
 *  than its department has left. */
function departmentSets(state: GameState, moves: NonNullable<Calculation['moves']>): { address: string; value: number }[] {
  const left = new Map<string, number>();
  for (const m of moves) {
    const p = m.from.split('.');
    if (p.length !== 2 || p[0] === 'outside' || p[1] !== 'money') {
      if (m.department !== undefined) throw new Error(`Only a payment from a country's money has a department: ${m.from}`);
      continue;
    }
    if (m.department === undefined || !(departmentKeys as readonly string[]).includes(m.department)) {
      throw new Error(`A payment from ${m.from} must name its department: ${String(m.department)}`);
    }
    const address = `${p[0]}.budget.${m.department}`;
    const has = left.get(address) ?? findCountry(state, p[0]).budget[m.department];
    if (m.amount > has) throw new Error(`${address} would go below 0: ${has} − ${m.amount}`);
    left.set(address, has - m.amount);
  }
  return [...left].map(([address, value]) => ({ address, value }));
}

/**
 * Records one calculation and makes its changes: first the moves (through the ledger), then the sets. Refused, with
 * nothing changed, if a payment has no department or is above what it may spend, a loan is not paid by its terms, the rule, section or subject is missing or unknown, an input or result is not a finite number,
 * a move is refused by the ledger, or a set has an unknown address, names a ledger account or a value that is not a
 * finite number 0 or more (happiness and relations: from −100 to 100).
 */
export function calculate(state: GameState, calc: Calculation): CalcEntry {
  if (typeof calc.rule !== 'string' || calc.rule.trim() === '') throw new Error('A calculation needs a rule');
  if (typeof calc.section !== 'string' || calc.section.trim() === '') throw new Error('A calculation needs a section');
  if (calc.note !== undefined && (typeof calc.note !== 'string' || calc.note.trim() === '')) throw new Error('A note must be text');
  checkSubject(state, calc.subject);
  checkNumbers('Inputs', calc.inputs);
  checkNumbers('Results', calc.result);
  const inflation = isInflation(calc) || isConquest(state, calc);
  const loan = inflation ? null : loanSets(state, calc) ?? tributeSets(state, calc) ?? feeSets(state, calc) ?? upkeepSets(state, calc) ?? satelliteSets(state, calc);
  const sets = [...(calc.sets ?? []), ...(loan ?? []), ...(inflation || loan !== null ? [] : departmentSets(state, calc.moves ?? []))];
  const slots: ValueSlot[] = [];
  for (const s of sets) {
    slots.push(resolveValue(state, s.address));
    if (s.address.endsWith('.happiness') || s.address.startsWith('world.relations.')) {
      if (!(s.value >= -100 && s.value <= 100)) throw new Error(`${s.address} must be from -100 to 100: ${s.value}`);
      continue;
    }
    if (s.address.startsWith('world.wars.') && s.address.endsWith('.front')) {
      if (!(s.value >= -1 && s.value <= 1)) throw new Error(`${s.address} must be from -1 to 1: ${s.value}`);
      continue;
    }
    if (typeof s.value !== 'number' || !Number.isFinite(s.value) || s.value < 0) {
      throw new Error(`${s.address} must be set to a finite number, 0 or more: ${s.value}`);
    }
    if (s.address.endsWith('.system') && systemKeys[s.value - 1] === undefined) throw new Error(`${s.address} must be the number of a system: ${s.value}`);
  }

  const startMoveId = state.ledger.nextId;
  const outsideBefore = { ...state.ledger.outside };
  const moveIds: number[] = [];
  try {
    for (const m of calc.moves ?? []) {
      const reason = m.reason === undefined ? calc.rule : m.reason;
      const rec = move(state, { from: m.from, to: m.to, amount: m.amount, reason });
      if (m.department !== undefined) rec.department = m.department;
      rec.calcId = state.calcLog.nextId;
      moveIds.push(rec.id);
    }
  } catch (e) {
    rollbackTo(state, startMoveId);
    state.ledger.outside = outsideBefore;
    throw e;
  }

  const changes: ValueChange[] = [];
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
  if (calc.note !== undefined) entry.note = calc.note;
  state.calcLog.nextId++;
  state.calcLog.entries.push(entry);
  return entry;
}

/** Every value at one moment, and how far the calculation and move numbers had got. Plain data. */
export interface CalcSnapshot {
  nextCalcId: number;
  nextMoveId: number;
  /** Value by value address. */
  values: Record<string, number>;
}

/** Takes a snapshot of every value address of the world and of every country. */
export function calcSnapshot(state: GameState): CalcSnapshot {
  const v: Record<string, number> = {};
  for (const r of goodKeys) if (state.prices[r] !== undefined) v[`world.prices.${r}`] = state.prices[r];
  for (const [k, n] of Object.entries(state.relations)) v[`world.relations.${k}`] = n;
  for (const [k, d] of Object.entries(state.deals)) v[`world.deals.${k}`] = d.status;
  for (const [k, a] of Object.entries(state.agreements)) v[`world.agreements.${k}`] = a.status;
  for (const [k, a] of Object.entries(state.alliances)) {
    v[`world.alliances.${k}`] = a.status;
    v[`world.alliances.${k}.ends`] = a.ends;
    v[`world.alliances.${k}.renewal`] = a.renewal;
  }
  for (const [k, x] of Object.entries(state.sanctions)) v[`world.sanctions.${k}`] = x.status;
  for (const what of ['satelliteShares', 'civilShares'] as const) for (const [k, x] of Object.entries(state[what])) v[`world.${what}.${k}`] = x.status;
  for (const [k, w] of Object.entries(state.wars)) {
    v[`world.wars.${k}`] = w.status;
    for (const what of ['front', 'winner', 'offer', 'helping', 'supporting', 'attacked'] as const) v[`world.wars.${k}.${what}`] = w[what];
  }
  for (const [k, q] of Object.entries(state.warQuestions)) v[`world.warQuestions.${k}`] = q.status;
  for (const [k, x] of Object.entries(state.vassals)) v[`world.vassals.${k}`] = x.status;
  for (const [k, p] of Object.entries(state.peaces)) {
    v[`world.peaces.${k}`] = p.left;
    v[`world.peaces.${k}.missed`] = p.missed;
  }
  for (const [k, x] of Object.entries(state.conquered)) v[`world.conquered.${k}`] = x.share;
  for (const [k, x] of Object.entries(state.uprisings)) for (const what of uprisingFields) v[`world.uprisings.${k}.${what}`] = x[what];
  for (const [k, x] of Object.entries(state.bombings)) v[`world.bombings.${k}`] = x.launched;
  for (const [k, l] of Object.entries(state.loans)) {
    v[`world.loans.${k}`] = l.status;
    for (const what of ['owed', 'interest', 'missed'] as const) v[`world.loans.${k}.${what}`] = l[what];
  }
  for (const c of state.countries) {
    const id = c.data.id;
    for (const k of plainValueKeys) v[`${id}.${k}`] = c[k];
    v[`${id}.system`] = systemKeys.indexOf(c.system) + 1;
    for (const k of peopleKeys) v[`${id}.people.${k}`] = c.people[k];
    for (const k of economicSectorKeys) v[`${id}.output.${k}`] = c.output[k];
    for (const k of capitalKeys) v[`${id}.capital.${k}`] = c.capital[k];
    for (const k of foodRecordKeys) v[`${id}.food.${k}`] = c.food[k];
    for (const k of departmentKeys) {
      v[`${id}.departmentShares.${k}`] = c.departmentShares[k];
      v[`${id}.budget.${k}`] = c.budget[k];
    }
    for (const [k, n] of Object.entries(c.diplomacyShares)) v[`${id}.diplomacyShares.${k}`] = n;
    for (const [k, n] of Object.entries(c.spyingShares)) v[`${id}.spyingShares.${k}`] = n;
    for (const k of forceKeys) v[`${id}.forces.${k}`] = c.forces[k];
    for (const [k, n] of Object.entries(c.forceShares)) v[`${id}.forceShares.${k}`] = n;
    for (const [k, n] of Object.entries(c.thefts)) v[`${id}.thefts.${k}`] = n;
    for (const what of researchKeys) for (const [k, n] of Object.entries(c.research[what])) v[`${id}.research.${what}.${k}`] = n;
    for (const r of resourceKeys) v[`${id}.extractionCapacity.${r}`] = c.extractionCapacity[r];
    for (const r of resourceKeys) for (const t of Object.keys(c.capacityBuilds[r])) v[`${id}.capacityBuilds.${r}.${t}`] = c.capacityBuilds[r][t];
    for (const course of courseKeys) for (const t of Object.keys(c.education[course])) v[`${id}.education.${course}.${t}`] = c.education[course][t];
  }
  return { nextCalcId: state.calcLog.nextId, nextMoveId: state.ledger.nextId, values: v };
}

/**
 * Checks the log against an earlier snapshot (section 42 rule 5). Returns the problems found; an empty list means
 * every change since then is explained:
 * - every value now equals its value then plus the logged changes in between (nothing changed without an entry),
 *   and each logged change starts from the value it found;
 * - a conquered country has left none of its amounts behind; its other values end with it;
 * - the entries in between are all there, numbered without gaps;
 * - every move in between was made by a logged calculation, and every move an entry names exists and points back
 *   to it.
 * Account balances are checked by checkLedger.
 */
export function checkCalcLog(before: CalcSnapshot, state: GameState): string[] {
  const problems: string[] = [];
  const now = calcSnapshot(state);
  const expected: Record<string, number> = { ...before.values };
  const entryIds = new Set<number>();
  let id = before.nextCalcId;
  for (const e of state.calcLog.entries) {
    if (e.id < before.nextCalcId) continue;
    if (e.id !== id) problems.push(`Calculation ${id} is missing or out of order (found ${e.id})`);
    id = e.id + 1;
    entryIds.add(e.id);
    for (const ch of e.changes) {
      if ((expected[ch.address] ?? 0) !== ch.before) { // a missing year group, build, research, diplomacy, spying, relation or deal value is 0
        problems.push(`Calculation ${e.id} (${e.rule}) found ${ch.address} at ${ch.before}, but it was ${expected[ch.address]}`);
      }
      expected[ch.address] = ch.after;
    }
    if (e.rule === conquestRule) {
      // The new record names the loser; it may be a free country again by now.
      for (const loser of e.changes.filter((ch) => ch.address.startsWith('world.conquered.') && ch.before === 0).map((ch) => ch.address.split('.')[2])) {
        for (const addr of Object.keys(expected)) {
          if (!addr.startsWith(`${loser}.`)) continue;
          if (isAdded(addr) && expected[addr] !== 0) problems.push(`The conquest of ${loser} left ${expected[addr]} at ${addr}`);
          delete expected[addr];
        }
      }
    }
  }
  if (id !== now.nextCalcId) problems.push(`Calculations ${id} to ${now.nextCalcId - 1} are missing from the log`);
  for (const addr of new Set([...Object.keys(expected), ...Object.keys(now.values)])) {
    if ((expected[addr] ?? 0) !== (now.values[addr] ?? 0)) {
      problems.push(`${addr} is ${now.values[addr]}, but the logged changes give ${expected[addr]}`);
    }
  }
  const movesById = new Map<number, Move>();
  for (const m of state.ledger.moves) {
    if (m.id < before.nextMoveId) continue;
    movesById.set(m.id, m);
    if (m.calcId === undefined) problems.push(`Move ${m.id} (${m.reason}) was made outside any calculation`);
    else if (!entryIds.has(m.calcId)) problems.push(`Move ${m.id} names calculation ${m.calcId}, which is not in the log`);
  }
  for (const e of state.calcLog.entries) {
    if (!entryIds.has(e.id)) continue;
    for (const mid of e.moveIds) {
      const m = movesById.get(mid);
      if (!m) problems.push(`Calculation ${e.id} names move ${mid}, which is not in the record`);
      else if (m.calcId !== e.id) problems.push(`Calculation ${e.id} names move ${mid}, which points to calculation ${m.calcId}`);
    }
  }
  return problems;
}
