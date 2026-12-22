// Science of an alliance (Phase 9 step 4, sections 23, 47 and 50; owner, 22 December 2026).
//
// Common research, stage 4, after every member has paid its scientists (allianceResearch):
// - the points of all members in the same sub-branch are added before the population scale and then divided by the population of the
//   largest member ÷ settings.research.peoplePerScale. Each member splits its own points and keeps its own research speed;
// - they go towards one shared level: one above the highest level any member has. The top speed holds once, for the whole alliance;
//   what is above it goes to the other sub-branches as in a single country (science.ts);
// - a member below the shared level gains one level per sub-branch and turn, without scientists, money, metals or minimum time, because
//   the alliance has met those. To use it, it still needs its own workers, capital and materials.
// Not in the concept:
// - a sub-branch never gets less than any single member would give it alone, towards the same level. The highest result counts; they
//   are never added;
// - the alliance keeps no points or levels of its own. The shared progress is the most points of the members at the highest level, and
//   afterwards all of them hold it. So who leaves or is expelled keeps its levels and that progress, and a newcomer, whose research
//   counts from the next turn, brings its own;
// - a member below gives its points to the shared level, and its own points in that sub-branch become 0.
//
// Top-up: the science part of the alliance's budget (alliance.split.science; 0% until the leader changes it) pays scientists of members:
// - end of stage 3, when experts, orders and efficiency are known (topUpStage): without an order, members whose own money cannot pay the
//   scientists they have or could place get what is missing, all cut alike if there is too little. The leader's order gives weights by
//   member instead, which stand until changed (stage 2, allianceScienceShareStage);
// - stage 4 (scienceStage in science.ts): the member's department pays first, the alliance the rest, directly from its budget and at the
//   efficiency of the member's country. The member always buys its own metals;
// - what is not used never leaves the alliance's budget and goes back to the members at the end of stage 8 (alliance-budget.ts).
// So a top-up is no money of the member: not in its GDP, national income, taxes, contribution or inflation.
import type { AllianceState, GameState } from './state.ts';
import type { CountryState, SubBranchKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { discoveryName } from './discoveries.ts';
import { levelOf } from './effects.ts';
import { roundDown, unitOf } from './ledger.ts';
import { metalsMoney } from './metals.ts';
import { levelCost, levelTolerance, mostScientists, openSubBranches, roomOf, scienceShares, scientistsPrice, spreadPoints, type Discovery, type MetalsFor } from './science.ts';

const countryOf = (state: GameState, id: string): CountryState => state.countries.find((c) => c.data.id === id) as CountryState;
const peopleOf = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;

/** What its alliance may still pay for a country's scientists this turn. */
export function topUpOf(state: GameState, c: CountryState): number {
  if (c.allianceId === null) return 0;
  return state.alliances.find((a) => a.id === c.allianceId)?.topUp[c.data.id] ?? 0;
}

/** The common research of one alliance this turn. `points` = each member's own points, divided by its own population. One logged
 *  "allianceResearch" calculation, then one "discovery" per member and level gained. Returns the levels gained. */
export function allianceResearch(state: GameState, a: AllianceState, points: ReadonlyMap<string, number>): Discovery[] {
  const s = state.settings;
  const members = a.members.map((m) => countryOf(state, m.countryId));
  const largest = Math.max(...members.map(peopleOf));
  const level = new Map<SubBranchKey, number>();
  const before = new Map<SubBranchKey, number>();
  for (const k of openSubBranches) {
    const top = Math.max(...members.map((c) => levelOf(c, k)));
    level.set(k, top);
    before.set(k, Math.max(...members.map((c) => (levelOf(c, k) === top ? c.research.points[k] ?? 0 : 0))));
  }
  const levelNow = (k: SubBranchKey): number => level.get(k) as number;
  const pointsNow = (k: SubBranchKey): number => before.get(k) as number;

  const inputs: Record<string, number> = { largestPopulation: largest };
  const pooled: Partial<Record<SubBranchKey, number>> = {};
  const alone: ReadonlyMap<SubBranchKey, number>[] = [];
  let total = 0;
  for (const c of members) {
    const own = points.get(c.data.id) ?? 0;
    if (own === 0) continue;
    inputs[`points.${c.data.id}`] = own;
    const shares = scienceShares(c);
    alone.push(spreadPoints(own, shares, roomOf(levelNow, pointsNow, s)).given);
    for (const k of openSubBranches) if ((shares[k] ?? 0) > 0) {
      const n = (own * (shares[k] as number) * peopleOf(c)) / largest;
      pooled[k] = (pooled[k] ?? 0) + n;
      total += n;
    }
  }
  const together = spreadPoints(total, pooled, roomOf(levelNow, pointsNow, s));

  const result: Record<string, number> = { pooled: total, wasted: together.wasted };
  const sets: { address: string; value: number }[] = [];
  const after = new Map<SubBranchKey, number>();
  const reached = new Set<SubBranchKey>();
  for (const k of openSubBranches) {
    const n = Math.max(together.given.get(k) ?? 0, ...alone.map((x) => x.get(k) ?? 0));
    if (n > 0) result[k] = n;
    after.set(k, pointsNow(k) + n);
    if (n > 0 && pointsNow(k) + n >= levelCost(levelNow(k) + 1, s) * (1 - levelTolerance)) { reached.add(k); continue; }
    for (const c of members) if (levelOf(c, k) === levelNow(k) && (c.research.points[k] ?? 0) !== after.get(k)) sets.push({ address: `${c.data.id}.research.points.${k}`, value: after.get(k) as number });
  }
  if (total > 0 || sets.length > 0) calculate(state, { rule: 'allianceResearch', section: '47', subject: `alliance.${a.id}`, inputs, result, sets });

  const out: Discovery[] = [];
  for (const k of openSubBranches) for (const c of members) {
    const behind = levelOf(c, k) < levelNow(k);
    if (!behind && !reached.has(k)) continue;
    const id = c.data.id;
    const next = levelOf(c, k) + 1;
    const name = discoveryName(state.discoveries, k, next);
    // who has caught up with the shared level holds its progress at once
    const progress = behind && next === levelNow(k) && !reached.has(k) ? after.get(k) as number : 0;
    calculate(state, { rule: 'discovery', section: '47', subject: id,
      inputs: behind ? { sharedLevel: levelNow(k) } : { pointsBefore: pointsNow(k), pointsNow: (after.get(k) as number) - pointsNow(k), cost: levelCost(next, s) }, result: { level: next },
      note: `${k} level ${next}: ${name}, ${behind ? 'from' : 'with'} the alliance ${a.id}`,
      sets: [{ address: `${id}.research.level.${k}`, value: next }, { address: `${id}.research.points.${k}`, value: progress }, { address: `${id}.science`, value: c.science + 1 }] });
    out.push({ countryId: id, subBranch: k, level: next, name });
  }
  return out;
}

/** Weights by member, for example { france: 2, portugal: 1 }; a member that is not named gets nothing. */
export type AllianceScienceOrder = Readonly<Record<string, number>>;

export interface AllianceScienceResult {
  countryId: string;
  order: AllianceScienceOrder;
  /** Why it was refused; empty when done. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** Why an order must be refused, or ''. */
export function allianceScienceRefusal(state: GameState, id: string, order: AllianceScienceOrder): string {
  const a = state.alliances.find((x) => x.id === countryOf(state, id).allianceId);
  if (a === undefined) return 'it is in no alliance';
  if (a.leaderId !== id) return 'only the leader decides on the science money of the alliance';
  let total = 0;
  for (const [k, v] of Object.entries(order)) {
    if (!a.members.some((m) => m.countryId === k)) return `${k} is not a member`;
    if (!(Number.isFinite(v) && v >= 0)) return `the weight of ${k} must be 0 or more: ${v}`;
    total += v;
  }
  if (!Number.isFinite(total)) return 'the weights are too large';
  return total > 0 ? '' : 'the order gives no member any weight';
}

/** A leader's new order, or null; none until players and the AI exist. */
export type AllianceScienceOrdersOf = (countryId: string) => AllianceScienceOrder | null;

/** Stage 2: whose scientists the alliance's science money pays from now on, in full or not at all. One logged "allianceScienceShares"
 *  calculation per order. */
export function allianceScienceShareStage(state: GameState, ordersOf: AllianceScienceOrdersOf = () => null): AllianceScienceResult[] {
  const out: AllianceScienceResult[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const order = ordersOf(id);
    if (order === null) continue;
    const refusal = allianceScienceRefusal(state, id, order);
    const inputs: Record<string, number> = {};
    let total = 0;
    for (const [k, v] of Object.entries(order)) if (Number.isFinite(v)) { inputs[k] = v; total += v; }
    const what = Object.entries(order).map(([k, v]) => `${k} ${v}`).join(', ');
    const sets: { address: string; value: number }[] = [];
    if (refusal === '') {
      const a = state.alliances.find((x) => x.id === c.allianceId) as AllianceState;
      for (const k of new Set([...Object.keys(a.scienceShares), ...Object.keys(order)])) {
        const share = (order[k] ?? 0) / total;
        if (share !== (a.scienceShares[k] ?? 0)) sets.push({ address: `alliance.${a.id}.scienceShares.${k}`, value: share });
      }
    }
    const e = calculate(state, { rule: 'allianceScienceShares', section: '47', subject: id, inputs, result: { refused: refusal === '' ? 0 : 1 },
      note: refusal === '' ? `done: ${what}` : `refused: ${what}: ${refusal}`, sets });
    out.push({ countryId: id, order, refusal, calcId: e.id });
  }
  return out;
}

/** What a member's own science money cannot pay of the scientists it has or could place. `free` = the most workers that may still leave
 *  its services this turn; undefined for a country that gave its own order for scientists. */
function missingPay(state: GameState, c: CountryState, metals: number, free: number | undefined): number {
  const now = c.jobs.expert.research;
  const could = free === undefined ? now
    : Math.floor(Math.min(metals, c.workers.expert * state.settings.defaultScientists.highestExpertShare, now + Math.min(c.jobs.expert.services, free)));
  const withMetals = mostScientists(could, (n) => metalsMoney(state, c, n) <= c.budget.science); // it buys the metals itself
  return Math.max(0, scientistsPrice(state, c, free === undefined ? now : withMetals) + metalsMoney(state, c, withMetals) - c.budget.science);
}

/** End of stage 3, before the default scientists: what each alliance may add to the pay of its members' scientists this turn. `free` by
 *  country id, as in missingPay. One logged "allianceTopUp" calculation per alliance that adds something. */
export function topUpStage(state: GameState, metalsFor: MetalsFor, free: ReadonlyMap<string, number>): void {
  for (const a of state.alliances) {
    const money = a.split.science;
    if (money === 0) continue;
    const ordered = Object.keys(a.scienceShares).length > 0;
    const inputs: Record<string, number> = { scienceBudget: money, ownOrder: ordered ? 1 : 0 };
    const wants = a.members.map(({ countryId: id }) => ({ id, n: ordered ? a.scienceShares[id] ?? 0 : missingPay(state, countryOf(state, id), metalsFor(id), free.get(id)) }));
    let total = 0;
    for (const w of wants) total += w.n;
    if (total === 0) continue;
    const result: Record<string, number> = {};
    const sets: { address: string; value: number }[] = [];
    for (const { id, n } of wants) {
      if (n === 0) continue;
      inputs[`${ordered ? 'share' : 'missing'}.${id}`] = n;
      const part = roundDown(ordered || total > money ? (money * n) / total : n, unitOf(state, 'money'));
      result[`to.${id}`] = part;
      if (part > 0) sets.push({ address: `alliance.${a.id}.topUp.${id}`, value: part });
    }
    calculate(state, { rule: 'allianceTopUp', section: '47', subject: `alliance.${a.id}`, inputs, result, sets });
  }
}

/** Stage 4, last: what members did not use of their top-ups stays in the alliance's budget. */
export function clearTopUps(state: GameState, a: AllianceState): void {
  const left = Object.entries(a.topUp);
  if (left.length === 0) return;
  calculate(state, { rule: 'allianceTopUp', section: '47', subject: `alliance.${a.id}`, inputs: Object.fromEntries(left.map(([k, n]) => [`unused.${k}`, n])),
    result: { unused: left.reduce((x, [, n]) => x + n, 0) }, note: 'what was not used stays in the budget', sets: left.map(([k]) => ({ address: `alliance.${a.id}.topUp.${k}`, value: 0 })) });
}
