// Science (Phase 7 step 1, sections 14 and 47; owner, 22 December 2026). Players split their research between sub-branches and
// never pick a technology; the points raise levels, and each level is announced as a discovery (discoveries.ts).
// - Points of a turn = scientists × funding × supply × research speed ÷ (population ÷ settings.research.peoplePerScale), split by the
//   shares. Research speed = 1 + the system's (section 46) + speedPerAiLevel × the level of Artificial intelligence.
// - Level n costs firstCost × costGrowth^(n − 1) points and takes at least baseTurns + ⌈n ÷ levelsPerExtraTurn⌉ turns, because
//   a sub-branch never takes more than cost ÷ that time in one turn (its top speed), however fast research is.
// Not in the concept: points above a top speed go first to the other sub-branches with a share, in proportion, then equally to
// the open ones without a share; only what nobody can take is wasted. A sub-branch rises at most one level per turn and starts
// the next one at 0 points. An order gives weights, which stand until changed; without one, all open sub-branches are equal.
//
// Scientists and money (step 2, sections 9, 11 and 47; not in the concept except the formula):
// - scientists are the experts in the workplace `research`. Each costs last turn's GDP per worker (turn 1: labour-only GDP)
//   per turn, paid by the science department; the price is that ÷ budget efficiency and the difference is logged as lost. With
//   too little money, funding is the share that is paid. Scientists are paid in full when metals are short. Not in GDP;
// - without an order into or out of research, a country gets as many scientists as money, metals and
//   settings.defaultScientists allow: at the end of stage 3, after the default enrolment, from the experts in services within
//   the move limit. Those that money or metals no longer cover go back to services at once;
// - pay and research run in stage 4 after production, so a new level acts from the next turn;
// - metals (step 3, metals.ts): the money for next turn's metals is set aside first, the scientists are paid from the rest. In a
//   world without mines there are no metals, so no scientists, and the money goes back to the reserve.
// Members of an alliance do their research together, and the alliance may pay a part of their scientists (Phase 9 step 4,
// alliance-science.ts): the member's own money pays first, and it always buys its own metals.
import type { GameState } from './state.ts';
import { subBranchKeys, type CountryState, type SubBranchKey } from './world-turn1.ts';
import { allianceResearch, clearTopUps, topUpOf } from './alliance-science.ts';
import { calculate, lostReason, scienceRule, scientistsReason } from './calclog.ts';
import { discoveryName } from './discoveries.ts';
import { gdpPerWorker } from './education.ts';
import { levelOf } from './effects.ts';
import { roundDown, unitOf, type PlaceKey } from './ledger.ts';
import { metalsMoney, suppliedMetals } from './metals.ts';
import type { Settings } from './settings.ts';
import { systemRules } from './systems.ts';

/** Sub-branches that take no points yet, and what opens them. */
export const closedSubBranches: Readonly<Partial<Record<SubBranchKey, string>>> = {
  land: 'the military phase', sea: 'the military phase', air: 'the military phase', space: 'the military phase',
};
export const openSubBranches: readonly SubBranchKey[] = subBranchKeys.filter((k) => closedSubBranches[k] === undefined);

/** Points that rounding of decimals may leave missing, as a share of a level's cost. */
export const levelTolerance = 1e-9;

function checkLevel(level: number, s: Settings): void {
  if (!Number.isSafeInteger(level) || level < 1 || level > s.research.highestLevel) throw new Error(`Science levels go from 1 to ${s.research.highestLevel}: ${level}`);
}

/** Points that level n costs. */
export function levelCost(level: number, s: Settings): number {
  checkLevel(level, s);
  return s.research.firstCost * s.research.costGrowth ** (level - 1);
}

/** Turns that level n takes at least. */
export function minimumTurns(level: number, s: Settings): number {
  checkLevel(level, s);
  return s.research.baseTurns + Math.ceil(level / s.research.levelsPerExtraTurn);
}

/** The most points one turn can add towards level n. */
export const topSpeed = (level: number, s: Settings): number => levelCost(level, s) / minimumTurns(level, s);

/** What research points are multiplied by: the system and Artificial intelligence, added. */
export const researchSpeed = (c: CountryState, s: Settings): number =>
  1 + systemRules(c, s).researchSpeed + s.research.speedPerAiLevel * levelOf(c, 'artificialIntelligence');

/** A country's points in one turn, research speed included. Funding and supply are shares from 0 to 1. */
export function researchPoints(c: CountryState, scientists: number, funding: number, supply: number, s: Settings): number {
  if (!Number.isSafeInteger(scientists) || scientists < 0) throw new Error(`Scientists must be whole people: ${scientists}`);
  for (const [k, v] of [['funding', funding], ['supply', supply]] as const) if (!(v >= 0 && v <= 1)) throw new Error(`${k} must be from 0 to 1: ${v}`);
  const people = c.people.children + c.people.workingAge + c.people.elderly;
  return people === 0 ? 0 : (scientists * funding * supply * researchSpeed(c, s)) / (people / s.research.peoplePerScale);
}

