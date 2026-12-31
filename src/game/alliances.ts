// Alliances between two countries (Phase 9 step 1, sections 20 to 22; owner, 23 December 2026). Both stay fully independent; an alliance
// gives only its bonus: Research adds settings.alliances.researchBonus to the research speed of both (science.ts); Trade (step 2) means
// no transport cost between the two and first right to the other's surplus (trade.ts, foodmarket.ts), and settings.alliances.tradeBonus
// more output of the trade sector and its demand limit (effects.ts, demand.ts); No spying (Phase 11 step 3) means that neither spies
// on the other, and settings.alliances.counterSpyingBonus more counter-spying for both (spying.ts); Military (Phase 12 step 9) means that each
// must defend the other when it is attacked (declareStage in wars.ts), and settings.alliances.militaryBonus more points in a military science
// for the one that is behind (science.ts).
// Both must agree; only land or sea neighbours with a relation of startRelation or more; one alliance per pair and one of each type
// per country; `turns` turns, renewable; either side can end it earlier; allies cannot sanction each other (sanctions.ts).
// Here, in stage 6 after the sanctions and diplomacy, so after cancelling a country can sanction its ally from the next turn on.
// Not in the concept:
// - it ends when the relation is below endRelation; renewal needs startRelation again;
// - renewal can be proposed in the last renewalTurns turns and answered up to the turn it ends; the new turns follow without a gap;
// - one open proposal per pair, but a country may propose to several; the first acceptance ends the other proposals of
//   that type of both countries;
// - in this order: endings by rule, cancellations and refusals, acceptances, proposals, the answers of the countries without their
//   own orders, and proposals that lapse offerTurns turns after they were made;
// - a proposal to a country that has itself proposed the same accepts its proposal;
// - a country without its own orders (null) accepts from startRelation, highest relation first, then by name; it never proposes,
//   renews or cancels;
// - a No spying alliance stops the missions between the two at once: their share moves to the money kept for actions, which stays in
//   the reserve; they do not start again when it ends;
// - no cost, no penalty for ending one, and no direct effect on relations.
import type { Alliance, GameState } from './state.ts';
import type { Settings } from './settings.ts';
import type { CountryState } from './world-turn1.ts';
import { allianceTypes, allyOf, type AllianceType } from './alliance-terms.ts';
import { calculate } from './calclog.ts';
import { pairKey } from './diplomacy.ts';
import { relation } from './relations.ts';
import { sanctionedApart } from './sanctions.ts';
import { protectorOf } from './vassal-terms.ts';
import { atWar } from './war-terms.ts';
import { areNeighbours, countryOf } from './trade.ts';

type Action = 'cancel' | 'refuse' | 'accept' | 'propose';

/** One country's orders of a turn; other countries by id. A proposal to the ally of the same type is a renewal. */
export interface AllianceOrder {
  /** Ends the alliance or takes back an own proposal. */
  cancel?: readonly string[];
  refuse?: readonly string[];
  accept?: readonly string[];
  propose?: readonly { with: string; type: AllianceType }[];
}

