// The defence department and the seven forces (Phase 12 step 1, sections 8, 9, 11, 46, 48 and 53; owner, 23 December 2026).
// A force is a number, its power in whole units; nobody has any at the start, and the defence share starts at 0%.
// New power = money × budget efficiency × (1 + the system's military production + perTransportLevel × Transport level) ÷ price,
// if the soldiers and materials are there. In a turn:
// - stage 2: after the loans and before the departments the upkeep is paid (upkeepStage); what cannot be paid is disbanded, equally in
//   all forces. After the departments a country's order may split its money over the forces (forceShareStage);
// - stage 3: soldiers are placed like scientists: unassigned workers before any other placement, then people from services within the
//   move limit, last in the stage (placeSoldiers);
// - stage 4: after the mines and research and before the factories the forces take their materials and are built (buildForces,
//   production.ts). The energy plan already leaves the materials out, and power plants do not burn the oil (forcesClaim, energy.ts);
// - stage 8: right after the science metals the department buys the materials for next turn (materialOrders, trade.ts); the money for
//   them is set aside before anything is built.
// Not in the concept:
// - without a split order the money goes equally to all forces the country can use, the three kinds of ships together
//   counting as one (step 3b); a country without a coast cannot use ships;
// - only whole units are built; the money of what cannot be built stays in the reserve and does not go to the other forces;
// - a missing material cuts only the forces that need it, all alike; too few soldiers cut all new power alike;
// - the soldiers of existing power come first. Power whose soldiers are missing stays and costs upkeep, but does not fight;
// - soldiers are unskilled workers; others only by order, each counts as one. They get no pay. Those no longer needed go back to
//   services at once. No automatic placement in a turn with an own order into or out of the military;
// - upkeep follows the list price, and new power pays it from the next turn. Not in GDP;
// - demand counts the materials of all the power the money could buy.
import type { GameState } from './state.ts';
import { forceKeys, shipKeys, resourceKeys, type CountryState, type ForceKey, type ResourceKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { levelOf } from './effects.ts';
import { capacityThisTurn } from './extraction.ts';
import { noForces, soldiersFor, soldiersOf, totalPower, upkeepPlan, upkeepReason, upkeepRule, type Forces } from './force-terms.ts';
import { roundDown, skillKeys, unitOf, type PlaceKey } from './ledger.ts';
import { dearestTransport, dugIn, researchClaim, researchStore } from './metals.ts';
import type { Settings } from './settings.ts';
import { builtNow, satellitesClaim, satellitesMoney, satelliteStore } from './satellites.ts';
import { suppliesMoney, supplyOil } from './supplies.ts';
import { systemRules } from './systems.ts';
import type { TradeOrder } from './trade.ts';
import { roundUp, useResources, type Needs } from './use.ts';

const none = noForces;

/** Why a country cannot use a force, or ''. */
export const forceProblem = (c: CountryState, k: ForceKey): string => ((shipKeys as readonly string[]).includes(k) && !c.data.coastal ? 'a country without a coast cannot use ships' : '');

/** The new split as weights, for example { ground: 2, drones: 1 }; a force that is not named gets nothing. */
export type ForceOrder = Partial<Record<ForceKey, number>>;

/** What happened to one country's order. */
export interface ForceResult {
  countryId: string;
  order: ForceOrder;
  done: boolean;
  /** Why it was refused; empty when done. */
  reason: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** Why an order must be refused, or '' if it may be carried out. */
export function forceRefusal(c: CountryState, order: ForceOrder): string {
  let total = 0;
  for (const [k, v] of Object.entries(order)) {
    if (!(forceKeys as readonly string[]).includes(k)) return `unknown force: ${k}`;
    if (!(Number.isFinite(v) && v >= 0)) return `the weight of ${k} must be 0 or more: ${v}`;
    if (v > 0 && forceProblem(c, k as ForceKey) !== '') return forceProblem(c, k as ForceKey);
    total += v;
  }
  if (!Number.isFinite(total)) return 'the weights are too large';
  return total > 0 ? '' : 'the order gives no force any weight';
}

/** Changes a country's split, in full or not at all. One logged "forceShares" calculation. */
export function setForceShares(state: GameState, c: CountryState, order: ForceOrder): ForceResult {
  const id = c.data.id;
  const reason = forceRefusal(c, order);
  const inputs: Record<string, number> = {};
  let total = 0;
  for (const [k, v] of Object.entries(order)) if (Number.isFinite(v)) { inputs[k] = v; total += v; }
  const what = Object.entries(order).map(([k, v]) => `${k} ${v}`).join(', ');
  const share = (k: ForceKey): number => (order[k] ?? 0) / total;
  const e = calculate(state, { rule: 'forceShares', section: '48', subject: id, inputs, result: { refused: reason === '' ? 0 : 1 },
    note: reason === '' ? `done: ${what}` : `refused: ${what}: ${reason}`,
    sets: reason !== '' ? [] : forceKeys.filter((k) => share(k) !== (c.forceShares[k] ?? 0)).map((k) => ({ address: `${id}.forceShares.${k}`, value: share(k) })) });
  return { countryId: id, order, done: reason === '', reason, calcId: e.id };
}

/** A new order per country, or null; none until players and the AI exist. */
export type ForceOrdersOf = (countryId: string) => ForceOrder | null;

/** Stage 2, after the departments: each country's order for its split. */
export function forceShareStage(state: GameState, ordersOf: ForceOrdersOf = () => null): ForceResult[] {
  const out: ForceResult[] = [];
  for (const c of state.countries) {
    const order = ordersOf(c.data.id);
    if (order !== null) out.push(setForceShares(state, c, order));
  }
  return out;
}

/** Every force's share of the money, adding up to 1. */
export function forceSplit(c: CountryState): Partial<Record<ForceKey, number>> {
  if (Object.keys(c.forceShares).length > 0) return c.forceShares;
  const onLand = forceKeys.length - shipKeys.length;
  const usable = forceKeys.filter((k) => forceProblem(c, k) === '');
  if (usable.length === onLand) return Object.fromEntries(usable.map((k) => [k, 1 / onLand]));
  return Object.fromEntries(usable.map((k) => [k, (shipKeys as readonly string[]).includes(k) ? 1 / (onLand + 1) / shipKeys.length : 1 / (onLand + 1)]));
}

/** Stage 2, after the loans and before the departments: every army's upkeep, from all the money there is. One logged "forcesUpkeep"
 *  calculation per country with an army; calclog.ts makes the payment's changes to the forces itself. */
export function upkeepStage(state: GameState): void {
  for (const c of state.countries) {
    if (totalPower(c.forces) === 0) continue;
    const { due, paid, kept } = upkeepPlan(c, state.settings, c.money);
    const result: Record<string, number> = { due, paid };
    for (const k of forceKeys) if (kept[k] < c.forces[k]) result[`${k}Disbanded`] = c.forces[k] - kept[k];
    calculate(state, { rule: upkeepRule, section: '11', subject: c.data.id, inputs: { money: c.money, power: totalPower(c.forces) }, result,
      moves: paid > 0 ? [{ from: `${c.data.id}.money`, to: 'outside.economy.money', amount: paid, reason: upkeepReason }] : [] });
  }
}

/** What effective money for new power is multiplied by: the system's military production and Transport, added. */
export const militaryProduction = (c: CountryState, s: Settings): number =>
  1 + systemRules(c, s).militaryProduction + s.forces.perTransportLevel * levelOf(c, 'transport');

/** The price of new power: the money that must arrive, and what the department pays for it, whole units rounded up. */
export function forcesPrice(state: GameState, c: CountryState, power: Forces): { effective: number; paid: number } {
  const unit = unitOf(state, 'money');
  const { kinds } = state.settings.forces;
  let list = 0;
  for (const k of forceKeys) list += power[k] * kinds[k].price;
  const effective = roundUp(list / militaryProduction(c, state.settings), unit);
  return { effective, paid: roundUp(effective / c.budgetEfficiency, unit) };
}

/** Units of a material that this much new power needs, not rounded. */
export function materialNeed(r: ResourceKey, power: Forces, s: Settings): number {
  let n = 0;
  for (const k of forceKeys) n += power[k] * ((s.forces.kinds[k].materials as Needs)[r] ?? 0);
  return n;
}

/** Whole units to have in store next turn for this much new power, margin included. */
function materialStore(state: GameState, r: ResourceKey, power: Forces): number {
  const margin: number = state.settings.forces.materialMargin;
  if (!(Number.isFinite(margin) && margin >= 1)) throw new Error(`forces.materialMargin must be 1 or more: ${margin}`);
  return roundUp(materialNeed(r, power, state.settings) * margin, unitOf(state, r));
}

/** Money to set aside for next turn's materials of this much power: all bought at today's price, from as far as can be. */
export function materialsMoney(state: GameState, c: CountryState, power: Forces): number {
  let n = 0;
  for (const r of resourceKeys) n += materialStore(state, r, power) * (state.prices[r] ?? 0);
  return roundUp(n * dearestTransport(state, c), unitOf(state, 'money'));
}

/** The new power that the department's money can buy this turn, with next turn's materials for as much set aside. */
export function payablePower(state: GameState, c: CountryState): Forces {
  const budget = c.budget.defence;
  if (budget === 0) return none();
  const s = state.settings;
  const split = forceSplit(c);
  const boost = c.budgetEfficiency * militaryProduction(c, s);
  const powerFor = (money: number): Forces => {
    const p = none();
    for (const k of forceKeys) p[k] = roundDown((money * (split[k] ?? 0) * boost) / s.forces.kinds[k].price, 1);
    return p;
  };
  const aside = suppliesMoney(state, c) + satellitesMoney(state, c); // next year's oil for the attack comes first, then satellites
  if (aside >= budget) return none();
  const fits = (money: number): boolean => { const p = powerFor(money); return forcesPrice(state, c, p).paid + materialsMoney(state, c, p) + aside <= budget; };
  if (fits(budget)) return powerFor(budget);
  let low = 0;
  let high = budget;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (fits(mid)) low = mid;
    else high = mid;
  }
  return powerFor(low);
}


/** Of the `wanted` power, what these materials and `free` soldiers are enough for, and what was short. */
function possiblePower(state: GameState, wanted: Forces, there: (r: ResourceKey) => number, free: number): { power: Forces; short: string[] } {
  const s = state.settings;
  const power = { ...wanted };
  const short: string[] = [];
  const share = none();
  for (const k of forceKeys) share[k] = 1;
  for (const r of resourceKeys) {
    const need = materialNeed(r, wanted, s);
    if (need === 0 || there(r) >= need) continue;
    short.push(r);
    for (const k of forceKeys) if (((s.forces.kinds[k].materials as Needs)[r] ?? 0) > 0) share[k] = Math.min(share[k], Math.max(0, there(r)) / need);
  }
  for (const k of forceKeys) power[k] = Math.floor(wanted[k] * share[k]);
  const people = soldiersFor(power, s);
  if (people > Math.max(0, free)) { // no new power, and soldiers of the old one missing: nothing to cut
    short.push('soldiers');
    for (const k of forceKeys) power[k] = Math.floor((power[k] * Math.max(0, free)) / people);
  }
  return { power, short };
}

const freeSoldiers = (state: GameState, c: CountryState): number => soldiersOf(c) - soldiersFor(c.forces, state.settings);

/** Whole units the forces take this turn before the factories, if `coming` is still dug and research takes its metals first. */
export function forcesClaim(state: GameState, c: CountryState, coming: Partial<Record<ResourceKey, number>>): Needs {
  const forSatellites = satellitesClaim(state, c, coming);
  const { power } = possiblePower(state, payablePower(state, c), (r) => c.stocks[r] + (coming[r] ?? 0) - researchClaim(state, c, r) - (forSatellites[r] ?? 0), freeSoldiers(state, c));
  const out: Needs = {};
  for (const r of resourceKeys) {
    const n = roundUp(materialNeed(r, power, state.settings), unitOf(state, r)) + (forSatellites[r] ?? 0);
    if (n > 0) out[r] = n;
  }
  // Then the oil of this year's attack (supplies.ts), as far as it is there.
  const forAttack = Math.min(supplyOil(state, c), Math.max(0, c.stocks.oilKbd + (coming.oilKbd ?? 0) - (out.oilKbd ?? 0)));
  if (forAttack > 0) out.oilKbd = (out.oilKbd ?? 0) + forAttack;
  return out;
}

/** Stage 3: the soldiers a country wants: those of its power, and those of the new power that money and the materials it can expect
 *  (in stock and what its own mines dug last turn, less those of research) are enough for. */
export function soldiersWanted(state: GameState, c: CountryState, dug: Partial<Record<ResourceKey, number>>): number {
  const expected = (r: ResourceKey): number => c.stocks[r] + Math.min(dug[r] ?? 0, capacityThisTurn(state, c, r)) - researchClaim(state, c, r);
  const { power } = possiblePower(state, payablePower(state, c), expected, Infinity);
  return soldiersFor(c.forces, state.settings) + soldiersFor(power, state.settings);
}

/** Places soldiers by default, one logged "defaultSoldiers" calculation when anyone moves. From `unassigned`: before every other
 *  placement; from `services`: last in the stage, within `left`, and then those no longer needed go back. */
export function placeSoldiers(state: GameState, c: CountryState, from: 'unassigned' | 'services', left: Record<PlaceKey, number>, dug: Partial<Record<ResourceKey, number>>): void {
  const now = soldiersOf(c);
  if (now === 0 && c.budget.defence === 0 && totalPower(c.forces) === 0) return;
  const id = c.data.id;
  const wanted = soldiersWanted(state, c, dug);
  const moves = [];
  let there = now;
  if (wanted > now) {
    const join = Math.min(wanted - now, c.jobs.unskilled[from], from === 'services' ? left.services : Infinity);
    if (join > 0) moves.push({ from: `${id}.workers.unskilled.${from}`, to: `${id}.workers.unskilled.military`, amount: join, reason: 'soldiers, default' });
    if (from === 'services') left.services -= join;
    there += join;
  } else if (from === 'services') {
    for (const k of skillKeys) {
      const back = Math.min(there - wanted, c.jobs[k].military);
      if (back > 0) moves.push({ from: `${id}.workers.${k}.military`, to: `${id}.workers.${k}.services`, amount: back, reason: 'soldiers no longer needed, back to services' });
      there -= back;
    }
  }
  if (moves.length === 0) return;
  calculate(state, { rule: 'defaultSoldiers', section: '48', subject: id,
    inputs: { soldiersBefore: now, forPower: soldiersFor(c.forces, state.settings), defenceBudget: c.budget.defence }, result: { wanted, soldiers: there }, moves });
}

/** What each country's mines dug last turn, for placeSoldiers. */
export const dugLastTurn = (state: GameState): Map<string, Partial<Record<ResourceKey, number>>> => dugIn(state, state.turn - 1);

/** Stage 4, after the mines and research and before the factories: takes the materials and builds. One logged "resourceUse" and one
 *  "forcesBuilt" calculation, also when nothing could be built; nothing if the money buys no unit. */
export function buildForces(state: GameState, c: CountryState): void {
  const wanted = payablePower(state, c);
  if (totalPower(wanted) === 0) return;
  const s = state.settings;
  const id = c.data.id;
  const { power, short } = possiblePower(state, wanted, (r) => c.stocks[r], freeSoldiers(state, c));
  const needs: Needs = {};
  const take: Needs = {};
  for (const r of resourceKeys) {
    const need = materialNeed(r, wanted, s);
    if (need > 0) needs[r] = need;
    if (need > 0) take[r] = materialNeed(r, power, s);
  }
  const { effective, paid } = forcesPrice(state, c, power);
  const inputs: Record<string, number> = { defenceBudget: c.budget.defence, efficiency: c.budgetEfficiency, militaryProduction: militaryProduction(c, s), soldiers: soldiersOf(c), soldiersForPower: soldiersFor(c.forces, s) };
  const result: Record<string, number> = { effective, lost: paid - effective };
  for (const k of forceKeys) {
    if (wanted[k] > 0) inputs[`${k}Wanted`] = wanted[k];
    if (power[k] > 0) result[k] = power[k];
  }
  if (Object.keys(needs).length > 0) useResources(state, id, needs, 'forces', { take });
  const from = { from: `${id}.money`, to: 'outside.economy.money', department: 'defence' as const };
  const moves = [];
  if (effective > 0) moves.push({ ...from, amount: effective, reason: 'new power of the forces' });
  if (paid > effective) moves.push({ ...from, amount: paid - effective, reason: 'lost to budget efficiency' });
  const built = totalPower(power);
  calculate(state, { rule: 'forcesBuilt', section: '48', subject: id, inputs, result, moves, ...(short.length > 0 ? { note: `short of ${short.join(', ')}` } : {}),
    sets: built === 0 ? [] : [...forceKeys.filter((k) => power[k] > 0).map((k) => ({ address: `${id}.forces.${k}`, value: c.forces[k] + power[k] })), { address: `${id}.military`, value: c.military + built }] });
}

/** Stage 8: what the defence departments buy for next turn: the materials of as much power as this turn's money could buy, and
 *  settings.forces.materialMargin more, and those of next year's satellites and atomic bombs, less what the own mines dug this turn beyond the needs of research. */
export function materialOrders(state: GameState): TradeOrder[] {
  const wanted = new Map<string, Forces>();
  const satellites = new Map<string, number>();
  const bombs = new Map<string, number>();
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    if (entries[i].rule === 'satellitesBuilt' && entries[i].result.forNextYear > 0) satellites.set(entries[i].subject, entries[i].result.forNextYear);
    if (entries[i].rule === 'atomicBombsBuilt' && entries[i].result.forNextYear > 0) bombs.set(entries[i].subject, entries[i].result.forNextYear);
    if (entries[i].rule !== 'forcesBuilt') continue;
    const p = none();
    for (const k of forceKeys) p[k] = entries[i].inputs[`${k}Wanted`] ?? 0;
    wanted.set(entries[i].subject, p);
  }
  if (wanted.size + satellites.size + bombs.size === 0) return [];
  const dug = dugIn(state, state.turn);
  const forResearch = researchStore(state);
  const out: TradeOrder[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const power = wanted.get(id);
    const orbit = satellites.get(id) ?? 0;
    const atomic = bombs.get(id) ?? 0;
    if (power === undefined && orbit + atomic === 0) continue;
    for (const r of resourceKeys) {
      const own = roundDown(Math.min(dug.get(id)?.[r] ?? 0, capacityThisTurn(state, c, r)), unitOf(state, r));
      const amount = materialStore(state, r, power ?? none()) + satelliteStore(state, orbit, r) + satelliteStore(state, atomic, r, 'atomic') - Math.max(0, own - forResearch(id, r));
      if (amount > 0 && state.prices[r] !== undefined) out.push({ countryId: id, resource: r, amount });
    }
  }
  return out;
}

