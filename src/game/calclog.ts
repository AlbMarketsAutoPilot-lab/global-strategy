// Calculation log (Phase 2 step 4; section 41 item 9, section 42 rule 5): the game says why a value changed. Every
// change is made by one calculation, which records the rule, its inputs and its result, then makes the change:
// money, debt, resources and workers through ledger moves (ledger.ts), every other value by a recorded set with its
// value before and after. The yearly report (step 6) is built from this log.
//
// Value addresses (plain text, saved with the game), for values that are not ledger accounts:
//   <country>.gdp  .resourceSales  .peopleMoney  .nationalIncome  .industry  .infrastructure  .science  .military  .culture  .diplomaticInfluence  .timberM3  .unemployed  .unemploymentRate  .budgetEfficiency  .servicesPerPerson  .taxRate  .systemChangeOpen  .happiness  .unhappyTurns  .revolt  .strike
//   <country>.system   (Phase 6 step 6; the system of government as its number in systemKeys, from 1)
//   <country>.people.<children|workingAge|elderly>
//   <country>.output.<sector>   (Phase 5 step 1; the 9 economic sectors)
//   <country>.capital.<sector>   (Phase 5 step 1; every economic sector except mining)
//   <country>.food.<needed|fish|farmed|imported|shortage>   (Phase 5 step 4)
//   <country>.departmentShares.<department>  .budget.<department>   (Phase 6 step 3; what the department may still spend)
//   <country>.diplomacyShares.<other country>   (Phase 8 step 1; missing = 0, set to 0 removes it)
//   <country>.research.<level|points|share>.<sub-branch>   (Phase 7 step 1; missing = 0, set to 0 removes it)
//   <country>.extractionCapacity.<resource>
//   <country>.capacityBuilds.<resource>.<turn ready>   (capacity being built, Phase 4 step 2; missing = 0, set to 0 removes it)
//   <country>.education.<skilled|expert>.<turn enrolled>   (a year group, Phase 3 step 5; missing = 0, set to 0 removes it)
//   world.prices.<resource or food>   (Phase 4 step 5; only goods with a price)
//   world.relations.<country>|<country>   (Phase 8 step 2; −100 to 100; in alphabetical order; missing = 0, set to 0 removes it)
//   world.deals.<number>   (Phase 8 step 3; 1 = open offer, 2 = agreed; set to 0 removes the deal)
//   world.agreements.<country>|<country>   (Phase 8 step 4; trade agreement: 1 = proposed, 2 = in force; missing = 0, set to 0 removes it)
//   world.sanctions.<alliance>|<country or alliance>:<id>   (Phase 8 step 5; 1 = in force; missing = 0, set to 0 removes it)
//   world.invitations.<leader>|<country>   (Phase 9 step 1; 1 = invited, 2 = asked to join; missing = 0, set to 0 removes it)
//   world.allianceWaits.<leader>|<country>   (Phase 9 step 1; the first turn it can join again; missing = 0, set to 0 removes it)
//   world.loans.<lender>|<borrower>  .owed  .interest   (Phase 10 steps 1 to 3; the lender is a country or alliance:<id>; 1 = offer or request, 2 = agreed, 3 = running, 4 = in default; missing = 0, set to 0 removes it)
//   <country>.membership.<alliance>   (Phase 9 step 1; 1 = voluntary, 2 = forced; missing = 0, set to 0 = no member; the alliance goes with its last member)
//   alliance.<id>.shares.<diplomacy|science|reserve>  .split.<the same>   (Phase 9 step 2; an alliance that is gone = 0)
//   alliance.<id>.diplomacyShares.<country>   (Phase 9 step 3; the leader's order; missing = 0, set to 0 removes it)
//   alliance.<id>.scienceShares.<country>  .topUp.<country>   (Phase 9 step 4; the leader's order, and what the alliance may still pay for that member's scientists this turn; missing = 0, set to 0 removes it)
//   alliance.<id>.independence.<country>  .growth.<country>.<turn>   (Phase 9 step 5; a forced member's good turns in a row, and GDP ÷ last year's GDP; missing = 0, set to 0 removes it)
// Money, debt, stocks and workers are never set here: they change only through ledger moves.
import { alliancePartKeys, type AlliancePartKey, type GameState } from './state.ts';
import type { CapitalKey, CountryState, DepartmentKey, FoodRecordKey, GoodKey, ResearchKey, ResourceKey, SubBranchKey } from './world-turn1.ts';
import { capitalKeys, departmentKeys, foodRecordKeys, goodKeys, researchKeys, resourceKeys, subBranchKeys, systemKeys } from './world-turn1.ts';
import { allianceNamed, debtPaid, defaultMoves, duePart, interestOf, interestReason, isAllianceParty, loanAddress, openLoanOf, paymentOf, payoutMoves, repayMoves, withheldInterestReason, type LoanMove } from './loan-terms.ts';
import { balance, courseKeys, economicSectorKeys, move, rollbackTo, type CourseKey, type EconomicSectorKey, type Move } from './ledger.ts';

