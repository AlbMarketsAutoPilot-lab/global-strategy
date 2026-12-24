// Also atomic bombs with kind 'atomic' (step 8, what they do is in bombs.ts): the defence department pays, after the military satellites.
// Military satellites, and with kind 'civil' the civil ones (step 5e-3, what they add is in civil-satellites.ts): the economy department pays for
// them, there is no attack to supply first, and their materials are bought right after those of the forces (civilMaterialOrders).
// Military satellites (Phase 12 step 5e, sections 47 to 49 and 53; owner, 24 December 2026): a few single objects at a very high price, no
// force like the others: no soldiers, not part of country.military. What they see is in knowledge.ts, the terms in satellite-terms.ts.
// A country orders how many it wants to have (country.milSatelliteGoal, 0 at the start) and the order stands. In a turn:
// - stage 2: right after the upkeep of the forces their own upkeep is paid from all the money there is; what cannot be paid is lost
//   (satelliteUpkeepStage). After the other orders for defence the goal may change (satelliteStage);
// - stage 4: right before new forces the missing satellites are built, as many as money and materials allow (buildSatellites). Only the oil
//   of this year's attack comes first. Each is paid in full in one year;
// - stage 6: they fight and help in the battle, but not those built this year (wars.ts);
// - stage 8: the materials for next year's satellites are bought with those of the forces (materialOrders in forces.ts).
// Not in the concept:
// - materials are bought only for as many as next year's defence money will probably pay: its share of this year's national income
//   after the upkeep. The money for them is set aside before new forces are built;
// - budget efficiency applies to the price; the system and Transport do not lower it;
// - a lower goal gives up no satellite. A goal needs the science at once.
import type { GameState } from './state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from './world-turn1.ts';
import { calculate, type CalcEntry } from './calclog.ts';
import { upkeepOf } from './force-terms.ts';
import { unitOf } from './ledger.ts';
import { dearestTransport, researchClaim } from './metals.ts';
import { satelliteKindKeys, satelliteKinds, satelliteProblem, satelliteUpkeep, satelliteUpkeepPlan, type SatelliteKind } from './satellite-terms.ts';
import { suppliesMoney } from './supplies.ts';
import { roundUp, useResources, type Needs } from './use.ts';

export interface SatelliteResult {
  countryId: string;
  goal: number;
  /** Why it was refused; empty when done. */
  refusal: string;
  calcId: number;
}

/** How many satellites a country wants to have from now on, or null for no change; none until players and the AI exist. */
export type SatelliteOrdersOf = (countryId: string) => number | null;

/** Stage 2, last of the orders for defence. One logged "satelliteGoal" calculation per order. */
export function satelliteStage(state: GameState, ordersOf: SatelliteOrdersOf = () => null, kind: SatelliteKind = 'military'): SatelliteResult[] {
  const { goal: goalOf, goalRule } = satelliteKinds[kind];
  const out: SatelliteResult[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const goal = ordersOf(id);
    if (goal === null) continue;
    const refusal = !(Number.isSafeInteger(goal) && goal >= 0) ? `the number of ${kind === 'atomic' ? 'atomic bombs' : 'satellites'} must be a whole number, 0 or more: ${goal}` : goal > 0 ? satelliteProblem(c, state.settings, kind) : '';
    const e = calculate(state, { rule: goalRule, section: '48', subject: id, inputs: { before: c[goalOf] }, result: { refused: refusal === '' ? 0 : 1 },
      note: refusal === '' ? `done: ${goal}` : `refused: ${refusal}`, sets: refusal !== '' || goal === c[goalOf] ? [] : [{ address: `${id}.${goalOf}`, value: goal }] });
    out.push({ countryId: id, goal, refusal, calcId: e.id });
  }
  return out;
}

/** Stage 2, right after the upkeep of the forces, the military ones first. One logged calculation per kind and country with satellites; calclog.ts takes away the unpaid ones. */
export function satelliteUpkeepStage(state: GameState): void {
  for (const kind of satelliteKindKeys) for (const c of state.countries) {
    const { count, upkeepRule, upkeepReason } = satelliteKinds[kind];
    if (c[count] === 0) continue;
    const { due, paid, kept } = satelliteUpkeepPlan(c, state.settings, c.money, kind);
    calculate(state, { rule: upkeepRule, section: '11', subject: c.data.id, inputs: { money: c.money, satellites: c[count] }, result: { due, paid, lost: c[count] - kept },
      moves: paid > 0 ? [{ from: `${c.data.id}.money`, to: 'outside.economy.money', amount: paid, reason: upkeepReason }] : [] });
  }
}