/** Every open sub-branch's share of the points, adding up to 1. */
export function scienceShares(c: CountryState): Partial<Record<SubBranchKey, number>> {
  if (Object.keys(c.research.share).length > 0) return { ...c.research.share };
  return Object.fromEntries(openSubBranches.map((k) => [k, 1 / openSubBranches.length]));
}

/** Gives out points by weight, never more than a sub-branch's room; what one cannot take goes to the others. Lowers `room`,
 *  raises `given` and returns what is left. */
function giveOut(points: number, weights: Partial<Record<SubBranchKey, number>>, room: Map<SubBranchKey, number>, given: Map<SubBranchKey, number>): number {
  let left = points;
  while (left > 0) {
    const takers = [...room].filter(([k, r]) => r > 0 && (weights[k] ?? 0) > 0);
    let total = 0;
    for (const [k] of takers) total += weights[k] as number;
    if (takers.length === 0) return left;
    const offer = (k: SubBranchKey): number => (left * (weights[k] as number)) / total;
    const full = takers.filter(([k, r]) => offer(k) >= r);
    const now = (full.length > 0 ? full : takers).map(([k, r]): [SubBranchKey, number] => [k, full.length > 0 ? r : offer(k)]);
    for (const [k, n] of now) {
      given.set(k, (given.get(k) ?? 0) + n);
      room.set(k, full.length > 0 ? 0 : (room.get(k) as number) - n);
    }
    if (full.length === 0) return 0;
    for (const [, n] of now) left -= n;
  }
  return 0;
}

/** The most points each open sub-branch can take this turn, given the level it has and the points towards the next one. */
export function roomOf(levelNow: (k: SubBranchKey) => number, pointsNow: (k: SubBranchKey) => number, s: Settings): Map<SubBranchKey, number> {
  const room = new Map<SubBranchKey, number>();
  for (const k of openSubBranches) {
    const next = levelNow(k) + 1;
    if (next <= s.research.highestLevel) room.set(k, Math.min(topSpeed(next, s), levelCost(next, s) - pointsNow(k)));
  }
  return room;
}

/** Gives out points by shares, then what is above the top speeds equally to the open sub-branches without a share. */
export function spreadPoints(points: number, shares: Partial<Record<SubBranchKey, number>>, room: Map<SubBranchKey, number>): { given: Map<SubBranchKey, number>; wasted: number } {
  const given = new Map<SubBranchKey, number>();
  const above = giveOut(points, shares, room, given);
  const others: Partial<Record<SubBranchKey, number>> = {};
  for (const k of openSubBranches) if ((shares[k] ?? 0) === 0) others[k] = 1;
  return { given, wasted: giveOut(above, others, room, given) };
}

/** One level reached. */
export interface Discovery {
  countryId: string;
  subBranch: SubBranchKey;
  level: number;
  name: string;
}

/** Spends a country's points of this turn. One logged "research" calculation with the points of each sub-branch, then one
 *  "discovery" calculation per level reached, with its name. Returns the levels reached. */
export function research(state: GameState, c: CountryState, points: number): Discovery[] {
  if (!(Number.isFinite(points) && points >= 0)) throw new Error(`Research points must be 0 or more: ${points}`);
  if (points === 0) return [];
  const s = state.settings;
  const id = c.data.id;
  const { given, wasted } = spreadPoints(points, scienceShares(c), roomOf((k) => levelOf(c, k), (k) => c.research.points[k] ?? 0, s));
  const result: Record<string, number> = { used: points - wasted, wasted };
  const sets: { address: string; value: number }[] = [];
  const reached: SubBranchKey[] = [];
  for (const k of openSubBranches) {
    const n = given.get(k);
    if (n === undefined) continue;
    result[k] = n;
    const total = (c.research.points[k] ?? 0) + n;
    if (total >= levelCost(levelOf(c, k) + 1, s) * (1 - levelTolerance)) reached.push(k);
    else sets.push({ address: `${id}.research.points.${k}`, value: total });
  }
  calculate(state, { rule: 'research', section: '47', subject: id, inputs: { points }, result, sets });
  const out: Discovery[] = [];
  for (const k of reached) {
    const level = levelOf(c, k) + 1;
    const name = discoveryName(state.discoveries, k, level);
    calculate(state, { rule: 'discovery', section: '47', subject: id,
      inputs: { pointsBefore: c.research.points[k] ?? 0, pointsNow: given.get(k) as number, cost: levelCost(level, s) }, result: { level },
      note: `${k} level ${level}: ${name}`,
      sets: [{ address: `${id}.research.level.${k}`, value: level }, { address: `${id}.research.points.${k}`, value: 0 }, { address: `${id}.science`, value: c.science + 1 }] });
    out.push({ countryId: id, subBranch: k, level, name });
  }
  return out;
}