export const plainValueKeys = [
  'gdp', 'resourceSales', 'peopleMoney', 'nationalIncome', 'industry', 'infrastructure', 'science', 'military', 'culture', 'diplomaticInfluence', 'timberM3',
  'unemployed', 'unemploymentRate', 'budgetEfficiency', 'servicesPerPerson', 'taxRate', 'systemChangeOpen', 'happiness',
  'unhappyTurns', 'revolt', 'strike',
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

/** What a country is in this alliance: 0 = no member, 1 = voluntary, 2 = forced. */
function membershipSlot(state: GameState, c: CountryState, allianceId: string): ValueSlot {
  const alliance = (): GameState['alliances'][number] | undefined => state.alliances.find((a) => a.id === allianceId);
  const member = () => alliance()?.members.find((m) => m.countryId === c.data.id);
  return { get: () => { const m = member(); return m === undefined ? 0 : m.type === 'forced' ? 2 : 1; }, set: (v) => {
    const a = alliance();
    if (a === undefined) throw new Error(`Unknown alliance: ${allianceId}`);
    if (v !== 0 && v !== 1 && v !== 2) throw new Error(`${c.data.id}.membership.${allianceId} must be 0, 1 or 2: ${v}`);
    if (v !== 0 && c.allianceId !== null && c.allianceId !== allianceId) throw new Error(`${c.data.id} is already in the alliance ${c.allianceId}`);
    a.members = a.members.filter((m) => v !== 0 || m.countryId !== c.data.id);
    if (v === 0) {
      if (c.allianceId === allianceId) c.allianceId = null;
      if (a.members.length === 0) state.alliances = state.alliances.filter((x) => x !== a);
      return;
    }
    const type = v === 2 ? 'forced' : 'voluntary';
    const m = member();
    if (m === undefined) a.members.push({ countryId: c.data.id, type });
    else m.type = type;
    c.allianceId = allianceId;
  } };
}

function resolveValue(state: GameState, address: string): ValueSlot {
  const p = address.split('.');
  if (p[0] === 'alliance' && p.length === 4 && (p[2] === 'shares' || p[2] === 'split') && (alliancePartKeys as readonly string[]).includes(p[3])) {
    const of = state.alliances.find((a) => a.id === p[1])?.[p[2]];
    const k = p[3] as AlliancePartKey;
    return { get: () => of?.[k] ?? 0, set: (v) => { if (of === undefined) throw new Error(`Unknown alliance: ${p[1]}`); of[k] = v; } };
  }
  if (p[0] === 'alliance' && p.length === 4 && (p[2] === 'diplomacyShares' || p[2] === 'scienceShares' || p[2] === 'topUp' || p[2] === 'independence')) {
    const of = state.alliances.find((a) => a.id === p[1])?.[p[2]];
    const k = findCountry(state, p[3]).data.id;
    return { get: () => of?.[k] ?? 0, set: (v) => {
      if (of === undefined) throw new Error(`Unknown alliance: ${p[1]}`);
      if (v === 0) delete of[k]; else of[k] = v;
    } };
  }
  if (p[0] === 'alliance' && p.length === 5 && p[2] === 'growth' && /^[1-9][0-9]*$/.test(p[4])) {
    const of = state.alliances.find((a) => a.id === p[1])?.growth;
    const k = findCountry(state, p[3]).data.id;
    return { get: () => of?.[k]?.[p[4]] ?? 0, set: (v) => {
      if (of === undefined) throw new Error(`Unknown alliance: ${p[1]}`);
      if (v !== 0) { (of[k] ??= {})[p[4]] = v; return; }
      if (of[k] === undefined) return;
      delete of[k][p[4]];
      if (Object.keys(of[k]).length === 0) delete of[k];
    } };
  }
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
  if (p[0] === 'world' && p[1] === 'invitations' && p.length === 3) {
    return { get: () => state.invitations[p[2]]?.status ?? 0, set: (v) => {
      if (v === 0) { delete state.invitations[p[2]]; return; }
      if (state.invitations[p[2]] === undefined) throw new Error(`No invitation to change: ${address}`);
      state.invitations[p[2]].status = v;
    } };
  }
  if (p[0] === 'world' && p[1] === 'allianceWaits' && p.length === 3) {
    const [a, b, more] = p[2].split('|');
    if (b === undefined || more !== undefined || a === b) throw new Error(`Unknown value address: ${address}`);
    findCountry(state, a);
    findCountry(state, b);
    return { get: () => state.allianceWaits[p[2]] ?? 0, set: (v) => { if (v === 0) delete state.allianceWaits[p[2]]; else state.allianceWaits[p[2]] = v; } };
  }
  if (p[0] === 'world' && p[1] === 'sanctions' && p.length === 3) {
    if (!/^[^|]+\|(country|alliance):[^|]+$/.test(p[2])) throw new Error(`Unknown value address: ${address}`);
    return { get: () => state.sanctions[p[2]]?.status ?? 0, set: (v) => {
      if (v === 0) { delete state.sanctions[p[2]]; return; }
      if (state.sanctions[p[2]] === undefined) throw new Error(`No sanction to change: ${address}`);
      state.sanctions[p[2]].status = v;
    } };
  }
  if (p[0] === 'world' && p[1] === 'loans' && (p.length === 3 || (p.length === 4 && (p[3] === 'owed' || p[3] === 'interest')))) {
    const parties = p[2].split('|');
    if (parties.length !== 2 || parties[0] === parties[1]) throw new Error(`Unknown value address: ${address}`);
    findCountry(state, parties[1]);
    if (!isAllianceParty(parties[0])) findCountry(state, parties[0]);
    const what = p.length === 4 ? (p[3] as 'owed' | 'interest') : 'status';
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
  if (p.length === 3 && p[1] === 'membership') return membershipSlot(state, c, p[2]);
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
  /** Ledger moves to make; a move without a reason gets the rule's name. A payment from a country's money must name the
   *  department that pays (except inflation on the reserve, the contribution to its alliance and payments of loans); what that department may still spend goes down by the same amount. */
  moves?: { from: string; to: string; amount: number; reason?: string; department?: DepartmentKey }[];
  /** Other values to set, in order. Each new value must be a finite number, 0 or more; happiness and relations from −100 to 100. */
  sets?: { address: string; value: number }[];
  /** Optional plain-text explanation kept with the entry, for example why an order was refused. */
  note?: string;
}

/** Only these calculations may take money from a country without a department: inflation on the reserve, which is a loss and not a
 *  payment (Phase 6 step 5b, budget.ts; also on the reserve of an alliance), the contribution to its alliance and loans (below). */
export const inflationRule = 'reserveInflation';
export const inflationReason = 'inflation on the reserve';

/** Is this exactly that loss: one move of the country's own money out of the economy, with its fixed reason? */
function isInflation(calc: Calculation): boolean {
  if (calc.rule !== inflationRule) return false;
  const m = calc.moves ?? [];
  const from = `${calc.subject}.${calc.subject.startsWith('alliance.') ? 'budget' : 'money'}`;
  if (m.length !== 1 || m[0].from !== from || m[0].to !== 'outside.economy.money' || m[0].reason !== inflationReason || m[0].department !== undefined) {
    throw new Error(`${inflationRule} must be one move from ${from} to outside.economy.money with the reason "${inflationReason}"`);
  }
  return true;
}

/** Phase 9 step 2: a member's contribution to its alliance (section 11: from the national budget, before the departments). */
export const contributionRule = 'allianceContribution';
export const contributionReason = 'alliance contribution';
/** The only rules, beside inflation, that take money out of an alliance's budget: contributions that go back, shares of its income,
 *  its diplomacy (Phase 9 step 3) and its part of a member's scientists (step 4), which leave the economy like a country's. */
export const returnRule = 'allianceReturn';
export const returnReason = 'alliance contribution returned';
export const incomeShareRule = 'allianceIncomeShare';
export const incomeShareReason = 'alliance income share';
/** What a member in default would get, on its way to its lender (Phase 10 step 3, section 33). It is no income of that member. */
export const incomeWithheldReason = 'alliance income share withheld';
export const returnWithheldReason = 'alliance contribution withheld';
export const diplomacyRule = 'diplomacyPayment';
export const diplomacyReason = 'diplomacy';
export const lostReason = 'lost to budget efficiency';
export const scienceRule = 'sciencePayment';
export const scientistsReason = 'scientists';

/** Is this exactly that contribution: one move from a member to its own alliance, at most its percentage of the national income? */
function isContribution(state: GameState, calc: Calculation): boolean {
  if (calc.rule !== contributionRule) return false;
  const m = calc.moves ?? [];
  const c = findCountry(state, calc.subject);
  const type = state.alliances.find((a) => a.id === c.allianceId)?.members.find((x) => x.countryId === calc.subject)?.type;
  if (type === undefined) throw new Error(`${calc.subject} is in no alliance and pays no contribution`);
  if (m.length !== 1 || m[0].from !== `${calc.subject}.money` || m[0].to !== `alliance.${c.allianceId}.budget` || m[0].reason !== contributionReason || m[0].department !== undefined) {
    throw new Error(`${contributionRule} must be one move from ${calc.subject}.money to alliance.${c.allianceId}.budget with the reason "${contributionReason}"`);
  }
  const most = c.nationalIncome * state.settings.allianceContribution[type];
  if (!(m[0].amount <= most * (1 + 1e-12))) throw new Error(`The contribution of ${calc.subject} is above ${most}: ${m[0].amount}`);
  return true;
}

/** Fails if a move takes money out of an alliance's budget and is not one of the fixed ones: to a member of that alliance, diplomacy
 *  within what its split has left for it, or the scientists of a member (the subject) within its top-up and what the split has left for
 *  science. Returns what is left of these as values to set. */
function checkAlliancePayments(state: GameState, calc: Calculation): { address: string; value: number }[] {
  let diplomacy = 0;
  let science = 0;
  const own = calc.rule === scienceRule ? state.alliances.find((a) => a.members.some((x) => x.countryId === calc.subject)) : undefined;
  for (const m of calc.moves ?? []) {
    if (!m.from.startsWith('alliance.')) continue;
    if (own !== undefined && m.from === `alliance.${own.id}.budget` && m.to === 'outside.economy.money' && (m.reason === scientistsReason || m.reason === lostReason)) {
      science += m.amount;
      continue;
    }
    const reason = calc.rule === returnRule ? returnReason : calc.rule === incomeShareRule ? incomeShareReason : null;
    if (calc.rule === diplomacyRule && m.from === `${calc.subject}.budget` && m.to === 'outside.economy.money' && (m.reason === diplomacyReason || m.reason === lostReason)) {
      diplomacy += m.amount;
      continue;
    }
    const members = state.alliances.find((a) => `alliance.${a.id}` === calc.subject)?.members ?? [];
    if (reason === null || m.reason !== reason || m.from !== `${calc.subject}.budget` || !members.some((x) => m.to === `${x.countryId}.money`)) {
      throw new Error(`No rule allows this payment from ${m.from} to ${m.to}: ${calc.rule}, ${String(m.reason)}`);
    }
  }
  const spent: [string, number][] = [];
  if (diplomacy > 0) spent.push([`${calc.subject}.split.diplomacy`, diplomacy]);
  if (own !== undefined && science > 0) spent.push([`alliance.${own.id}.split.science`, science], [`alliance.${own.id}.topUp.${calc.subject}`, science]);
  return spent.map(([address, amount]) => {
    const has = valueAt(state, address);
    if (amount > has) throw new Error(`${address} would go below 0: ${has} − ${amount}`);
    return { address, value: has - amount };
  });
}

/** Reasons of moves into an alliance's budget that are real income, shared out equally at the end of stage 8 (section 24). Phase 10
 *  pays the interest, Phase 12 the tribute. */
export const realIncomeReasons: readonly string[] = [interestReason, withheldInterestReason, 'tribute'];

/** This turn's real income of an alliance that is not shared out yet. It is in the budget, but nobody may split, spend or lend it. */
export function incomeNotShared(state: GameState, allianceId: string): number {
  const account = `alliance.${allianceId}.budget`;
  const moves = state.ledger.moves;
  let income = 0;
  for (let i = moves.length - 1; i >= 0 && moves[i].turn === state.turn; i--) {
    if (moves[i].to === account && realIncomeReasons.includes(moves[i].reason)) income += moves[i].amount;
    if (moves[i].from === account && (moves[i].reason === incomeShareReason || moves[i].reason === incomeWithheldReason)) income -= moves[i].amount;
  }
  return income;
}

/** Phase 10 steps 1 and 3: the rules that move the money and the debt of a loan (section 11: before the departments). The subject is the
 *  borrower. */
export const loanRules = { payout: 'loanPayout', instalment: 'loanInstalment', repayment: 'loanRepayment', default: 'loanDefault', withheld: 'loanWithheld' } as const;
export const missedRule = 'loanMissed';

/** The countries that missed an instalment this turn, from the log. */
export function missedThisTurn(state: GameState): Set<string> {
  const out = new Set<string>();
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) if (entries[i].rule === missedRule) out.add(entries[i].subject);
  return out;
}

/** Is this one of those rules? Then its moves must be exactly the ones the terms of the borrower's loan give: the whole loan, this
 *  year's payment, a payment beside it of at most what is owed, the same from
 *  money that its alliance withholds, or the unpaid interest that a default adds to the debt. Returns the new state of the loan as values to set, else null. */
function loanSets(state: GameState, calc: Calculation): { address: string; value: number }[] | null {
  if (!(Object.values(loanRules) as string[]).includes(calc.rule)) return null;
  const loan = openLoanOf(state, calc.subject);
  const statuses: Record<string, readonly number[]> = { [loanRules.payout]: [2], [loanRules.instalment]: [3], [loanRules.default]: [3], [loanRules.repayment]: [3, 4], [loanRules.withheld]: [4] };
  if (loan === null || !statuses[calc.rule].includes(loan.status)) throw new Error(`${calc.subject} has no loan for ${calc.rule}`);
  const given = calc.moves ?? [];
  const address = loanAddress(loan);
  const mustBe = (right: LoanMove[]): void => {
    const same = given.length === right.length && right.every((r, i) => {
      const m = given[i];
      return m.from === r.from && m.to === r.to && m.amount === r.amount && m.reason === r.reason && m.department === undefined;
    });
    if (!same) throw new Error(`${calc.rule} of ${calc.subject} must make exactly these moves: ${JSON.stringify(right)}`);
  };
  if (calc.rule === loanRules.payout) {
    mustBe(payoutMoves(loan));
    const alliance = allianceNamed(state, loan.lender);
    if (alliance !== null && loan.amount > alliance.budget - incomeNotShared(state, alliance.id)) {
      throw new Error(`${loan.lender} cannot lend ${loan.amount}: it has ${alliance.budget}, with income that must be shared out`);
    }
    return [{ address, value: 3 }, { address: `${address}.owed`, value: loan.amount }];
  }
  if (calc.rule === loanRules.default) {
    if (!missedThisTurn(state).has(calc.subject)) throw new Error(`${calc.subject} has not missed an instalment this turn`);
    const interest = interestOf(loan.owed, state.settings);
    mustBe(defaultMoves(loan, interest));
    return [{ address, value: 4 }, { address: `${address}.owed`, value: loan.owed + interest }, ...(interest === 0 ? [] : [{ address: `${address}.interest`, value: interest }])];
  }
  let amount = 0;
  for (const m of given) if (m.from === `${calc.subject}.money`) amount += m.amount;
  const due = calc.rule === loanRules.instalment ? paymentOf(loan, state.settings) : duePart(loan, amount);
  const settled = debtPaid(loan, due.interest, due.repaid);
  if (!(settled > 0 && settled <= loan.owed)) throw new Error(`${calc.subject} cannot repay ${settled}: it owes ${loan.owed}`);
  if (calc.rule === loanRules.withheld) {
    const own = findCountry(state, calc.subject).allianceId;
    const { reason } = given[0];
    if (own === null || (reason !== incomeWithheldReason && reason !== returnWithheldReason)) throw new Error(`No rule allows this payment to ${calc.subject}: ${calc.rule}, ${String(reason)}`);
    const income = incomeNotShared(state, own);
    const has = reason === incomeWithheldReason ? income : balance(state, `alliance.${own}.budget`) - income;
    if (amount > has) throw new Error(`alliance.${own} cannot withhold ${amount}: it has ${has}`);
    mustBe([{ from: `alliance.${own}.budget`, to: `${calc.subject}.money`, amount, reason }, ...repayMoves(loan, due.interest, due.repaid, true)]);
  } else mustBe(repayMoves(loan, due.interest, due.repaid));
  const owed = loan.owed - settled;
  return [{ address: `${address}.owed`, value: owed }, ...(loan.status === 4 && due.interest > 0 ? [{ address: `${address}.interest`, value: loan.interest - due.interest }] : []),
    ...(owed === 0 ? [{ address, value: 0 }] : [])];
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
 * nothing changed, if a payment has no department or is above what it may spend, a loan is not paid by its terms, no rule allows a payment from an alliance, the rule, section or subject is missing or unknown, an input or result is not a finite number,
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
  const free = isInflation(calc) || isContribution(state, calc);
  const loan = free ? null : loanSets(state, calc);
  const sets = [...(calc.sets ?? []), ...(loan ?? []), ...(free || loan !== null ? [] : [...checkAlliancePayments(state, calc), ...departmentSets(state, calc.moves ?? [])])];
  const slots: ValueSlot[] = [];
  for (const s of sets) {
    slots.push(resolveValue(state, s.address));
    if (s.address.endsWith('.happiness') || s.address.startsWith('world.relations.')) {
      if (!(s.value >= -100 && s.value <= 100)) throw new Error(`${s.address} must be from -100 to 100: ${s.value}`);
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
  for (const [k, x] of Object.entries(state.sanctions)) v[`world.sanctions.${k}`] = x.status;
  for (const [k, l] of Object.entries(state.loans)) {
    v[`world.loans.${k}`] = l.status;
    v[`world.loans.${k}.owed`] = l.owed;
    v[`world.loans.${k}.interest`] = l.interest;
  }
  for (const [k, i] of Object.entries(state.invitations)) v[`world.invitations.${k}`] = i.status;
  for (const [k, n] of Object.entries(state.allianceWaits)) v[`world.allianceWaits.${k}`] = n;
  for (const a of state.alliances) for (const k of alliancePartKeys) {
    v[`alliance.${a.id}.shares.${k}`] = a.shares[k];
    v[`alliance.${a.id}.split.${k}`] = a.split[k];
  }
  for (const a of state.alliances) for (const what of ['diplomacyShares', 'scienceShares', 'topUp', 'independence'] as const) for (const [k, n] of Object.entries(a[what])) v[`alliance.${a.id}.${what}.${k}`] = n;
  for (const a of state.alliances) for (const [k, years] of Object.entries(a.growth)) for (const [t, n] of Object.entries(years)) v[`alliance.${a.id}.growth.${k}.${t}`] = n;
  for (const a of state.alliances) for (const m of a.members) v[`${m.countryId}.membership.${a.id}`] = m.type === 'forced' ? 2 : 1;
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
      if ((expected[ch.address] ?? 0) !== ch.before) { // a missing year group, build, research, diplomacy, relation or deal value is 0
        problems.push(`Calculation ${e.id} (${e.rule}) found ${ch.address} at ${ch.before}, but it was ${expected[ch.address]}`);
      }
      expected[ch.address] = ch.after;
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
