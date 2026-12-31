// Sanctions (Phase 8 step 5, section 17; single countries since 23 December 2026, owner). Every country decides alone: it can sanction
// any other country and lift its own sanction at any time. While one lasts there is no trade at all between the two: resources, metals
// for science, food and deals (trade.ts). Their relation takes settings.sanctions.relationPenalty (relations.ts). Nobody else is bound.
// Here, first in stage 6, so a change counts for this turn's diplomacy, trade and relations.
// Not in the concept:
// - lifted sanctions first, then new ones;
// - when two countries sanction each other the penalty counts once, and trade starts again when both have lifted theirs;
// - an ally cannot be sanctioned (section 21, agreed); the alliance is cancelled later in stage 6, so the sanction can come a turn later;
// - no cost, no shortest length, no wait before the next one;
// - agreed deals pause and tie up no surplus; open offers, trade agreements and proposals (of alliances too) end; default diplomacy money goes elsewhere.
// Automatic sanctions (Phase 12 step 8; owner, 24 December 2026), which nobody orders or can lift:
// - a country that uses atomic bombs first trades with nobody for settings.atomicBombs.sanctionTurns turns, from that year on. Its relations
//   already pay the penalty for the bombs, so there is no second one;
// - it also never gets foreign uranium again, nor does a country without atomic bombs that any spies find preparing its first one. Its own
//   uranium and what it has in store stay, so it can go on.
// A vassal (Phase 12 step 11, section 26) does not trade either with a country that its protector sanctions: everything here that is trade stops as with a
// sanction of its own. Not the −50, its alliances, loans and default diplomacy money, because it was not its choice; it does not pass on to anybody else.
// Countries without their own orders never sanction, so real games have none until players and the AI exist.
import type { GameState, Sanction } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { allianceBetween } from './alliance-terms.ts';
import { calculate } from './calclog.ts';
import { pairKey } from './diplomacy.ts';
import { countryOf } from './trade.ts';
import { protectorOf, vassalageBetween, vassalsOf } from './vassal-terms.ts';
import { atWar, pairsOf } from './war-terms.ts';

/** One country's orders of a turn; other countries by id. */
export interface SanctionOrder {
  lift?: readonly string[];
  impose?: readonly string[];
}