/** The new split as weights, for example { agriculture: 2, robotics: 1 }; a sub-branch that is not named gets nothing. */
export type ScienceOrder = Partial<Record<SubBranchKey, number>>;

/** What happened to one country's order. */
export interface ScienceResult {
  countryId: string;
  order: ScienceOrder;
  done: boolean;
  /** Why it was refused; empty when done. */
  reason: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** Why an order must be refused, or '' if it may be carried out. */
export function scienceRefusal(order: ScienceOrder): string {
  let total = 0;
  for (const [k, v] of Object.entries(order)) {
    if (!(subBranchKeys as readonly string[]).includes(k)) return `unknown sub-branch: ${k}`;
    const closed = closedSubBranches[k as SubBranchKey];
    if (closed !== undefined) return `${k} is not open until ${closed}`;
    if (!(Number.isFinite(v) && v >= 0)) return `the weight of ${k} must be 0 or more: ${v}`;
    total += v;
  }
  if (!Number.isFinite(total)) return 'the weights are too large';
  return total > 0 ? '' : 'the order gives no sub-branch any weight';
}

/** Changes a country's split, in full or not at all. One logged "scienceShares" calculation. */
export function setScienceShares(state: GameState, c: CountryState, order: ScienceOrder): ScienceResult {
  const id = c.data.id;
  const reason = scienceRefusal(order);
  const inputs: Record<string, number> = {};
  let total = 0;
  for (const [k, v] of Object.entries(order)) if (Number.isFinite(v)) { inputs[k] = v; total += v; }
  const what = Object.entries(order).map(([k, v]) => `${k} ${v}`).join(', ');
  const share = (k: SubBranchKey): number => (order[k] ?? 0) / total;
  const e = calculate(state, { rule: 'scienceShares', section: '47', subject: id, inputs, result: { refused: reason === '' ? 0 : 1 },
    note: reason === '' ? `done: ${what}` : `refused: ${what}: ${reason}`,
    sets: reason !== '' ? [] : openSubBranches.filter((k) => share(k) !== (c.research.share[k] ?? 0)).map((k) => ({ address: `${id}.research.share.${k}`, value: share(k) })) });
  return { countryId: id, order, done: reason === '', reason, calcId: e.id };
}

/** A new order per country, or null; none until players and the AI exist. */
export type ScienceOrdersOf = (countryId: string) => ScienceOrder | null;

/** Stage 2, after the departments: each country's order for its split. */
export function scienceShareStage(state: GameState, ordersOf: ScienceOrdersOf = () => null): ScienceResult[] {
  const out: ScienceResult[] = [];
  for (const c of state.countries) {
    const order = ordersOf(c.data.id);
    if (order !== null) out.push(setScienceShares(state, c, order));
  }
  return out;
}

/** How many scientists of a country have the metals they need this turn. */
export type MetalsFor = (countryId: string) => number;

function checkMetals(metals: number): void {
  if (!(metals >= 0)) throw new Error(`Metals must be enough for 0 or more scientists: ${metals}`);
}

/** What the science department pays for these scientists, efficiency loss included, whole units rounded up. */
export function scientistsPrice(state: GameState, c: CountryState, scientists: number): number {
  const unit = unitOf(state, 'money');
  return Math.ceil((scientists * gdpPerWorker(state, c)) / c.budgetEfficiency / unit) * unit;
}

/** The most scientists, up to `most`, for whom this holds; it must hold for fewer whenever it holds for more. */
export function mostScientists(most: number, fits: (scientists: number) => boolean): number {
  if (most === 0 || fits(most)) return most;
  let low = 0;
  let high = most;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (fits(mid)) low = mid;
    else high = mid;
  }
  return low;
}

/** The most scientists, up to `most`, that the science department and its alliance's top-up can pay, with next turn's metals for them
 *  set aside from the department's money. */
function affordable(state: GameState, c: CountryState, most: number): number {
  const topUp = topUpOf(state, c);
  return mostScientists(most, (n) => {
    const metals = metalsMoney(state, c, n);
    return metals <= c.budget.science && scientistsPrice(state, c, n) + metals <= c.budget.science + topUp;
  });
}

