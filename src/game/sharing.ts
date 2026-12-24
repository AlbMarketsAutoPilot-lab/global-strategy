// Sharing and selling what military satellites see (Phase 12 step 5e-2, sections 48 and 49; owner, 24 December 2026). A country with
// satellites offers another one a share in what they see, for free or for a price a year; the other one answers. While it is in force the
// receiver sees what the giver's own satellites see, except the giver itself (satelliteView in knowledge.ts); it cannot pass it on.
// Stage 6, after the alliances and before the spies are paid, so a new war or sanction counts at once. In this order (sharingStage):
// - endings by rule: a war or sanction between the two, or more offers and agreements than satellites (offers first, then the newest);
// - cancellations and refusals; the yearly price of the sales that go on, the oldest first; acceptances; new offers; the answers of the
//   countries without their own orders; offers that nobody answered. Right after the battles the satellites are counted again (sharesLeft).
// Not in the concept:
// - only the owner of the satellites offers; one offer or agreement per giver and receiver, and all together not more than its satellites;
// - the spying department of the buyer pays, before its spies, a year in advance and at once with the yes; budget efficiency takes
//   nothing. Without the full price the sale ends; nothing is owed and nothing is paid back;
// - the seller can spend the money from the next turn on and it counts in its next national income (lateMoney in budget.ts), not in GDP;
// - the price is at most settings.satelliteSharing.highestPrice times a satellite's upkeep, so that nobody hides gifts of money in it;
// - a free share adds relationGain to the relation target of the two, once per pair (relations.ts); a sale adds nothing;
// - no lowest relation, no cost or penalty for cancelling. Only the two countries know of it;
// - a country without its own orders (null) accepts every gift, never buys and never offers.
import type { GameState, SatelliteShare } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import { pairKey } from './diplomacy.ts';
import { unitOf } from './ledger.ts';
import { satelliteUpkeep } from './satellite-terms.ts';
import { blockReason } from './sanctions.ts';
import { countryOf } from './trade.ts';

type Action = 'cancel' | 'leave' | 'refuse' | 'accept' | 'offer';

/** One country's orders of a turn: the ids of the other countries, and offers with their price a year (0 = free). */
export interface SharingOrder {
  /** The giver ends an agreement or takes back an offer. */
  cancel?: readonly string[];
  /** The receiver ends an agreement. */
  leave?: readonly string[];
  refuse?: readonly string[];
  accept?: readonly string[];
  offer?: readonly { to: string; price: number }[];
}

/** What happened to one part of an order. */
export interface SharingResult {
  countryId: string;
  what: Action;
  with: string;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  calcId: number;
}

/** The reason of the payment for a sale. */
export const imagesReason = 'satellite images';

const addressOf = (key: string): string => `world.satelliteShares.${key}`;
export const shareKey = (giver: string, receiver: string): string => `${giver}|${receiver}`;

function checkSharingSettings(s: Settings): void {
  const { relationGain, highestPrice, offerTurns } = s.satelliteSharing;
  if (!(relationGain >= 0 && relationGain <= 100)) throw new Error(`satelliteSharing.relationGain must be from 0 to 100: ${relationGain}`);
  if (!(Number.isFinite(highestPrice) && highestPrice >= 0)) throw new Error(`satelliteSharing.highestPrice must be 0 or more: ${highestPrice}`);
  if (!(Number.isSafeInteger(offerTurns) && offerTurns >= 0)) throw new Error(`satelliteSharing.offerTurns must be a whole number, 0 or more: ${offerTurns}`);
}

/** The highest price a year, money units. */
export const highestSharePrice = (s: Settings): number => Math.floor(s.satelliteSharing.highestPrice * satelliteUpkeep(s));

/** The offers and agreements of a giver, the oldest first. */
export const sharesOf = (state: GameState, giver: string): SatelliteShare[] => Object.values(state.satelliteShares).filter((x) => x.giver === giver).sort(older);