/** Stage 8: the materials for next year's civil satellites (Phase 12 step 5e-3), less what the own mines dug this turn beyond the needs of
 *  research and of this list of the defence department. The economy department pays. */
export function civilMaterialOrders(state: GameState): TradeOrder[] {
  if (state.countries.every((c) => c.civilSatelliteGoal <= c.civilSatellites)) return [];
  const dug = dugIn(state, state.turn);
  const forResearch = researchStore(state);
  const power = new Map<string, Forces>();
  for (const e of state.calcLog.entries) if (e.turn === state.turn && e.rule === 'forcesBuilt') power.set(e.subject, Object.fromEntries(forceKeys.map((k) => [k, e.inputs[`${k}Wanted`] ?? 0])) as Forces);
  const out: TradeOrder[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const n = builtNow(state, id, 'civil')?.result.forNextYear ?? 0;
    if (n === 0) continue;
    const military = builtNow(state, id)?.result.forNextYear ?? 0;
    for (const r of resourceKeys) {
      const own = roundDown(Math.min(dug.get(id)?.[r] ?? 0, capacityThisTurn(state, c, r)), unitOf(state, r));
      const defence = materialStore(state, r, power.get(id) ?? none()) + satelliteStore(state, military, r) + satelliteStore(state, builtNow(state, id, 'atomic')?.result.forNextYear ?? 0, r, 'atomic');
      const amount = satelliteStore(state, n, r, 'civil') - Math.max(0, own - forResearch(id, r) - defence);
      if (amount > 0 && state.prices[r] !== undefined) out.push({ countryId: id, resource: r, amount });
    }
  }
  return out;
}
