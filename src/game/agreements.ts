// Trade agreements (Phase 8 step 4, sections 16 and 17; owner, 22 December 2026). While one is in force the two countries pay
// settings.tradeAgreements.transportShare of the transport cost between them, in both directions and for every good: resources,
// metals for science, food and deals (transportRate in trade.ts). Here, in stage 6 before the deals, so a change counts for this
// turn's trade. Not in the concept:
// - both must agree, at a relation of startRelation or more, when it is proposed and when it is accepted;
// - it ends when the relation is below endRelation, when either side cancels, when the two become allies, who pay no transport, or when
//   a sanction hits the two (Phase 8 step 5), open proposals too;
// - in this order: endings by rule, cancellations and refusals, acceptances, proposals, the answers of the countries without their
//   own orders, and proposals that lapse offerTurns turns after they were made;
// - a proposal to a country that has itself proposed accepts its proposal;
// - a country without its own orders (null) accepts from startRelation; it never proposes or cancels;
// - agreements cost nothing and do not change relations.
import type { GameState } from './state.ts';
import type { Settings } from './settings.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { pairKey } from './diplomacy.ts';
import { relation } from './relations.ts';
import { blocked } from './sanctions.ts';
import { allied, countryOf } from './trade.ts';

type Action = 'cancel' | 'refuse' | 'accept' | 'propose';

/** One country's orders of a turn: the ids of the other countries. */
export type AgreementOrder = { readonly [K in Action]?: readonly string[] };

