// Science (Phase 7 step 1, sections 14 and 47; owner, 22 December 2026). Players split their research between sub-branches and
// never pick a technology; the points raise levels, and each level is announced as a discovery (discoveries.ts).
// - Points of a turn = scientists × funding × supply ÷ (population ÷ settings.research.peoplePerScale), split by the shares.
// - Level n costs firstCost × costGrowth^(n − 1) points and takes at least baseTurns + ⌈n ÷ levelsPerExtraTurn⌉ turns, because
//   a sub-branch never takes more than cost ÷ that time in one turn (its top speed).
// Not in the concept: points above a top speed go first to the other sub-branches with a share, in proportion, then equally to
// the open ones without a share; only what nobody can take is wasted. A sub-branch rises at most one level per turn and starts
// the next one at 0 points. An order gives weights, which stand until changed; without one, all open sub-branches are equal.
// Nothing calls `research` in a real turn until scientists (step 2) and metals (step 3) exist.
import type { GameState } from './state.ts';
import { subBranchKeys, type CountryState, type SubBranchKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { discoveryName } from './discoveries.ts';
import type { Settings } from './settings.ts';

/** Sub-branches that take no points yet, and what opens them. */
export const closedSubBranches: Readonly<Partial<Record<SubBranchKey, string>>> = {
  land: 'the military phase', sea: 'the military phase', air: 'the military phase', space: 'the military phase',
};
export const openSubBranches: readonly SubBranchKey[] = subBranchKeys.filter((k) => closedSubBranches[k] === undefined);

/** Points that rounding of decimals may leave missing, as a share of a level's cost. */
const tolerance = 1e-9;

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

export const levelOf = (c: CountryState, k: SubBranchKey): number => c.research.level[k] ?? 0;

/** A country's points in one turn. Funding and supply are shares from 0 to 1. */
export function researchPoints(c: CountryState, scientists: number, funding: number, supply: number, s: Settings): number {
  if (!Number.isSafeInteger(scientists) || scientists < 0) throw new Error(`Scientists must be whole people: ${scientists}`);
  for (const [k, v] of [['funding', funding], ['supply', supply]] as const) if (!(v >= 0 && v <= 1)) throw new Error(`${k} must be from 0 to 1: ${v}`);
  const people = c.people.children + c.people.workingAge + c.people.elderly;
  return people === 0 ? 0 : (scientists * funding * supply) / (people / s.research.peoplePerScale);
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
  const room = new Map<SubBranchKey, number>();
  for (const k of openSubBranches) {
    const next = levelOf(c, k) + 1;
    if (next <= s.research.highestLevel) room.set(k, Math.min(topSpeed(next, s), levelCost(next, s) - (c.research.points[k] ?? 0)));
  }
  const given = new Map<SubBranchKey, number>();
  const shares = scienceShares(c);
  const above = giveOut(points, shares, room, given);
  const others: Partial<Record<SubBranchKey, number>> = {};
  for (const k of openSubBranches) if ((shares[k] ?? 0) === 0) others[k] = 1;
  const wasted = giveOut(above, others, room, given);
  const result: Record<string, number> = { used: points - wasted, wasted };
  const sets: { address: string; value: number }[] = [];
  const reached: SubBranchKey[] = [];
  for (const k of openSubBranches) {
    const n = given.get(k);
    if (n === undefined) continue;
    result[k] = n;
    const total = (c.research.points[k] ?? 0) + n;
    if (total >= levelCost(levelOf(c, k) + 1, s) * (1 - tolerance)) reached.push(k);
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
