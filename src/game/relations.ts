// Relations between countries (Phase 8 step 2, sections 16 and 49; owner, 22 December 2026). Every pair of countries has one
// relation R from −100 to +100, 0 at the start. The last part of stage 9, for use from the next turn:
// - each turn R moves settings.relations.move of the way to its target = diplomacy score + trade score + shared satellites − sanction;
// - diplomacy score = 4,000 × money spent on a country ÷ its national budget, both directions added, at most 40 (settings.diplomacy);
// - trade score = 300 × trade between the two ÷ the smaller GDP of the two, at most 30. Money, trade, national budgets and
//   GDP are all this turn's.
// Not in the concept: a national budget of 0 gives the full diplomacy score if any money was spent on that country; a GDP of 0
// gives the full trade score if the two traded; an R closer to 0 than settings.relations.smallest becomes 0, also when it
// rises, so a pair with a very small target never gets a relation.
// R is kept once per pair (state.relations). Only pairs with a relation are logged: one "relation" calculation a turn with all its
// parts, which are the separate dimensions of section 16.
// A pair that a sanction hits (Phase 8 step 5, sanctions.ts) gets settings.sanctions.relationPenalty less, once, also without any
// relation before. For every spy caught this turn (Phase 11 step 2, spying.ts) R itself drops by settings.spying.caughtPenalty after its
// normal step, twice if both caught the other's spies, never below −100. 
// Satellites shared for free (Phase 12 step 5e-2, sharing.ts) add settings.satelliteSharing.relationGain while it lasts, once per pair.
// Between a protector and its vassal (step 10, section 25) R never falls below settings.vassals.lowestRelation, whatever happens; the target stays the normal one.
// A war (Phase 12 step 4) takes settings.war.relationPenalty the same way; with a sanction only the larger of the two counts. Culture comes
// with its phase.
import { userPenalty } from './bomb-terms.ts';
import { conquestPenalty } from './conquest-terms.ts';
import type { GameState } from './state.ts';
import type { Settings } from './settings.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { pairKey, tradeInTurn } from './diplomacy.ts';
import { attemptIn } from './knowledge.ts';
import { sanctionedPairs, warPairs } from './sanctions.ts';
import { giftPairs } from './sharing.ts';
import { vassalages } from './vassal-terms.ts';

/** The relation of two countries now, −100 to +100. */
export const relation = (state: GameState, a: string, b: string): number => state.relations[pairKey(a, b)] ?? 0;

function checkRelationSettings(s: Settings): void {
  const { move, tradePerGdp, highestTradeScore, smallest } = s.relations;
  if (!(move >= 0 && move <= 1)) throw new Error(`relations.move must be from 0 to 1: ${move}`);
  if (!(Number.isFinite(tradePerGdp) && tradePerGdp >= 0)) throw new Error(`relations.tradePerGdp must be 0 or more: ${tradePerGdp}`);
  if (!(highestTradeScore >= 0 && highestTradeScore <= 100)) throw new Error(`relations.highestTradeScore must be from 0 to 100: ${highestTradeScore}`);
  const { relationPenalty } = s.sanctions;
  if (!(relationPenalty >= 0 && relationPenalty <= 100)) throw new Error(`sanctions.relationPenalty must be from 0 to 100: ${relationPenalty}`);
  if (!(s.war.relationPenalty >= 0 && s.war.relationPenalty <= 100)) throw new Error(`war.relationPenalty must be from 0 to 100: ${s.war.relationPenalty}`);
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

/** This turn's effective diplomacy money: by paying country, then by target. */
function moneySpent(state: GameState): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule !== 'diplomacyPayment') continue;
    const by = new Map<string, number>();
    for (const [k, n] of Object.entries(e.result)) if (k.startsWith('to.')) by.set(k.slice(3), n);
    out.set(e.subject, by);
  }
  return out;
}

/** The countries whose spies were caught this turn, by the pair of spy and target. */
function caughtSpies(state: GameState): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const attempt = attemptIn(entries[i]);
    if (attempt === null || attempt.success) continue;
    const pair = pairKey(attempt.spy, attempt.target);
    out.set(pair, [...(out.get(pair) ?? []), attempt.spy].sort());
  }
  return out;
}

