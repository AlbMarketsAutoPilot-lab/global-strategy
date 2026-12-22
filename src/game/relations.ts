// Relations between countries (Phase 8 step 2, sections 16 and 49; owner, 22 December 2026). Every pair of countries has one
// relation R from −100 to +100, 0 at the start. The last part of stage 9, for use from the next turn:
// - each turn R moves settings.relations.move of the way to its target = diplomacy score + trade score − sanction;
// - diplomacy score = 4,000 × money spent on a country ÷ its national budget, both directions added, at most 40 (settings.diplomacy);
// - trade score = 300 × trade between the two ÷ the smaller GDP of the two, at most 30. Money, trade, national budgets and
//   GDP are all this turn's.
// Not in the concept: a national budget of 0 gives the full diplomacy score if any money was spent on that country; a GDP of 0
// gives the full trade score if the two traded; an R closer to 0 than settings.relations.smallest becomes 0, also when it
// rises, so a pair with a very small target never gets a relation.
// R is kept once per pair (state.relations). Only pairs with a relation are logged: one "relation" calculation a turn with all its
// parts, which are the separate dimensions of section 16.
// Alliances (Phase 9 step 3, section 50; sides.ts): the money is that of the two sides and the national budget that of the whole other
// side, so every pair of countries between two sides has the same diplomacy score; trade and GDP stay those of the two countries.
// Not in the concept: two voluntary members of one alliance get the full diplomacy score without any money, from the turn the second
// one joins until one leaves; a forced member gets none with its allies.
// A pair that a sanction hits (Phase 8 step 5, sanctions.ts) gets settings.sanctions.relationPenalty less, once, also without any
// relation before. Culture and the penalties for war and spying come with their phases.
import type { GameState } from './state.ts';
import type { Settings } from './settings.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate, diplomacyRule } from './calclog.ts';
import { pairKey, tradeInTurn } from './diplomacy.ts';
import { blockedPairs } from './sanctions.ts';
import { sidesOf, voluntaryAllies, type Side } from './sides.ts';

/** The relation of two countries now, −100 to +100. */
export const relation = (state: GameState, a: string, b: string): number => state.relations[pairKey(a, b)] ?? 0;

function checkRelationSettings(s: Settings): void {
  const { move, tradePerGdp, highestTradeScore, smallest } = s.relations;
  if (!(move >= 0 && move <= 1)) throw new Error(`relations.move must be from 0 to 1: ${move}`);
  if (!(Number.isFinite(tradePerGdp) && tradePerGdp >= 0)) throw new Error(`relations.tradePerGdp must be 0 or more: ${tradePerGdp}`);
  if (!(highestTradeScore >= 0 && highestTradeScore <= 100)) throw new Error(`relations.highestTradeScore must be from 0 to 100: ${highestTradeScore}`);
  const { relationPenalty } = s.sanctions;
  if (!(relationPenalty >= 0 && relationPenalty <= 100)) throw new Error(`sanctions.relationPenalty must be from 0 to 100: ${relationPenalty}`);
  if (!(smallest >= 0 && smallest <= 100)) throw new Error(`relations.smallest must be from 0 to 100: ${smallest}`);
}

/** Points for money spent on a country with this national budget. Not limited yet. */
export function diplomacyPoints(money: number, nationalBudget: number, s: Settings): number {
  if (money === 0) return 0;
  return nationalBudget > 0 ? (s.diplomacy.scorePerBudget * money) / nationalBudget : s.diplomacy.highestScore;
}

/** Trade score of two countries. */
export function tradeScore(traded: number, smallerGdp: number, s: Settings): number {
  if (traded === 0) return 0;
  const { tradePerGdp, highestTradeScore } = s.relations;
  return smallerGdp > 0 ? Math.min(highestTradeScore, (tradePerGdp * traded) / smallerGdp) : highestTradeScore;
}

/** R after one turn. */
export function nextRelation(before: number, target: number, s: Settings): number {
  const goal = Math.max(-100, Math.min(100, target));
  const after = before + s.relations.move * (goal - before);
  return Math.abs(after) < s.relations.smallest ? 0 : after;
}

/** This turn's effective diplomacy money: by paying side, then by target side. */
function moneySpent(state: GameState, sideOf: ReadonlyMap<string, Side>): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule !== diplomacyRule) continue;
    const id = e.subject.startsWith('alliance.') ? e.subject.slice('alliance.'.length) : (sideOf.get(e.subject) as Side).id;
    const by = out.get(id) ?? new Map<string, number>();
    for (const [k, n] of Object.entries(e.result)) if (k.startsWith('to.')) by.set(k.slice(3), (by.get(k.slice(3)) ?? 0) + n);
    out.set(id, by);
  }
  return out;
}

/** Stage 9, last: every relation takes one step to its target. */
export function relationsStage(state: GameState): void {
  const s = state.settings;
  checkRelationSettings(s);
  const sideOf = sidesOf(state);
  const sides = new Map([...sideOf.values()].map((x) => [x.id, x]));
  const spent = moneySpent(state, sideOf);
  const trade = tradeInTurn(state, state.turn);
  const countries = new Map(state.countries.map((c) => [c.data.id, c]));
  const sanctioned = blockedPairs(state);
  const pairs = new Set([...Object.keys(state.relations), ...trade.keys(), ...sanctioned]);
  const addPairs = (x: Side, y: Side): void => { for (const a of x.members) for (const b of y.members) if (a !== b) pairs.add(pairKey(a.data.id, b.data.id)); };
  for (const [from, by] of spent) for (const to of by.keys()) addPairs(sides.get(from) as Side, sides.get(to) as Side);
  for (const x of sides.values()) if (x.alliance !== null) addPairs(x, x);
  for (const pair of [...pairs].sort()) { // sorted, so a game replays the same whatever was found first
    const [a, b] = pair.split('|').map((id) => countries.get(id) as CountryState);
    const before = state.relations[pair] ?? 0;
    const inputs: Record<string, number> = { before };
    let points = 0;
    const [sideA, sideB] = [sideOf.get(a.data.id) as Side, sideOf.get(b.data.id) as Side];
    const allies = sideA === sideB && voluntaryAllies(sideA, a.data.id, b.data.id);
    if (allies) inputs.voluntaryAllies = 1;
    for (const [from, to] of [[sideA, sideB], [sideB, sideA]]) {
      const money = spent.get(from.id)?.get(to.id) ?? 0;
      if (money === 0) continue;
      points += diplomacyPoints(money, to.income, s);
      inputs[`spentBy.${from.id}`] = money;
      inputs[`budgetOf.${to.id}`] = to.income;
    }
    const diplomacy = allies ? s.diplomacy.highestScore : Math.min(s.diplomacy.highestScore, points);
    const traded = trade.get(pair) ?? 0;
    const smallerGdp = Math.min(a.gdp, b.gdp);
    if (traded > 0) Object.assign(inputs, { traded, smallerGdp });
    const tradePart = tradeScore(traded, smallerGdp, s);
    const penalty = sanctioned.has(pair) ? s.sanctions.relationPenalty : 0;
    const target = diplomacy + tradePart - penalty;
    const after = nextRelation(before, target, s);
    if (before === 0 && after === 0) continue;
    calculate(state, { rule: 'relation', section: '49', subject: 'world', inputs, result: { diplomacy, trade: tradePart, ...(penalty > 0 ? { sanction: -penalty } : {}), target, relation: after },
      note: `${a.data.id} and ${b.data.id}`, sets: [{ address: `world.relations.${pair}`, value: after }] });
  }
}
