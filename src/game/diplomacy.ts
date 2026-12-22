// Diplomacy money (Phase 8 step 1, sections 9, 11 and 49; owner, 22 December 2026). Every country spends the money of its
// diplomacy department on chosen countries; they receive nothing. Relations are calculated from it in stage 9.
// - Diplomacy score = scorePerBudget × effective money ÷ the target's national budget (nationalIncome, budget.ts), at most
//   highestScore. The scores of two countries that spend on each other are added.
// Not in the concept:
// - without an order the money goes to the land and sea neighbours and to the partners whose trade last turn was at least
//   partnerTradeShare of the smaller GDP, in proportion to their national budgets, so each gets the same score;
//   never to a country that a sanction stops trade with (Phase 8 step 5), unless an order names it;
// - an order gives weights, which stand until changed (stage 2, after the science split);
// - nobody pays more than the highest score needs: what one target cannot use goes to the others in proportion, the rest
//   stays reserve. If two countries together would pass the highest score, both plans are cut by the same factor, whoever
//   ordered what; the money cut is not shared out again. A target without any income needs one unit of money;
// - the budget pays the effective money ÷ budget efficiency and the difference is logged as lost. Not in GDP.
// Paid in stage 6: every country's income and this turn's efficiency are known by then. One logged "diplomacyPayment" per country
// holds the effective money of every target ("to.<country>").
// Alliances (Phase 9 step 3, section 50): an alliance is one side (sides.ts). Its money comes from alliance.split.diplomacy, at the
// budget efficiency of its leader's country, and counts for every member; who spends on a member spends on the whole alliance, against
// the income of all its members. "to.<target>" is then the alliance's id. Not in the concept:
// - without an order the targets are the neighbours and partners of all members, never a member;
// - the leader's order (same stage and form as a country's) stands in alliance.diplomacyShares by country; a country's money goes to its
//   whole side of today, and a country that has become a member is left out. Other members' orders are refused; a member's
//   own older order waits until it has left;
// - what a member's own department still has this turn, because it joined after the split, is spent on the side's targets too, at
//   its own efficiency (section 50: "brought-in power"). Who leaves or goes free has no diplomacy money until the next split;
// - what the alliance does not spend goes back to its members at the end of stage 8 (alliance-budget.ts).
import type { GameState } from './state.ts';
import type { CountryState, DepartmentKey } from './world-turn1.ts';
import { calculate, diplomacyReason, diplomacyRule, lostReason } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';
import { blockedPairs } from './sanctions.ts';
import type { Settings } from './settings.ts';
import { sidesOf, type Side } from './sides.ts';

/** The new split as weights, for example { france: 2, italy: 1 }; a country that is not named gets nothing. */
export type DiplomacyOrder = Record<string, number>;