const older = (a: SatelliteShare, b: SatelliteShare): number => {
  if (a.offeredTurn !== b.offeredTurn) return a.offeredTurn - b.offeredTurn;
  const [x, y] = [shareKey(a.giver, a.receiver), shareKey(b.giver, b.receiver)];
  return x < y ? -1 : x > y ? 1 : 0;
};

/** The pairs of countries of which one shares with the other for free now, by pairKey. */
export const giftPairs = (state: GameState): Set<string> => new Set(Object.values(state.satelliteShares).filter((x) => x.status === 2 && x.price === 0).map((x) => pairKey(x.giver, x.receiver)));

/** Why this offer must be refused, or ''. */
export function offerRefusal(state: GameState, id: string, to: string, price: number): string {
  if (to === id) return 'a country cannot share with itself';
  const partner = countryOf(state, to);
  if (partner === null) return `unknown country: ${String(to)}`;
  const c = countryOf(state, id) as CountryState;
  const highest = highestSharePrice(state.settings);
  if (!(Number.isSafeInteger(price) && price >= 0 && price <= highest && price % unitOf(state, 'money') === 0)) return `the price must be a whole number from 0 to ${highest}: ${price}`;
  const why = blockReason(state, c, partner);
  if (why !== '') return why;
  const now = state.satelliteShares[shareKey(id, to)];
  if (now !== undefined) return now.status === 2 ? 'it already gets what the satellites see' : 'the offer is still open';
  if (c.milSatellites === 0) return 'there is no satellite';
  return sharesOf(state, id).length >= c.milSatellites ? 'every satellite already serves another country' : '';
}

/** Why this answer or cancellation must be refused, or ''. */
function answerRefusal(state: GameState, id: string, what: 'cancel' | 'leave' | 'refuse' | 'accept', other: string): string {
  if (what === 'cancel') return state.satelliteShares[shareKey(id, other)] !== undefined ? '' : 'there is no agreement or own offer to cancel';
  const got = state.satelliteShares[shareKey(other, id)];
  if (what === 'leave') return got?.status === 2 ? '' : 'there is no agreement to leave';
  if (got?.status !== 1) return 'there is no open offer from this country';
  const { spying } = (countryOf(state, id) as CountryState).budget;
  return what === 'accept' && got.price > spying ? `the spying department has ${spying} left, not ${got.price}` : '';
}

const payment = (x: SatelliteShare) => (x.price === 0 ? [] : [{ from: `${x.receiver}.money`, to: `${x.giver}.money`, amount: x.price, reason: imagesReason, department: 'spying' as const }]);
const text = (x: SatelliteShare): string => `${x.receiver} sees what the satellites of ${x.giver} see, ${x.price === 0 ? 'free' : `${x.price} a year`}`;
const rules = { cancel: 'sharingCancel', leave: 'sharingCancel', refuse: 'sharingAnswer', accept: 'sharingAnswer', offer: 'sharingOffer' } as const;
const words = { cancel: 'cancelled', leave: 'cancelled', refuse: 'not accepted', accept: 'accepted', offer: 'offered' } as const;
const statusAfter = { cancel: 0, leave: 0, refuse: 0, accept: 2, offer: 1 } as const;

/** Carries out or refuses one part of an order: one logged calculation. */
function act(state: GameState, id: string, what: Action, other: string, price = 0, why = ''): SharingResult {
  const refusal = what === 'offer' ? offerRefusal(state, id, other, price) : answerRefusal(state, id, what, other);
  if (refusal !== '') {
    const e = calculate(state, { rule: rules[what], section: '48', subject: id, inputs: {}, result: { refused: 1 }, note: `refused: ${what}, ${String(other)}: ${refusal}` });
    return { countryId: id, what, with: other, refusal, calcId: e.id };
  }
  const key = what === 'offer' || what === 'cancel' ? shareKey(id, other) : shareKey(other, id);
  if (what === 'offer') state.satelliteShares[key] = { giver: id, receiver: other, price, offeredTurn: state.turn, status: 0 }; // 0 until the calculation opens it
  const x = state.satelliteShares[key];
  const e = calculate(state, { rule: rules[what], section: '48', subject: id, inputs: { price: x.price }, result: { status: statusAfter[what], refused: 0 }, note: `${words[what]}: ${text(x)}${why === '' ? '' : `: ${why}`}`,
    moves: what === 'accept' ? payment(x) : [], sets: [{ address: addressOf(key), value: statusAfter[what] }] });
  return { countryId: id, what, with: other, refusal: '', calcId: e.id };
}