/** What happened to one part of an order. */
export interface SanctionResult {
  countryId: string;
  what: 'lift' | 'impose';
  target: string;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

const keyOf = (by: string, target: string): string => `${by}|${target}`;

const embargo = (state: GameState, a: CountryState, b: CountryState): boolean => a.embargoUntil >= state.turn || b.embargoUntil >= state.turn;

/** Whether this good cannot go from this seller to this buyer now. */
export const blockedGood = (state: GameState, buyer: CountryState, seller: CountryState, good: string): boolean =>
  blocked(state, buyer, seller) || (good === 'uraniumTu' && buyer.uraniumBanSince > 0);

/** Why nothing is traded between these two countries now: a sanction, or their war (Phase 12 step 4); '' if they can trade. */
export function blockReason(state: GameState, a: CountryState, b: CountryState): string {
  if (atWar(state, a.data.id, b.data.id)) return 'their war stops all trade between the two';
  if (embargo(state, a, b)) return 'the sanctions after the use of atomic bombs stop all trade between the two';
  if (sanctionedApart(state, a, b)) return 'a sanction stops all trade between the two';
  return byProtector(state, a.data.id, b.data.id) ? 'a protector sanctions the other country: its vassal does not trade with it either' : '';
}

/** Whether the protector of one of these two sanctions the other. */
function byProtector(state: GameState, a: string, b: string): boolean {
  let any = false;
  for (const _ in state.sanctions) { any = true; break; } // most games have none: then nothing is searched
  if (!any) return false;
  const [pa, pb] = [protectorOf(state, a), protectorOf(state, b)];
  return (pa !== null && state.sanctions[keyOf(pa, b)] !== undefined) || (pb !== null && state.sanctions[keyOf(pb, a)] !== undefined);
}

/** The pairs of a vassal and a country that its protector sanctions now, by pairKey. */
export const vassalPairs = (state: GameState): Set<string> => new Set(Object.values(state.sanctions).flatMap((x) => vassalsOf(state, x.by).map((v) => pairKey(v, x.target))));

/** Whether anything stops all trade between these two countries now. */
export const blocked = (state: GameState, a: CountryState, b: CountryState): boolean => sanctionedApart(state, a, b) || byProtector(state, a.data.id, b.data.id);

/** Whether a sanction of one of the two, their war or atomic bombs stop all trade between them now; a sanction of a protector does not count. */
export function sanctionedApart(state: GameState, a: CountryState, b: CountryState): boolean {
  return state.sanctions[keyOf(a.data.id, b.data.id)] !== undefined || state.sanctions[keyOf(b.data.id, a.data.id)] !== undefined || atWar(state, a.data.id, b.data.id) || embargo(state, a, b);
}

/** The pairs of countries that a sanction hits now, by pairKey. */
export const sanctionedPairs = (state: GameState): Set<string> => new Set(Object.values(state.sanctions).map((x: Sanction) => pairKey(x.by, x.target)));

/** The pairs at war with each other now, their allies too, by pairKey. */
export const warPairs = (state: GameState): Set<string> => new Set(Object.values(state.wars).flatMap((w) => pairsOf(w).map(([a, b]) => pairKey(a, b))));

/** The pairs that cannot trade now, by pairKey, without those of vassalPairs. */
export const blockedPairs = (state: GameState): Set<string> => {
  const out = new Set([...sanctionedPairs(state), ...warPairs(state)]);
  for (const c of state.countries) if (c.embargoUntil >= state.turn) for (const x of state.countries) if (x !== c) out.add(pairKey(c.data.id, x.data.id));
  return out;
};

/** Why this part of an order must be refused, or ''. */
export function sanctionRefusal(state: GameState, id: string, what: 'lift' | 'impose', target: string): string {
  if (target === id) return 'a country cannot sanction itself';
  if (countryOf(state, target) === null) return `unknown country: ${String(target)}`;
  const there = state.sanctions[keyOf(id, target)] !== undefined;
  if (what === 'lift') return there ? '' : 'there is no such sanction to lift';
  if (there) return 'it is already under this sanction';
  if (vassalageBetween(state, id, target) !== null) return 'one of them protects the other: that must end first';
  return allianceBetween(state, id, target) === null ? '' : 'they are allies: the alliance must end first';
}

/** Carries out or refuses one part of an order: one logged "sanction" calculation. */
function act(state: GameState, id: string, what: 'lift' | 'impose', target: string): SanctionResult {
  const refusal = sanctionRefusal(state, id, what, target);
  if (refusal !== '') {
    const e = calculate(state, { rule: 'sanction', section: '17', subject: id, inputs: {}, result: { refused: 1 }, note: `refused: ${what} a sanction, ${String(target)}: ${refusal}` });
    return { countryId: id, what, target, refusal, calcId: e.id };
  }
  const key = keyOf(id, target);
  const status = what === 'impose' ? 1 : 0;
  if (what === 'impose') state.sanctions[key] = { by: id, target, sinceTurn: state.turn, status: 0 }; // 0 until the calculation starts it
  const e = calculate(state, { rule: 'sanction', section: '17', subject: id, inputs: { sinceTurn: state.sanctions[key].sinceTurn }, result: { status, refused: 0 },
    note: `${what === 'impose' ? 'started' : 'lifted'}: sanction of ${id} against ${target}`, sets: [{ address: `world.sanctions.${key}`, value: status }] });
  return { countryId: id, what, target, refusal: '', calcId: e.id };
}

/** A country's orders, or null = it has none; null for all until players and the AI exist. */
export type SanctionOrdersOf = (countryId: string) => SanctionOrder | null;

/** Stage 6, first: lifted and new sanctions. Nothing is logged without orders. */
export function sanctionStage(state: GameState, ordersOf: SanctionOrdersOf = () => null): SanctionResult[] {
  const out: SanctionResult[] = [];
  const own: [string, SanctionOrder][] = [];
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.push([c.data.id, o]);
  }
  for (const what of ['lift', 'impose'] as const) for (const [id, o] of own) for (const t of o[what] ?? []) out.push(act(state, id, what, t));
  return out;
}