/** What happened to one country's order. */
export interface DiplomacyResult {
  countryId: string;
  order: DiplomacyOrder;
  done: boolean;
  /** Why it was refused; empty when done. */
  reason: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** Why an order must be refused, or '' if it may be carried out. */
export function diplomacyRefusal(state: GameState, c: CountryState, order: DiplomacyOrder): string {
  const own = state.alliances.find((a) => a.id === c.allianceId);
  if (own !== undefined && own.leaderId !== c.data.id) return 'its alliance decides on diplomacy, and only the leader gives orders';
  let total = 0;
  for (const [k, v] of Object.entries(order)) {
    if (k === c.data.id) return 'a country cannot spend diplomacy money on itself';
    if (!state.countries.some((x) => x.data.id === k)) return `unknown country: ${k}`;
    if (own?.members.some((m) => m.countryId === k)) return `${k} is a member of its own alliance`;
    if (!(Number.isFinite(v) && v >= 0)) return `the weight of ${k} must be 0 or more: ${v}`;
    total += v;
  }
  if (!Number.isFinite(total)) return 'the weights are too large';
  return total > 0 ? '' : 'the order gives no country any weight';
}

/** Changes who a country's diplomacy money goes to, or its alliance's if it leads one, in full or not at all. One logged "diplomacyShares" calculation. */
export function setDiplomacyShares(state: GameState, c: CountryState, order: DiplomacyOrder): DiplomacyResult {
  const id = c.data.id;
  const reason = diplomacyRefusal(state, c, order);
  const inputs: Record<string, number> = {};
  let total = 0;
  for (const [k, v] of Object.entries(order)) if (Number.isFinite(v)) { inputs[k] = v; total += v; }
  const what = Object.entries(order).map(([k, v]) => `${k} ${v}`).join(', ');
  const sets = [];
  const own = state.alliances.find((a) => a.id === c.allianceId);
  const [now, holder] = own === undefined ? [c.diplomacyShares, id] : [own.diplomacyShares, `alliance.${own.id}`];
  if (reason === '') {
    for (const other of state.countries) {
      const k = other.data.id;
      const share = (order[k] ?? 0) / total;
      if (share !== (now[k] ?? 0)) sets.push({ address: `${holder}.diplomacyShares.${k}`, value: share });
    }
  }
  const e = calculate(state, { rule: 'diplomacyShares', section: '49', subject: id, inputs, result: { refused: reason === '' ? 0 : 1 },
    note: reason === '' ? `done: ${what}` : `refused: ${what}: ${reason}`, sets });
  return { countryId: id, order, done: reason === '', reason, calcId: e.id };
}

/** A new order per country, or null; none until players and the AI exist. */
export type DiplomacyOrdersOf = (countryId: string) => DiplomacyOrder | null;

/** Stage 2, after the science split: each country's order. */
export function diplomacyShareStage(state: GameState, ordersOf: DiplomacyOrdersOf = () => null): DiplomacyResult[] {
  const out: DiplomacyResult[] = [];
  for (const c of state.countries) {
    const order = ordersOf(c.data.id);
    if (order !== null) out.push(setDiplomacyShares(state, c, order));
  }
  return out;
}

/** The key of a pair of countries, the same whichever comes first. */
export const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Trade between two countries in one turn, by pairKey, money units: resources, metals and food in both directions, at world
 *  price without transport, deals included whatever their own price. Pairs that did not trade are missing. */
export function tradeInTurn(state: GameState, turn: number): Map<string, number> {
  const out = new Map<string, number>();
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn >= turn; i--) {
    const e = entries[i];
    if (e.turn !== turn || (e.rule !== 'trade' && e.rule !== 'dealTrade' && e.rule !== 'foodTrade')) continue;
    if (e.moveIds.length === 0) continue; // a deal that could not deliver anything
    const goods = state.ledger.moves[e.moveIds[0] - state.ledger.moves[0].id]; // the first move brings the goods from the seller to the buyer; older turns may be gone (src/dev/planned-turn.ts)
    const key = pairKey(goods.from.split('.')[0], e.subject);
    out.set(key, (out.get(key) ?? 0) + (e.result.worldValue ?? e.result.paid));
  }
  return out;
}

/** Effective money that gives the highest score with a side of this national income; at least one unit. */
export function diplomacyNeed(state: GameState, income: number): number {
  const { highestScore, scorePerBudget } = state.settings.diplomacy;
  return Math.max(unitOf(state, 'money'), (income * highestScore) / scorePerBudget);
}

function checkDiplomacySettings(s: Settings): void {
  const { scorePerBudget, highestScore, partnerTradeShare } = s.diplomacy;
  if (!(Number.isFinite(scorePerBudget) && scorePerBudget > 0)) throw new Error(`diplomacy.scorePerBudget must be above 0: ${scorePerBudget}`);
  if (!(highestScore >= 0 && highestScore <= 100)) throw new Error(`diplomacy.highestScore must be from 0 to 100: ${highestScore}`);
  if (!(partnerTradeShare >= 0)) throw new Error(`diplomacy.partnerTradeShare must be 0 or more: ${partnerTradeShare}`);
}

/** Who each country's money goes to without an order: neighbours and partners. */
export function defaultTargets(state: GameState): Map<string, Set<string>> {
  const out = new Map(state.countries.map((c) => [c.data.id, new Set([...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id))]));
  const gdp = new Map(state.countries.map((c) => [c.data.id, c.gdp])); // still last turn's before stage 9
  for (const [key, traded] of tradeInTurn(state, state.turn - 1)) {
    const [a, b] = key.split('|');
    if (traded < state.settings.diplomacy.partnerTradeShare * Math.min(gdp.get(a) as number, gdp.get(b) as number)) continue;
    (out.get(a) as Set<string>).add(b);
    (out.get(b) as Set<string>).add(a);
  }
  for (const pair of blockedPairs(state)) {
    const [a, b] = pair.split('|');
    (out.get(a) as Set<string>).delete(b);
    (out.get(b) as Set<string>).delete(a);
  }
  return out;
}

/** Splits money by weight; what a target cannot use goes to the others in proportion. */
function fill(money: number, weights: ReadonlyMap<string, number>, needs: ReadonlyMap<string, number>): Map<string, number> {
  const given = new Map<string, number>();
  let left = money;
  let open = [...weights].filter(([, w]) => w > 0);
  while (left > 0 && open.length > 0) {
    let total = 0;
    for (const [, w] of open) total += w;
    const full = open.filter(([k, w]) => (left * w) / total >= (needs.get(k) as number));
    if (full.length === 0) {
      for (const [k, w] of open) given.set(k, (left * w) / total);
      break;
    }
    for (const [k] of full) { given.set(k, needs.get(k) as number); left -= needs.get(k) as number; }
    open = open.filter(([k]) => !given.has(k));
  }
  return given;
}

