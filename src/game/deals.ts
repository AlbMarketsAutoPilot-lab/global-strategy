// Deals between two countries at an own price (Phase 8 step 3, sections 17 and 50; owner, 22 December 2026). One country offers to
// sell or buy an amount of a resource, once or every turn, and the other accepts or refuses. Here, in stage 6: orders and answers;
// the goods are delivered in stage 8, after the science departments and before the world market (trade.ts).
// Not in the concept:
// - the price is a whole percent of the world price of the turn of delivery (settings.deals), so a standing deal follows it;
// - in stage 6 first all cancellations and refusals, then all acceptances, then all new offers, then the answers of the countries
//   without their own orders, so what a country can do does not depend on its place in the list. Only when two countries make
//   each other an offer for the same goods in the same turn does the first in the list count;
// - an offer that nobody answered lapses at the end of stage 6, settings.deals.offerTurns turns after it was made;
// - what a seller has promised (agreed deals and its own open offers to sell) cannot be promised again;
// - one open offer or deal per seller, buyer and resource. Terms never change: cancel and offer again;
// - a country without its own orders (null) sells what is left of its surplus to whoever offers at least the world price while
//   their relation is −20 or more, the highest price first, then the oldest offer. It never buys, and ends its deals with a
//   country when their relation falls below −20.
// - while a sanction hits the two (Phase 8 step 5, sanctions.ts), an agreed deal pauses: it delivers nothing and ties up no
//   surplus. It goes on when the sanction is lifted, if neither side has cancelled it. Open offers end, and new ones are refused.
//   A war (Phase 12 step 4) ends agreed deals too, for good;
import type { Deal, GameState } from './state.ts';
import type { Settings } from './settings.ts';
import { resourceKeys, type CountryState, type ResourceKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { unitOf } from './ledger.ts';
import { relation } from './relations.ts';
import { blockedGood, blockReason } from './sanctions.ts';
import { atWar } from './war-terms.ts';
import { countryOf } from './trade.ts';

export interface DealOffer {
  /** What the country that makes the offer wants to do. */
  side: 'sell' | 'buy';
  /** The other country. */
  with: string;
  resource: ResourceKey;
  /** Units, a turn if standing. */
  amount: number;
  /** Whole percent of the world price; 100 if not given. */
  percent?: number;
  /** Repeats every turn until cancelled; once if not given. */
  standing?: boolean;
}

/** One country's orders of a turn; deals are named by their number. */
export interface DealOrder {
  /** Ends a deal, or takes back an own offer. */
  cancel?: readonly number[];
  refuse?: readonly number[];
  accept?: readonly number[];
  offers?: readonly DealOffer[];
}

/** What happened to one part of an order, or to one deal. */
export interface DealResult {
  countryId: string;
  what: 'cancel' | 'refuse' | 'accept' | 'offer';
  /** The number of the deal; 0 for a refused offer. */
  deal: number;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

function checkDealSettings(s: Settings): void {
  const { lowestPercent, highestPercent, offerTurns, autoLowestPercent, autoLowestRelation } = s.deals;
  if (!(Number.isSafeInteger(lowestPercent) && lowestPercent > 0)) throw new Error(`deals.lowestPercent must be a whole number above 0: ${lowestPercent}`);
  if (!(Number.isSafeInteger(highestPercent) && highestPercent >= lowestPercent)) throw new Error(`deals.highestPercent must be a whole number, lowestPercent or more: ${highestPercent}`);
  if (!(Number.isSafeInteger(offerTurns) && offerTurns >= 0)) throw new Error(`deals.offerTurns must be a whole number, 0 or more: ${offerTurns}`);
  if (!(autoLowestPercent >= 0)) throw new Error(`deals.autoLowestPercent must be 0 or more: ${autoLowestPercent}`);
  if (!(autoLowestRelation >= -100 && autoLowestRelation <= 100)) throw new Error(`deals.autoLowestRelation must be from -100 to 100: ${autoLowestRelation}`);
}

const all = (state: GameState): Deal[] => Object.values(state.deals);
const other = (d: Deal, id: string): string => (d.seller === id ? d.buyer : d.seller);

const noUranium = 'no foreign uranium for this country, because of atomic bombs';

/** Whether a sanction or a war stops this deal now. */
export const paused = (state: GameState, d: Deal): boolean =>
  blockedGood(state, countryOf(state, d.buyer) as CountryState, countryOf(state, d.seller) as CountryState, d.resource);

/** The deal in words, for the log. */
const terms = (d: Pick<Deal, 'seller' | 'buyer' | 'resource' | 'amount' | 'percent' | 'standing'>): string =>
  `${d.seller} sells ${d.amount} ${d.resource} to ${d.buyer} at ${d.percent}% of the world price, ${d.standing ? 'every turn' : 'once'}`;

/** Units of a resource a country can still promise: its stock in stage 6, after home use, less its agreed deals and its open offers
 *  to sell; paused deals promise nothing; never below 0. */
export function surplusLeft(state: GameState, c: CountryState, r: ResourceKey): number {
  let n = c.stocks[r];
  for (const d of all(state)) {
    if (d.seller === c.data.id && d.resource === r && (d.status === 2 || d.offeredBy === c.data.id) && !paused(state, d)) n -= d.amount;
  }
  return Math.max(0, n);
}

/** Why the seller cannot promise this amount, or ''. */
function surplusRefusal(state: GameState, sellerId: string, r: ResourceKey, amount: number): string {
  const left = surplusLeft(state, countryOf(state, sellerId) as CountryState, r);
  return amount > left ? `more than the surplus: ${left} of ${r} not yet promised` : '';
}

/** Why the buyer has too little money, or '': the economy department must be able to pay for one unit. */
function moneyRefusal(state: GameState, buyerId: string, r: ResourceKey, percent: number): string {
  const one = ((state.prices[r] as number) * unitOf(state, r) * percent) / 100;
  const has = (countryOf(state, buyerId) as CountryState).budget.economy;
  return has < one ? `not enough money: one unit costs ${one} without transport, the economy department has ${has}` : '';
}

/** Why an offer must be refused, or '' if it may be made. */
export function offerRefusal(state: GameState, id: string, o: DealOffer): string {
  const s = state.settings.deals;
  const c = countryOf(state, id) as CountryState;
  if (o.side !== 'sell' && o.side !== 'buy') return `an offer is to sell or to buy: ${String(o.side)}`;
  if (o.with === id) return 'a country cannot make a deal with itself';
  const partner = countryOf(state, o.with);
  if (partner === null) return `unknown country: ${String(o.with)}`;
  const why = blockReason(state, c, partner);
  if (why !== '') return why;
  if (o.resource === 'uraniumTu' && (o.side === 'buy' ? c : partner).uraniumBanSince > 0) return noUranium;
  if ((o.resource as string) === 'food') return 'food is bought by the people, not by deal';
  if (!(resourceKeys as readonly string[]).includes(o.resource)) return `unknown resource: ${String(o.resource)}`;
  if (state.prices[o.resource] === undefined) return `${o.resource} has no world price and is not traded`;
  const unit = unitOf(state, o.resource);
  if (!Number.isSafeInteger(o.amount) || o.amount <= 0 || o.amount % unit !== 0) return `amount must be more than 0 and a whole multiple of ${unit}: ${o.amount}`;
  const percent = o.percent ?? 100;
  if (!Number.isSafeInteger(percent) || percent < s.lowestPercent || percent > s.highestPercent) {
    return `the price must be a whole percent of the world price, from ${s.lowestPercent} to ${s.highestPercent}: ${percent}`;
  }
  if (o.standing !== undefined && typeof o.standing !== 'boolean') return `standing must be yes or no: ${String(o.standing)}`;
  const [seller, buyer] = o.side === 'sell' ? [id, o.with] : [o.with, id];
  for (const d of all(state)) {
    if (d.seller === seller && d.buyer === buyer && d.resource === o.resource) return `there is already ${d.status === 2 ? 'a deal' : 'an open offer'} for this: number ${d.id}`;
  }
  return o.side === 'sell' ? surplusRefusal(state, id, o.resource, o.amount) : moneyRefusal(state, id, o.resource, percent);
}

/** Why a country cannot accept or refuse this offer, or cancel this deal, or ''. */
export function answerRefusal(state: GameState, id: string, what: 'cancel' | 'refuse' | 'accept', number: number): string {
  const d = state.deals[String(number)];
  if (d === undefined || (d.seller !== id && d.buyer !== id)) return `no open offer or deal of this country has the number ${number}`;
  if (what === 'cancel') return d.status === 2 || d.offeredBy === id ? '' : 'an offer from another country is refused, not cancelled';
  if (d.status !== 1) return `deal ${number} is already agreed`;
  if (d.offeredBy === id) return 'a country cannot answer its own offer';
  if (what === 'refuse') return '';
  return d.seller === id ? surplusRefusal(state, id, d.resource, d.amount) : moneyRefusal(state, id, d.resource, d.percent);
}

/** Makes one offer, or refuses it. One logged "dealOffer" calculation. */
function makeOffer(state: GameState, id: string, o: DealOffer): DealResult {
  const refusal = offerRefusal(state, id, o);
  if (refusal !== '') {
    const e = calculate(state, { rule: 'dealOffer', section: '17', subject: id, inputs: {}, result: { refused: 1 },
      note: `refused: ${String(o.side)} ${String(o.amount)} ${String(o.resource)}, ${String(o.with)}: ${refusal}` });
    return { countryId: id, what: 'offer', deal: 0, refusal, calcId: e.id };
  }
  const number = state.calcLog.nextId;
  const [seller, buyer] = o.side === 'sell' ? [id, o.with] : [o.with, id];
  const d: Deal = { id: number, seller, buyer, resource: o.resource, amount: o.amount, percent: o.percent ?? 100, standing: o.standing ?? false,
    offeredBy: id, offeredTurn: state.turn, status: 0 };
  state.deals[String(number)] = d; // status 0 until the calculation opens it
  calculate(state, { rule: 'dealOffer', section: '17', subject: id,
    inputs: { [d.resource]: d.amount, percent: d.percent, standing: d.standing ? 1 : 0, price: state.prices[d.resource] as number },
    result: { deal: number, refused: 0 }, note: `offered: ${terms(d)}`, sets: [{ address: `world.deals.${number}`, value: 1 }] });
  return { countryId: id, what: 'offer', deal: number, refusal: '', calcId: number };
}

const answerRules = { cancel: 'dealCancel', refuse: 'dealAnswer', accept: 'dealAnswer' } as const;
const answerWords = { cancel: 'cancelled', refuse: 'not accepted', accept: 'accepted' } as const;

/** One country answers an offer or cancels: one logged calculation. `why` = the reason of a country without its own orders. */
function answer(state: GameState, id: string, what: 'cancel' | 'refuse' | 'accept', number: number, why = ''): DealResult {
  const refusal = answerRefusal(state, id, what, number);
  const d = state.deals[String(number)];
  const inputs: Record<string, number> = Number.isFinite(number) ? { deal: number } : {};
  if (refusal === '') inputs.relation = relation(state, id, other(d, id));
  const e = calculate(state, { rule: answerRules[what], section: '17', subject: id, inputs,
    result: refusal === '' ? { accepted: what === 'accept' ? 1 : 0, refused: 0 } : { refused: 1 },
    note: refusal === '' ? `${answerWords[what]}: ${terms(d)}${why === '' ? '' : `: ${why}`}` : `refused: ${what} ${String(number)}: ${refusal}`,
    sets: refusal === '' ? [{ address: `world.deals.${number}`, value: what === 'accept' ? 2 : 0 }] : [] });
  return { countryId: id, what, deal: number, refusal, calcId: e.id };
}

/** Why a country without its own orders does not accept an offer, or '' if it does. */
function autoAnswer(state: GameState, id: string, d: Deal): string {
  const { autoLowestPercent, autoLowestRelation } = state.settings.deals;
  if (d.buyer === id) return 'it does not buy without its own orders';
  if (relation(state, id, d.buyer) < autoLowestRelation) return `the relation is below ${autoLowestRelation}`;
  if (d.percent < autoLowestPercent) return `the price is below ${autoLowestPercent}% of the world price`;
  return surplusRefusal(state, id, d.resource, d.amount);
}

/** Ends a deal or offer by rule, not by order. One logged "dealEnd" calculation. */
function end(state: GameState, d: Deal, why: string): void {
  calculate(state, { rule: 'dealEnd', section: '17', subject: 'world', inputs: { deal: d.id, offeredTurn: d.offeredTurn, agreed: d.status === 2 ? 1 : 0 }, result: { ended: 1 },
    note: `${why}: ${terms(d)}`, sets: [{ address: `world.deals.${d.id}`, value: 0 }] });
}

/** A country's orders, an empty order included, or null = it has none and answers by the rules above; null for all until players and
 *  the AI exist. */
export type DealOrdersOf = (countryId: string) => DealOrder | null;

/** Stage 6: cancellations, answers and new offers. Nothing is logged without offers or deals. Returns what happened to every order,
 *  and the answers of the countries without orders. */
export function dealStage(state: GameState, ordersOf: DealOrdersOf = () => null): DealResult[] {
  checkDealSettings(state.settings);
  const out: DealResult[] = [];
  const own = new Map<string, DealOrder>();
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.set(c.data.id, o);
  }
  for (const d of all(state)) {
    if (atWar(state, d.seller, d.buyer) || (d.status === 1 && paused(state, d))) end(state, d, blockReason(state, countryOf(state, d.seller) as CountryState, countryOf(state, d.buyer) as CountryState) || noUranium);
  }
  for (const [id, o] of own) {
    for (const n of o.cancel ?? []) out.push(answer(state, id, 'cancel', n));
    for (const n of o.refuse ?? []) out.push(answer(state, id, 'refuse', n));
  }
  const lowest = state.settings.deals.autoLowestRelation;
  for (const d of all(state)) {
    const id = [d.seller, d.buyer].find((x) => !own.has(x));
    if (d.status === 2 && id !== undefined && relation(state, d.seller, d.buyer) < lowest) out.push(answer(state, id, 'cancel', d.id, `the relation is below ${lowest}`));
  }
  for (const [id, o] of own) for (const n of o.accept ?? []) out.push(answer(state, id, 'accept', n));
  for (const [id, o] of own) for (const x of o.offers ?? []) out.push(makeOffer(state, id, x));
  const waiting = all(state).filter((d) => d.status === 1 && !own.has(other(d, d.offeredBy)));
  waiting.sort((a, b) => b.percent - a.percent || a.id - b.id);
  for (const d of waiting) {
    const id = other(d, d.offeredBy);
    const why = autoAnswer(state, id, d);
    out.push(answer(state, id, why === '' ? 'accept' : 'refuse', d.id, why));
  }
  for (const d of all(state)) if (d.status === 1 && state.turn >= d.offeredTurn + state.settings.deals.offerTurns) end(state, d, 'nobody answered');
  return out;
}
