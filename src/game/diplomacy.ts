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
import { heirOf } from './conquest-terms.ts';
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';
import { blockedPairs } from './sanctions.ts';
import type { Settings } from './settings.ts';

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
  let total = 0;
  for (const [k, v] of Object.entries(order)) {
    if (k === c.data.id) return 'a country cannot spend diplomacy money on itself';
    if (!state.countries.some((x) => x.data.id === k)) return `unknown country: ${k}`;
    if (!(Number.isFinite(v) && v >= 0)) return `the weight of ${k} must be 0 or more: ${v}`;
    total += v;
  }
  if (!Number.isFinite(total)) return 'the weights are too large';
  return total > 0 ? '' : 'the order gives no country any weight';
}

/** Changes who a country's diplomacy money goes to, in full or not at all. One logged "diplomacyShares" calculation. */
export function setDiplomacyShares(state: GameState, c: CountryState, order: DiplomacyOrder): DiplomacyResult {
  const id = c.data.id;
  const reason = diplomacyRefusal(state, c, order);
  const inputs: Record<string, number> = {};
  let total = 0;
  for (const [k, v] of Object.entries(order)) if (Number.isFinite(v)) { inputs[k] = v; total += v; }
  const what = Object.entries(order).map(([k, v]) => `${k} ${v}`).join(', ');
  const sets = [];
  if (reason === '') {
    for (const other of state.countries) {
      const k = other.data.id;
      const share = (order[k] ?? 0) / total;
      if (share !== (c.diplomacyShares[k] ?? 0)) sets.push({ address: `${id}.diplomacyShares.${k}`, value: share });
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
    const [seller, buyer] = [heirOf(state, goods.from.split('.')[0]), heirOf(state, e.subject)]; // a conquered country's trade counts for its conqueror
    if (seller === buyer) continue;
    const key = pairKey(seller, buyer);
    out.set(key, (out.get(key) ?? 0) + (e.result.worldValue ?? e.result.paid));
  }
  return out;
}

/** Effective money that gives the highest score with this country; at least one unit. */
export function diplomacyNeed(state: GameState, target: CountryState): number {
  const { highestScore, scorePerBudget } = state.settings.diplomacy;
  return Math.max(unitOf(state, 'money'), (target.nationalIncome * highestScore) / scorePerBudget);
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

/** Stage 6: every country pays its diplomacy. One logged "diplomacyPayment" calculation per country that spends something. */
export function diplomacyStage(state: GameState): void {
  checkDiplomacySettings(state.settings);
  const unit = unitOf(state, 'money');
  const needs = new Map(state.countries.map((c) => [c.data.id, diplomacyNeed(state, c)]));
  const targets = defaultTargets(state);
  const plans = new Map<string, Map<string, number>>();
  for (const c of state.countries) {
    const id = c.data.id;
    const ordered = Object.entries(c.diplomacyShares);
    const weights = new Map(ordered.length > 0 ? ordered : [...targets.get(id) as Set<string>].map((k) => [k, needs.get(k) as number]));
    plans.set(id, fill(c.budget.diplomacy * c.budgetEfficiency, weights, needs));
  }
  for (const c of state.countries) {
    const id = c.data.id;
    const amounts: Record<string, number> = {};
    let effective = 0;
    let cut = 0;
    for (const [k, planned] of plans.get(id) as Map<string, number>) {
      const back = plans.get(k)?.get(id) ?? 0;
      const together = planned / (needs.get(k) as number) + back / (needs.get(id) as number); // 1 = the highest score
      const amount = roundDown(together > 1 ? planned / together : planned, unit);
      if (together > 1) cut += planned - amount;
      if (amount > 0) amounts[`to.${k}`] = amount;
      effective += amount;
    }
    if (effective === 0) continue;
    const paid = Math.min(c.budget.diplomacy, Math.ceil(effective / c.budgetEfficiency / unit) * unit);
    const lost = paid - effective;
    const from = { from: `${id}.money`, to: 'outside.economy.money', department: 'diplomacy' as const };
    const moves = [{ ...from, amount: effective, reason: 'diplomacy' }];
    if (lost > 0) moves.push({ ...from, amount: lost, reason: 'lost to budget efficiency' });
    calculate(state, { rule: 'diplomacyPayment', section: '49', subject: id,
      inputs: { diplomacyBudget: c.budget.diplomacy, efficiency: c.budgetEfficiency, ownOrder: Object.keys(c.diplomacyShares).length > 0 ? 1 : 0 },
      result: { effective, lost, cut, ...amounts }, moves });
  }
}