/** What happened to one part of an order. A proposal that accepted the other's proposal is an "accept". */
export interface AgreementResult {
  countryId: string;
  what: Action;
  with: string;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

function checkAgreementSettings(s: Settings): void {
  const { startRelation, endRelation, offerTurns } = s.tradeAgreements;
  if (!(startRelation >= -100 && startRelation <= 100)) throw new Error(`tradeAgreements.startRelation must be from -100 to 100: ${startRelation}`);
  if (!(endRelation >= -100 && endRelation <= startRelation)) throw new Error(`tradeAgreements.endRelation must be from -100 to startRelation: ${endRelation}`);
  if (!(Number.isSafeInteger(offerTurns) && offerTurns >= 0)) throw new Error(`tradeAgreements.offerTurns must be a whole number, 0 or more: ${offerTurns}`);
}

const rules = { cancel: 'agreementCancel', refuse: 'agreementAnswer', accept: 'agreementAnswer', propose: 'agreementOffer' } as const;
const words = { cancel: 'cancelled', refuse: 'not accepted', accept: 'accepted', propose: 'proposed' } as const;
const statusAfter = { cancel: 0, refuse: 0, accept: 2, propose: 1 } as const;

/** Why this part of an order must be refused, or ''. */
export function agreementRefusal(state: GameState, id: string, what: Action, withId: string): string {
  if (withId === id) return 'a country cannot make an agreement with itself';
  const partner = countryOf(state, withId);
  if (partner === null) return `unknown country: ${String(withId)}`;
  const a = state.agreements[pairKey(id, withId)];
  if (what === 'cancel') {
    if (a === undefined) return 'there is no agreement or own proposal to cancel';
    return a.status === 2 || a.proposedBy === id ? '' : 'a proposal from another country is refused, not cancelled';
  }
  if (what === 'propose') {
    if (allied(countryOf(state, id) as CountryState, partner)) return 'allies already trade without transport cost';
    if (blocked(state, countryOf(state, id) as CountryState, partner)) return 'a sanction stops all trade between the two';
    if (a?.status === 2) return 'there is already an agreement';
    if (a?.proposedBy === id) return 'its proposal is still open';
  } else if (a === undefined || a.status !== 1 || a.proposedBy === id) return 'there is no open proposal from this country';
  if (what === 'refuse') return '';
  const { startRelation } = state.settings.tradeAgreements;
  const r = relation(state, id, withId);
  return r < startRelation ? `the relation is ${r}, below ${startRelation}` : '';
}

/** Carries out or refuses one part of an order: one logged calculation. */
function act(state: GameState, id: string, asked: Action, withId: string, why = ''): AgreementResult {
  const refusal = agreementRefusal(state, id, asked, withId);
  if (refusal !== '') {
    const e = calculate(state, { rule: rules[asked], section: '17', subject: id, inputs: {}, result: { refused: 1 },
      note: `refused: ${asked} a trade agreement, ${String(withId)}: ${refusal}` });
    return { countryId: id, what: asked, with: withId, refusal, calcId: e.id };
  }
  const pair = pairKey(id, withId);
  const what = asked === 'propose' && state.agreements[pair] !== undefined ? 'accept' : asked;
  if (what === 'propose') state.agreements[pair] = { proposedBy: id, proposedTurn: state.turn, status: 0 }; // 0 until the calculation opens it
  const status = statusAfter[what];
  const e = calculate(state, { rule: rules[what], section: '17', subject: id, inputs: { relation: relation(state, id, withId) }, result: { status, refused: 0 },
    note: `${words[what]}: trade agreement with ${withId}${why === '' ? '' : `: ${why}`}`, sets: [{ address: `world.agreements.${pair}`, value: status }] });
  return { countryId: id, what, with: withId, refusal: '', calcId: e.id };
}

/** Ends an agreement or a proposal by rule, not by order. One logged "agreementEnd" calculation. */
function end(state: GameState, pair: string, why: string): void {
  const [a, b] = pair.split('|');
  calculate(state, { rule: 'agreementEnd', section: '17', subject: 'world', inputs: { relation: relation(state, a, b), proposedTurn: state.agreements[pair].proposedTurn, agreed: state.agreements[pair].status === 2 ? 1 : 0 },
    result: { ended: 1 }, note: `${why}: trade agreement of ${a} and ${b}`, sets: [{ address: `world.agreements.${pair}`, value: 0 }] });
}

/** A country's orders, an empty order included, or null = it has none; null for all until players and the AI exist. */
export type AgreementOrdersOf = (countryId: string) => AgreementOrder | null;

/** Stage 6: endings, answers and proposals. Nothing is logged without agreements or orders. */
export function agreementStage(state: GameState, ordersOf: AgreementOrdersOf = () => null): AgreementResult[] {
  const s = state.settings;
  checkAgreementSettings(s);
  const { startRelation, endRelation, offerTurns } = s.tradeAgreements;
  const out: AgreementResult[] = [];
  const own = new Map<string, AgreementOrder>();
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.set(c.data.id, o);
  }
  for (const [pair, a] of Object.entries(state.agreements)) {
    const [x, y] = pair.split('|');
    const [cx, cy] = [countryOf(state, x) as CountryState, countryOf(state, y) as CountryState];
    if (allied(cx, cy)) end(state, pair, 'the two are allies now');
    else if (blocked(state, cx, cy)) end(state, pair, 'a sanction stops all trade between the two');
    else if (a.status === 2 && relation(state, x, y) < endRelation) end(state, pair, `the relation is below ${endRelation}`);
  }
  for (const [id, o] of own) {
    for (const w of o.cancel ?? []) out.push(act(state, id, 'cancel', w));
    for (const w of o.refuse ?? []) out.push(act(state, id, 'refuse', w));
  }
  for (const [id, o] of own) for (const w of o.accept ?? []) out.push(act(state, id, 'accept', w));
  for (const [id, o] of own) for (const w of o.propose ?? []) out.push(act(state, id, 'propose', w));
  for (const [pair, a] of Object.entries(state.agreements)) {
    if (a.status !== 1) continue;
    const id = pair.split('|').find((x) => x !== a.proposedBy) as string;
    if (own.has(id)) {
      if (state.turn >= a.proposedTurn + offerTurns) end(state, pair, 'nobody answered');
    } else if (relation(state, id, a.proposedBy) >= startRelation) out.push(act(state, id, 'accept', a.proposedBy));
    else out.push(act(state, id, 'refuse', a.proposedBy, `the relation is below ${startRelation}`));
  }
  return out;
}