const termsOf = (state: GameState, kind: SatelliteKind) => state.settings[satelliteKinds[kind].settings];

/** The price of n satellites: the money that must arrive, and what the department pays for it. */
export function satellitesPrice(state: GameState, c: CountryState, n: number, kind: SatelliteKind = 'military'): { effective: number; paid: number } {
  const unit = unitOf(state, 'money');
  const effective = roundUp(n * termsOf(state, kind).price, unit);
  return { effective, paid: roundUp(effective / c.budgetEfficiency, unit) };
}

/** The most satellites, up to `most`, that this money pays. */
function payable(state: GameState, c: CountryState, money: number, most: number, kind: SatelliteKind): number {
  let n = Math.max(0, Math.min(most, Math.floor((money * c.budgetEfficiency) / termsOf(state, kind).price) + 1));
  while (n > 0 && satellitesPrice(state, c, n, kind).paid > money) n--;
  return n;
}

const perSatellite = (state: GameState, r: ResourceKey, kind: SatelliteKind): number => (termsOf(state, kind).materials as Needs)[r] ?? 0;

/** Whole units of the materials of n satellites. */
export function satelliteMaterials(state: GameState, n: number, kind: SatelliteKind = 'military'): Partial<Record<ResourceKey, number>> {
  const out: Partial<Record<ResourceKey, number>> = {};
  for (const r of resourceKeys) if (n > 0 && perSatellite(state, r, kind) > 0) out[r] = roundUp(n * perSatellite(state, r, kind), unitOf(state, r));
  return out;
}

/** What to have in store next year for n satellites, with the same margin as for the forces. */
export function satelliteStore(state: GameState, n: number, r: ResourceKey, kind: SatelliteKind = 'military'): number {
  return n === 0 ? 0 : roundUp(n * perSatellite(state, r, kind) * state.settings.forces.materialMargin, unitOf(state, r));
}

function materialsCost(state: GameState, c: CountryState, n: number, kind: SatelliteKind): number {
  let money = 0;
  for (const r of resourceKeys) money += satelliteStore(state, n, r, kind) * (state.prices[r] ?? 0);
  return roundUp(money * dearestTransport(state, c), unitOf(state, 'money'));
}

/** This turn's entry that says what was built and for how many materials are bought, or null. */
export function builtNow(state: GameState, id: string, kind: SatelliteKind = 'military'): CalcEntry | null {
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) if (entries[i].rule === satelliteKinds[kind].builtRule && entries[i].subject === id) return entries[i];
  return null;
}

export interface SatellitePlan {
  /** Satellites to build now, and for how many the materials are bought for next year. */
  now: number;
  next: number;
  /** What was short: materials or money. */
  short: string[];
}

/** What a country does this turn, if these materials are there. */
export function satellitePlan(state: GameState, c: CountryState, there: (r: ResourceKey) => number, kind: SatelliteKind = 'military'): SatellitePlan {
  const { count, goal, department } = satelliteKinds[kind];
  const missing = c[goal] - c[count];
  const out: SatellitePlan = { now: 0, next: 0, short: [] };
  if (missing <= 0 || satelliteProblem(c, state.settings, kind) !== '') return out;
  // The oil of an attack comes before everything else of the defence department, and military satellites before atomic bombs.
  const attack = kind === 'civil' ? 0 : suppliesMoney(state, c);
  const first = kind === 'atomic' ? defenceMoney(state, c, 'military') : 0;
  const money = Math.max(0, c.budget[department] - attack - first);
  const canPay = payable(state, c, money, missing, kind);
  if (canPay < missing) out.short.push('money');
  out.now = canPay;
  for (const r of resourceKeys) {
    if (perSatellite(state, r, kind) === 0) continue;
    const enough = Math.floor(Math.max(0, there(r)) / perSatellite(state, r, kind));
    if (enough < canPay) out.short.push(r);
    out.now = Math.min(out.now, enough);
  }
  let upkeep = upkeepOf(c.forces, state.settings) + out.now * satelliteUpkeep(state.settings, kind);
  for (const k of satelliteKindKeys) upkeep += c[satelliteKinds[k].count] * satelliteUpkeep(state.settings, k);
  const later = c.departmentShares[department] * Math.max(0, c.nationalIncome - upkeep) - attack - (kind === 'atomic' ? satellitesPrice(state, c, nextYear(state, c, 'military')).paid : 0);
  out.next = payable(state, c, later, missing - out.now, kind);
  const left = money - satellitesPrice(state, c, out.now, kind).paid;
  while (out.next > 0 && materialsCost(state, c, out.next, kind) > left) out.next--;
  return out;
}