/** Who a side's money goes to, by side: the order of the country or the leader, or the default targets of all members. */
function weightsOf(side: Side, sideOf: ReadonlyMap<string, Side>, needs: ReadonlyMap<string, number>, targets: ReadonlyMap<string, ReadonlySet<string>>): Map<string, number> {
  const out = new Map<string, number>();
  const ordered = Object.entries(side.alliance?.diplomacyShares ?? side.members[0].diplomacyShares);
  for (const [k, w] of ordered) {
    const to = (sideOf.get(k) as Side).id;
    if (to !== side.id) out.set(to, (out.get(to) ?? 0) + w);
  }
  if (ordered.length > 0) return out;
  for (const m of side.members) for (const k of targets.get(m.data.id) as ReadonlySet<string>) {
    const to = (sideOf.get(k) as Side).id;
    if (to !== side.id) out.set(to, needs.get(to) as number);
  }
  return out;
}

/** Where diplomacy money comes from: a country's department or an alliance's part for diplomacy. */
interface Payer {
  side: Side;
  /** Subject of the calculation: the country or "alliance.<id>". */
  subject: string;
  account: string;
  department?: DepartmentKey;
  /** What it may spend. */
  has: number;
  efficiency: number;
}

/** Stage 6: every country and every alliance pays its diplomacy. One logged "diplomacyPayment" calculation for each that spends something. */
export function diplomacyStage(state: GameState): void {
  checkDiplomacySettings(state.settings);
  const unit = unitOf(state, 'money');
  const sideOf = sidesOf(state);
  const sides = [...new Set(sideOf.values())];
  const needs = new Map(sides.map((x) => [x.id, diplomacyNeed(state, x.income)]));
  const targets = defaultTargets(state);
  const payers: Payer[] = state.countries.map((c) => ({ side: sideOf.get(c.data.id) as Side, subject: c.data.id, account: `${c.data.id}.money`, department: 'diplomacy',
    has: c.budget.diplomacy, efficiency: c.budgetEfficiency }));
  for (const side of sides) if (side.alliance !== null) {
    const a = side.alliance;
    payers.push({ side, subject: `alliance.${a.id}`, account: `alliance.${a.id}.budget`, has: a.split.diplomacy,
      efficiency: (side.members.find((c) => c.data.id === a.leaderId) as CountryState).budgetEfficiency });
  }
  const money = new Map<string, number>(); // effective, by side
  for (const p of payers) money.set(p.side.id, (money.get(p.side.id) ?? 0) + p.has * p.efficiency);
  const plans = new Map(sides.map((x) => [x.id, fill(money.get(x.id) as number, weightsOf(x, sideOf, needs, targets), needs)]));
  for (const { side, subject, account, department, has, efficiency } of payers) {
    if (has === 0) continue;
    const part = (has * efficiency) / (money.get(side.id) as number); // of the side's money; 1 except in the turn a member joins
    const amounts: Record<string, number> = {};
    let effective = 0;
    let cut = 0;
    for (const [k, planned] of plans.get(side.id) as Map<string, number>) {
      const back = plans.get(k)?.get(side.id) ?? 0;
      const together = planned / (needs.get(k) as number) + back / (needs.get(side.id) as number); // 1 = the highest score
      const amount = roundDown((together > 1 ? planned / together : planned) * part, unit);
      if (together > 1) cut += planned * part - amount;
      if (amount > 0) amounts[`to.${k}`] = amount;
      effective += amount;
    }
    if (effective === 0) continue;
    const paid = Math.min(has, Math.ceil(effective / efficiency / unit) * unit);
    const lost = paid - effective;
    const from = { from: account, to: 'outside.economy.money', ...(department === undefined ? {} : { department }) };
    const moves = [{ ...from, amount: effective, reason: diplomacyReason }];
    if (lost > 0) moves.push({ ...from, amount: lost, reason: lostReason });
    const ownOrder = Object.keys(side.alliance?.diplomacyShares ?? side.members[0].diplomacyShares).length > 0 ? 1 : 0;
    calculate(state, { rule: diplomacyRule, section: '49', subject, inputs: { diplomacyBudget: has, efficiency, ownOrder }, result: { effective, lost, cut, ...amounts }, moves });
  }
}