/** What the scientists are paid this turn, by the department and then by its alliance, and the share of their pay that arrives. */
function payOf(state: GameState, c: CountryState): { paid: number; byAlliance: number; effective: number; funding: number } {
  const n = c.jobs.expert.research;
  const pay = gdpPerWorker(state, c);
  const price = scientistsPrice(state, c, n);
  const own = Math.min(price, c.budget.science - metalsMoney(state, c, affordable(state, c, n)));
  const byAlliance = Math.min(price - own, topUpOf(state, c));
  const paid = own + byAlliance;
  const effective = roundDown(paid * c.budgetEfficiency, unitOf(state, 'money'));
  return { paid, byAlliance, effective, funding: n === 0 || pay === 0 ? 0 : paid === price ? 1 : Math.min(1, effective / (n * pay)) };
}

/** Funding of this turn's scientists, 0 to 1. Before they are paid. */
export const scienceFunding = (state: GameState, c: CountryState): number => payOf(state, c).funding;

/** How many scientists a country wants without an order: what money, metals and the share of its experts allow. */
export function scientistsWanted(state: GameState, c: CountryState, metals: number): number {
  const share = state.settings.defaultScientists.highestExpertShare;
  if (!(share >= 0 && share <= 1)) throw new Error(`defaultScientists.highestExpertShare must be from 0 to 1: ${share}`);
  checkMetals(metals);
  const pay = gdpPerWorker(state, c);
  if (pay === 0) return 0;
  return affordable(state, c, Math.floor(Math.min(metals, c.workers.expert * share, ((c.budget.science + topUpOf(state, c)) * c.budgetEfficiency) / pay)));
}

/** Stage 3, last: the default scientists. `left` = who may still leave each place this turn. One logged "defaultScientists"
 *  calculation when anyone moves. */
export function placeScientists(state: GameState, c: CountryState, left: Record<PlaceKey, number>, metals: number): void {
  const now = c.jobs.expert.research;
  const wanted = scientistsWanted(state, c, metals);
  const join = Math.min(Math.max(0, wanted - now), c.jobs.expert.services, left.services);
  const back = Math.max(0, now - wanted);
  if (join + back === 0) return;
  left.services -= join;
  const experts = `${c.data.id}.workers.expert`;
  calculate(state, { rule: 'defaultScientists', section: '47', subject: c.data.id,
    inputs: { scientistsBefore: now, experts: c.workers.expert, scienceBudget: c.budget.science, efficiency: c.budgetEfficiency, gdpPerWorker: gdpPerWorker(state, c) },
    result: { wanted, scientists: now + join - back },
    moves: [join > 0 ? { from: `${experts}.services`, to: `${experts}.research`, amount: join, reason: 'scientists, default' }
      : { from: `${experts}.research`, to: `${experts}.services`, amount: back, reason: 'scientists without money or metals, back to services' }] });
}

/** Stage 4, after production: every country pays its scientists and does its research. One logged "sciencePayment" calculation
 *  per country with scientists, then the calculations of `research`; last the common research of each alliance. Returns the levels
 *  reached. */
export function scienceStage(state: GameState, metalsFor: MetalsFor = suppliedMetals(state)): Discovery[] {
  const out: Discovery[] = [];
  const together = new Map<string, number>();
  for (const c of state.countries) {
    const scientists = c.jobs.expert.research;
    if (scientists === 0) continue;
    const id = c.data.id;
    const metals = metalsFor(id);
    checkMetals(metals);
    const pay = gdpPerWorker(state, c);
    const { paid, byAlliance, effective, funding } = payOf(state, c);
    const lost = paid - effective;
    const supply = Math.min(1, metals / scientists);
    const points = researchPoints(c, scientists, funding, supply, state.settings);
    const from = { from: `${id}.money`, to: 'outside.economy.money', department: 'science' as const };
    const own = roundDown((paid - byAlliance) * c.budgetEfficiency, unitOf(state, 'money')); // what arrives of the country's own money
    const ally = { from: `alliance.${c.allianceId}.budget`, to: 'outside.economy.money' };
    const moves = [
      { ...from, amount: own, reason: scientistsReason }, { ...from, amount: paid - byAlliance - own, reason: lostReason },
      { ...ally, amount: effective - own, reason: scientistsReason }, { ...ally, amount: byAlliance - (effective - own), reason: lostReason },
    ].filter((m) => m.amount > 0);
    calculate(state, { rule: scienceRule, section: '47', subject: id,
      inputs: { scientists, gdpPerWorker: pay, efficiency: c.budgetEfficiency, scienceBudget: c.budget.science, population: c.people.children + c.people.workingAge + c.people.elderly, speed: researchSpeed(c, state.settings) },
      result: { effective, lost, funding, supply, points, ...(byAlliance > 0 ? { byAlliance } : {}) }, moves });
    if (c.allianceId === null) out.push(...research(state, c, points));
    else together.set(id, points);
  }
  for (const a of state.alliances) {
    out.push(...allianceResearch(state, a, together));
    clearTopUps(state, a);
  }
  return out;
}