/** What happened to one part of an order. A proposal that accepted the other's proposal is an "accept". */
export interface AllianceResult {
  countryId: string;
  what: Action;
  with: string;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

function checkAllianceSettings(s: Settings): void {
  const { startRelation, endRelation, turns, renewalTurns, offerTurns } = s.alliances;
  if (!(startRelation >= -100 && startRelation <= 100)) throw new Error(`alliances.startRelation must be from -100 to 100: ${startRelation}`);
  if (!(endRelation >= -100 && endRelation <= startRelation)) throw new Error(`alliances.endRelation must be from -100 to startRelation: ${endRelation}`);
  if (!(Number.isSafeInteger(turns) && turns >= 1)) throw new Error(`alliances.turns must be a whole number, 1 or more: ${turns}`);
  if (!(Number.isSafeInteger(renewalTurns) && renewalTurns >= 0 && renewalTurns < turns)) throw new Error(`alliances.renewalTurns must be a whole number from 0 to below turns: ${renewalTurns}`);
  if (!(Number.isSafeInteger(offerTurns) && offerTurns >= 0)) throw new Error(`alliances.offerTurns must be a whole number, 0 or more: ${offerTurns}`);
}

/** Whether a proposal, for a new alliance or a renewal, waits for an answer. */
const isOpen = (a: Alliance | undefined): a is Alliance => a !== undefined && (a.status === 1 || a.renewal === 1);

/** Why the two cannot have (or renew) an alliance of this type now, or ''. */
function conditionRefusal(state: GameState, id: string, withId: string, type: AllianceType, renewal: boolean): string {
  const [me, other] = [countryOf(state, id) as CountryState, countryOf(state, withId) as CountryState];
  if (!areNeighbours(me, other)) return 'only neighbours can be allies';
  if (atWar(state, id, withId)) return 'the two are at war';
  if (sanctionedApart(state, me, other)) return 'there is a sanction between the two';
  if (type === 'military') for (const x of [id, withId]) if (protectorOf(state, x) !== null) return `${x} is a vassal and can have no Military alliance`;
  if (!renewal) for (const x of [id, withId]) if (allyOf(state, x, type) !== null) return `${x} already has a ${type} alliance`;
  const { startRelation } = state.settings.alliances;
  const r = relation(state, id, withId);
  return r < startRelation ? `the relation is ${r}, below ${startRelation}` : '';
}

/** Why this part of an order must be refused, or ''. `type` only for proposals. */
export function allianceRefusal(state: GameState, id: string, what: Action, withId: string, type?: AllianceType): string {
  if (withId === id) return 'a country cannot ally with itself';
  if (countryOf(state, withId) === null) return `unknown country: ${String(withId)}`;
  const a = state.alliances[pairKey(id, withId)];
  if (what === 'cancel') {
    if (a === undefined) return 'there is no alliance or own proposal to cancel';
    return a.status === 2 || a.proposedBy === id ? '' : 'a proposal from another country is refused, not cancelled';
  }
  if (what !== 'propose') {
    if (!isOpen(a) || a.proposedBy === id) return 'there is no open proposal from this country';
    return what === 'refuse' ? '' : conditionRefusal(state, id, withId, a.type, a.status === 2);
  }
  if (type === undefined || !(allianceTypes as readonly string[]).includes(type)) return `unknown type of alliance: ${String(type)}`;
  if (a !== undefined) {
    if (a.type !== type) return a.status === 2 ? `they already have a ${a.type} alliance` : `a proposal for a ${a.type} alliance is still open`;
    if (isOpen(a) && a.proposedBy === id) return 'its proposal is still open';
    const { renewalTurns } = state.settings.alliances;
    if (a.status === 2 && a.renewal === 0 && a.ends - state.turn > renewalTurns) return `it can be renewed only in its last ${renewalTurns} turns`;
  }
  return conditionRefusal(state, id, withId, type, a?.status === 2);
}

/** The changes that remove an alliance or a proposal: its other values first, so that the log shows every one of them. */
const removal = (state: GameState, pair: string): { address: string; value: number }[] => [
  ...(['ends', 'renewal'] as const).filter((k) => state.alliances[pair][k] !== 0).map((k) => ({ address: `world.alliances.${pair}.${k}`, value: 0 })),
  { address: `world.alliances.${pair}`, value: 0 }];

const rules = { cancel: 'allianceCancel', refuse: 'allianceAnswer', accept: 'allianceAnswer', propose: 'allianceOffer' } as const;
const words = { cancel: 'cancelled', refuse: 'not accepted', accept: 'accepted', propose: 'proposed' } as const;

/** Ends an alliance, a proposal or, with `onlyRenewal`, just the proposal to renew. One logged "allianceEnd" calculation. */
export function end(state: GameState, pair: string, why: string, onlyRenewal = false): void {
  const [x, y] = pair.split('|');
  const a = state.alliances[pair];
  const what = onlyRenewal ? `renewal of the ${a.type} alliance` : a.status === 1 ? `proposal for a ${a.type} alliance` : `${a.type} alliance`;
  calculate(state, { rule: 'allianceEnd', section: '21', subject: 'world', inputs: { relation: relation(state, x, y), agreed: a.status === 2 ? 1 : 0 },
    result: { [a.type]: onlyRenewal ? 2 : 0 }, note: `${why}: ${what} of ${x} and ${y}`,
    sets: onlyRenewal ? [{ address: `world.alliances.${pair}.renewal`, value: 0 }] : removal(state, pair) });
}

/** Ends every alliance of a country at once, with its open proposals. */
export function endAlliancesOf(state: GameState, id: string, why: string): number {
  const mine = Object.keys(state.alliances).filter((pair) => pair.split('|').includes(id));
  const agreed = mine.filter((pair) => state.alliances[pair].status === 2).length;
  for (const pair of mine) end(state, pair, why);
  return agreed;
}

/** The changes that stop the spying of one country on another; its share is kept, so the money stays in the reserve. */
function stopSpying(state: GameState, id: string, target: string): { address: string; value: number }[] {
  const shares = (countryOf(state, id) as CountryState).spyingShares;
  const share = shares[target] ?? 0;
  return share === 0 ? [] : [{ address: `${id}.spyingShares.${target}`, value: 0 }, { address: `${id}.spyingShares.actions`, value: (shares.actions ?? 0) + share }];
}

/** Carries out or refuses one part of an order: one logged calculation, and one for each proposal that an acceptance ends. */
function act(state: GameState, id: string, asked: Action, withId: string, type?: AllianceType, why = ''): AllianceResult {
  const refusal = allianceRefusal(state, id, asked, withId, type);
  if (refusal !== '') {
    const e = calculate(state, { rule: rules[asked], section: '21', subject: id, inputs: {}, result: { refused: 1 },
      note: `refused: ${asked} ${type === undefined ? 'an' : `a ${String(type)}`} alliance, ${String(withId)}: ${refusal}` });
    return { countryId: id, what: asked, with: withId, refusal, calcId: e.id };
  }
  const pair = pairKey(id, withId);
  const address = `world.alliances.${pair}`;
  const before = state.alliances[pair];
  const what = asked === 'propose' && isOpen(before) ? 'accept' : asked;
  const renewal = before?.status === 2 && what !== 'cancel';
  if (what === 'propose') {
    if (renewal) Object.assign(before, { proposedBy: id, proposedTurn: state.turn });
    else state.alliances[pair] = { type: type as AllianceType, proposedBy: id, proposedTurn: state.turn, status: 0, ends: 0, renewal: 0 }; // 0 until the calculation opens it
  }
  const a = state.alliances[pair];
  const status = renewal || what === 'accept' ? 2 : what === 'propose' ? 1 : 0;
  const ends = what === 'accept' ? (renewal ? a.ends : state.turn) + state.settings.alliances.turns : a.ends;
  const sets: { address: string; value: number }[] = [];
  if (renewal) sets.push({ address: `${address}.renewal`, value: what === 'propose' ? 1 : 0 });
  else if (status === 0) sets.push(...removal(state, pair));
  else sets.push({ address, value: status });
  if (what === 'accept') sets.push({ address: `${address}.ends`, value: ends });
  if (what === 'accept' && !renewal && a.type === 'noSpying') sets.push(...stopSpying(state, id, withId), ...stopSpying(state, withId, id));
  const e = calculate(state, { rule: rules[what], section: '21', subject: id, inputs: { relation: relation(state, id, withId) },
    result: { [a.type]: status, ...(status === 2 ? { ends } : {}), refused: 0 },
    note: `${words[what]}: ${renewal ? 'renewal of the ' : ''}${a.type} alliance with ${withId}${why === '' ? '' : `: ${why}`}`, sets });
  if (what === 'accept' && !renewal) {
    for (const [other, o] of Object.entries(state.alliances)) {
      if (o.status !== 1 || o.type !== a.type) continue;
      const taken = other.split('|').find((x) => x === id || x === withId);
      if (taken !== undefined) end(state, other, `${taken} now has a ${a.type} alliance`);
    }
  }
  return { countryId: id, what, with: withId, refusal: '', calcId: e.id };
}

/** A country's orders, an empty order included, or null = it has none; null for all until players and the AI exist. */
export type AllianceOrdersOf = (countryId: string) => AllianceOrder | null;

/** Stage 6: endings, answers, proposals and renewals. Nothing is logged without alliances or orders. */
export function allianceStage(state: GameState, ordersOf: AllianceOrdersOf = () => null): AllianceResult[] {
  const s = state.settings;
  checkAllianceSettings(s);
  const { startRelation, endRelation, offerTurns } = s.alliances;
  const out: AllianceResult[] = [];
  const own = new Map<string, AllianceOrder>();
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.set(c.data.id, o);
  }
  for (const [pair, a] of Object.entries(state.alliances)) {
    const [x, y] = pair.split('|');
    if (atWar(state, x, y)) end(state, pair, 'the two are at war');
    else if (sanctionedApart(state, countryOf(state, x) as CountryState, countryOf(state, y) as CountryState)) end(state, pair, 'there is a sanction between the two');
    else if (a.status !== 2) continue;
    else if (relation(state, x, y) < endRelation) end(state, pair, `the relation is below ${endRelation}`);
    else if (state.turn >= a.ends && a.renewal === 0) end(state, pair, 'its turns are over');
  }
  for (const [id, o] of own) {
    for (const w of o.cancel ?? []) out.push(act(state, id, 'cancel', w));
    for (const w of o.refuse ?? []) out.push(act(state, id, 'refuse', w));
  }
  for (const [id, o] of own) for (const w of o.accept ?? []) out.push(act(state, id, 'accept', w));
  for (const [id, o] of own) for (const p of o.propose ?? []) out.push(act(state, id, 'propose', p.with, p.type));
  const open = Object.entries(state.alliances).filter(([, a]) => isOpen(a)).map(([pair, a]) => {
    const [x, y] = pair.split('|');
    return { pair, answers: a.proposedBy === x ? y : x, r: relation(state, x, y) };
  });
  open.sort((p, q) => q.r - p.r || (p.pair < q.pair ? -1 : 1));
  for (const { pair, answers, r } of open) {
    const a = state.alliances[pair];
    if (own.has(answers) || !isOpen(a)) continue; // an earlier answer may have ended it
    if (r >= startRelation) out.push(act(state, answers, 'accept', a.proposedBy));
    else out.push(act(state, answers, 'refuse', a.proposedBy, undefined, `the relation is below ${startRelation}`));
  }
  for (const [pair, a] of Object.entries(state.alliances)) {
    if (isOpen(a) && state.turn >= a.proposedTurn + offerTurns && own.has(pair.split('|').find((x) => x !== a.proposedBy) as string)) end(state, pair, 'nobody answered', a.status === 2);
    if (state.alliances[pair] !== undefined && a.status === 2 && a.renewal === 0 && state.turn >= a.ends) end(state, pair, 'its turns are over');
  }
  return out;
}