/** R after the drop for caught spies. */
export function afterCaught(r: number, spies: number, s: Settings): number {
  const after = Math.max(-100, r - spies * s.spying.caughtPenalty);
  return Math.abs(after) < s.relations.smallest ? 0 : after;
}

/** Stage 9, last: every relation takes one step to its target. */
export function relationsStage(state: GameState): void {
  const s = state.settings;
  checkRelationSettings(s);
  const spent = moneySpent(state);
  const trade = tradeInTurn(state, state.turn);
  const countries = new Map(state.countries.map((c) => [c.data.id, c]));
  const sanctioned = sanctionedPairs(state);
  const warring = warPairs(state);
  const caught = caughtSpies(state);
  const gifts = giftPairs(state);
  const protectedPairs = new Set(vassalages(state).map((v) => pairKey(v.protector, v.vassal)));
  const ids = [...countries.keys()];
  const conquerors = new Map(ids.map((id): [string, number] => [id, conquestPenalty(state, id).points]).filter(([, points]) => points > 0));
  const bombers = new Map(ids.map((id): [string, number] => [id, userPenalty(state, id).relation]).filter(([, points]) => points > 0));
  const pairs = new Set([...Object.keys(state.relations), ...trade.keys(), ...sanctioned, ...warring, ...caught.keys(), ...gifts]);
  for (const [from, by] of spent) for (const to of by.keys()) pairs.add(pairKey(from, to));
  for (const id of [...conquerors.keys(), ...bombers.keys()]) for (const other of ids) if (other !== id) pairs.add(pairKey(id, other));
  for (const pair of [...pairs].sort()) { // sorted, so a game replays the same whatever was found first
    const [a, b] = pair.split('|').map((id) => countries.get(id) as CountryState);
    const before = state.relations[pair] ?? 0;
    const inputs: Record<string, number> = { before };
    let points = 0;
    for (const [from, to] of [[a, b], [b, a]]) {
      const money = spent.get(from.data.id)?.get(to.data.id) ?? 0;
      if (money === 0) continue;
      points += diplomacyPoints(money, to.nationalIncome, s);
      inputs[`spentBy.${from.data.id}`] = money;
      inputs[`budgetOf.${to.data.id}`] = to.nationalIncome;
    }
    const diplomacy = Math.min(s.diplomacy.highestScore, points);
    const traded = trade.get(pair) ?? 0;
    const smallerGdp = Math.min(a.gdp, b.gdp);
    if (traded > 0) Object.assign(inputs, { traded, smallerGdp });
    const tradePart = tradeScore(traded, smallerGdp, s);
    const [sanction, war] = [sanctioned.has(pair) ? s.sanctions.relationPenalty : 0, warring.has(pair) ? s.war.relationPenalty : 0];
    const penalty = Math.max(sanction, war);
    const gift = gifts.has(pair) ? s.satelliteSharing.relationGain : 0;
    const conquest = (conquerors.get(a.data.id) ?? 0) + (conquerors.get(b.data.id) ?? 0);
    const bombs = (bombers.get(a.data.id) ?? 0) + (bombers.get(b.data.id) ?? 0); // the first use of atomic bombs (Phase 12 step 8)
    const target = diplomacy + tradePart + gift - penalty - conquest - bombs;
    const spies = caught.get(pair) ?? [];
    for (const spy of spies) inputs[`caughtSpy.${spy}`] = 1;
    const free = afterCaught(nextRelation(before, target, s), spies.length, s);
    const after = protectedPairs.has(pair) ? Math.max(s.vassals.lowestRelation, free) : free;
    if (before === 0 && after === 0) continue;
    calculate(state, { rule: 'relation', section: '49', subject: 'world', inputs, result: { diplomacy, trade: tradePart, ...(gift > 0 ? { satellites: gift } : {}), ...(penalty > 0 ? { [war >= sanction ? 'war' : 'sanction']: -penalty } : {}), ...(conquest > 0 ? { conquest: -conquest } : {}), ...(bombs > 0 ? { atomicBombs: -bombs } : {}), target, ...(spies.length > 0 ? { caught: -spies.length * s.spying.caughtPenalty } : {}), ...(after > free ? { vassalage: after } : {}), relation: after },
      note: `${a.data.id} and ${b.data.id}`, sets: [{ address: `world.relations.${pair}`, value: after }] });
  }
}