/** The plan before anything is built in stage 4: with the materials in stock and what the own mines still dig. */
export const expectedSatellites = (state: GameState, c: CountryState, coming: Partial<Record<ResourceKey, number>> = {}, kind: SatelliteKind = 'military'): SatellitePlan =>
  satellitePlan(state, c, (r) => c.stocks[r] + (coming[r] ?? 0) - researchClaim(state, c, r), kind);

/** For how many the materials are bought for next year. */
const nextYear = (state: GameState, c: CountryState, kind: SatelliteKind): number =>
  (c[satelliteKinds[kind].goal] <= c[satelliteKinds[kind].count] ? 0 : builtNow(state, c.data.id, kind)?.result.forNextYear ?? expectedSatellites(state, c, {}, kind).next);

/** The materials that satellites and atomic bombs still take this turn, the military satellites first. */
export function satellitesClaim(state: GameState, c: CountryState, coming: Partial<Record<ResourceKey, number>>): Partial<Record<ResourceKey, number>> {
  const out: Partial<Record<ResourceKey, number>> = {};
  for (const kind of satelliteKindKeys) {
    const { count, goal } = satelliteKinds[kind];
    if (c[goal] <= c[count] || builtNow(state, c.data.id, kind) !== null) continue;
    const { now } = satellitePlan(state, c, (r) => c.stocks[r] + (coming[r] ?? 0) - researchClaim(state, c, r) - (out[r] ?? 0), kind);
    for (const [r, n] of Object.entries(satelliteMaterials(state, now, kind)) as [ResourceKey, number][]) out[r] = (out[r] ?? 0) + n;
  }
  return out;
}

/** The defence money that one kind still takes this turn, before any new forces. */
function defenceMoney(state: GameState, c: CountryState, kind: 'military' | 'atomic'): number {
  const { count, goal } = satelliteKinds[kind];
  if (c[goal] === 0) return 0;
  const done = builtNow(state, c.data.id, kind);
  if (done !== null) return materialsCost(state, c, done.result.forNextYear, kind);
  if (c[goal] <= c[count]) return 0;
  const { now, next } = expectedSatellites(state, c, {}, kind);
  return satellitesPrice(state, c, now, kind).paid + materialsCost(state, c, next, kind);
}

/** The defence money that satellites and atomic bombs still take this turn, before any new forces. */
export const satellitesMoney = (state: GameState, c: CountryState): number => defenceMoney(state, c, 'military') + defenceMoney(state, c, 'atomic');

/** What the economy department may still give to orders this turn: the money for the materials of next year's civil satellites is set aside. */
export function economyMoney(state: GameState, c: CountryState): number {
  const next = c.civilSatelliteGoal > c.civilSatellites ? builtNow(state, c.data.id, 'civil')?.result.forNextYear ?? 0 : 0;
  return next === 0 ? c.budget.economy : Math.max(0, c.budget.economy - materialsCost(state, c, next, 'civil'));
}

/** Stage 4, right before new forces. One logged "satellitesBuilt" calculation for a country that misses satellites, also when it can build
 *  none, and one "resourceUse" when it builds. */
export function buildSatellites(state: GameState, c: CountryState, kind: SatelliteKind = 'military'): void {
  const { count, goal, department, builtRule, use, bought } = satelliteKinds[kind];
  if (c[goal] <= c[count]) return;
  const id = c.data.id;
  const { now, next, short } = satellitePlan(state, c, (r) => c.stocks[r], kind);
  const { effective, paid } = now > 0 ? satellitesPrice(state, c, now, kind) : { effective: 0, paid: 0 };
  if (now > 0) useResources(state, id, satelliteMaterials(state, now, kind), use);
  const from = { from: `${id}.money`, to: 'outside.economy.money', department };
  calculate(state, { rule: builtRule, section: '48', subject: id, inputs: { goal: c[goal], before: c[count], [`${department}Budget`]: c.budget[department], efficiency: c.budgetEfficiency }, result: { built: now, forNextYear: next, effective, lost: paid - effective },
    moves: [...(effective > 0 ? [{ ...from, amount: effective, reason: bought }] : []), ...(paid > effective ? [{ ...from, amount: paid - effective, reason: 'lost to budget efficiency' }] : [])],
    ...(short.length > 0 ? { note: `short of ${short.join(', ')}` } : {}), sets: now > 0 ? [{ address: `${id}.${count}`, value: c[count] + now }] : [] });
}