/** Ends an offer or agreement by rule, not by order. One logged "sharingEnd" calculation. */
function end(state: GameState, x: SatelliteShare, why: string): void {
  calculate(state, { rule: 'sharingEnd', section: '48', subject: 'world', inputs: { price: x.price, agreed: x.status === 2 ? 1 : 0 }, result: { ended: 1 }, note: `${why}: ${text(x)}`,
    sets: [{ address: addressOf(shareKey(x.giver, x.receiver)), value: 0 }] });
}

/** Ends what the satellites that are left cannot serve: open offers first, then the newest agreement. */
export function sharesLeft(state: GameState): void {
  if (Object.keys(state.satelliteShares).length === 0) return;
  for (const c of state.countries) {
    const all = sharesOf(state, c.data.id);
    const kept = [...all.filter((x) => x.status === 2), ...all.filter((x) => x.status === 1)].slice(0, c.milSatellites);
    for (const x of all) if (!kept.includes(x)) end(state, x, 'not enough satellites');
  }
}

/** A country's orders, an empty order included, or null = it has none; null for all until players and the AI exist. */
export type SharingOrdersOf = (countryId: string) => SharingOrder | null;

/** Stage 6, before the spies: endings, payments, answers and offers. Nothing is logged without agreements or orders. */
export function sharingStage(state: GameState, ordersOf: SharingOrdersOf = () => null): SharingResult[] {
  checkSharingSettings(state.settings);
  const out: SharingResult[] = [];
  const own = new Map<string, SharingOrder>();
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.set(c.data.id, o);
  }
  for (const x of Object.values(state.satelliteShares).sort(older)) {
    const why = blockReason(state, countryOf(state, x.giver) as CountryState, countryOf(state, x.receiver) as CountryState);
    if (why !== '') end(state, x, why);
  }
  sharesLeft(state);
  for (const [id, o] of own) {
    for (const w of o.cancel ?? []) out.push(act(state, id, 'cancel', w));
    for (const w of o.leave ?? []) out.push(act(state, id, 'leave', w));
    for (const w of o.refuse ?? []) out.push(act(state, id, 'refuse', w));
  }
  for (const x of Object.values(state.satelliteShares).sort(older)) {
    if (x.status !== 2 || x.price === 0) continue;
    const { spying } = (countryOf(state, x.receiver) as CountryState).budget;
    if (spying < x.price) end(state, x, `the spying department of ${x.receiver} cannot pay`);
    else calculate(state, { rule: 'sharingPayment', section: '48', subject: x.receiver, inputs: { spyingBudget: spying }, result: { price: x.price }, note: text(x), moves: payment(x) });
  }
  for (const [id, o] of own) for (const w of o.accept ?? []) out.push(act(state, id, 'accept', w));
  for (const [id, o] of own) for (const w of o.offer ?? []) out.push(act(state, id, 'offer', w.to, w.price));
  for (const x of Object.values(state.satelliteShares).sort(older)) {
    if (x.status !== 1) continue;
    if (own.has(x.receiver)) {
      if (state.turn >= x.offeredTurn + state.settings.satelliteSharing.offerTurns) end(state, x, 'nobody answered');
    } else if (x.price === 0) out.push(act(state, x.receiver, 'accept', x.giver));
    else out.push(act(state, x.receiver, 'refuse', x.giver, 0, 'it does not buy'));
  }
  return out;
}
