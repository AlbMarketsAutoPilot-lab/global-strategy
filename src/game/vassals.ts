// Vassals (Phase 12 step 10, sections 20, 23, 25 and 26; owner, 25 December 2026). A vassal pays a stronger neighbour every year and is defended by it; both
// stay countries and decide everything for themselves, except that a vassal can never declare war (warRefusal in wars.ts).
// Stage 2, after loans and tributes and before the upkeep (feeStage): settings.vassals.fee of the vassal's national income of the year. If its money is not
// enough for all of it, it pays nothing and the protection ends at once.
// Stage 6, after new wars and diplomacy and before the alliances (vassalStage): endings, answers, proposals. So the attack of a year comes first: nobody finds
// a protector after it, and a protector that leaves in that year must still help (callAlly in wars.ts), to the end of that war.
// - Start: both agree; neighbours; a relation of startRelation or more; the protector has more units with soldiers; neither is in a war; no sanction between them. A
//   country has one protector; a vassal protects nobody, so a protector must let its vassals go before it becomes one.
// - It has no end date. Either side can end it in any year; after that one full turn must pass before one can attack the other (restsAfter).
// - It goes on when the two are no neighbours any more or the vassal's army has grown. Its Military alliance ends at the start; it can have none.
// - While it lasts their relation is never below lowestRelation (relations.ts), and neither can sanction the other (sanctions.ts).
// - The first use of atomic bombs by one of them ends it (bombs.ts); when the protector is conquered its vassals are free (conquest-terms.ts).
// - The protector can ask a vassal to attack with it (war-questions.ts); a no costs nothing.
// Not in the concept: answers as for alliances (this turn or the next, then the proposal lapses). Without its own orders a country never proposes or ends one; it
// says yes as the protector, and as the vassal only if another neighbour has at least threatGdp × its GDP (until the AI exists).
import { end as endAlliance } from './alliances.ts';
import { calculate } from './calclog.ts';
import { relation } from './relations.ts';
import { blocked } from './sanctions.ts';
import type { Settings } from './settings.ts';
import type { GameState, Vassalage } from './state.ts';
import { areNeighbours, countryOf } from './trade.ts';
import { feeMoves, feePlan, feeRule, protectorOf, restsAfter, strengthOf, vassalKey, vassalsOf } from './vassal-terms.ts';
import { inWar } from './war-terms.ts';
import type { CountryState } from './world-turn1.ts';

/** What a country would be: the one that protects, or the one that is protected. */
export type VassalRole = 'protector' | 'vassal';
type Action = 'cancel' | 'refuse' | 'accept' | 'propose';

/** One country's orders of a turn; other countries by id. */
export interface VassalOrder {
  /** Ends a vassalage, as either side, or takes back own proposals. */
  cancel?: readonly string[];
  refuse?: readonly string[];
  accept?: readonly string[];
  /** `as` = what the country that proposes would be. */
  propose?: readonly { with: string; as: VassalRole }[];
}

export interface VassalResult {
  countryId: string;
  what: Action;
  with: string;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  calcId: number;
}

function checkVassalSettings(s: Settings): void {
  const { startRelation, lowestRelation, fee, offerTurns, restTurns, threatGdp } = s.vassals;
  if (!(startRelation >= -100 && startRelation <= 100)) throw new Error(`vassals.startRelation must be from -100 to 100: ${startRelation}`);
  if (!(lowestRelation >= -100 && lowestRelation <= startRelation)) throw new Error(`vassals.lowestRelation must be from -100 to startRelation: ${lowestRelation}`);
  if (!(fee >= 0 && fee <= 1)) throw new Error(`vassals.fee must be from 0 to 1: ${fee}`);
  for (const [k, n] of Object.entries({ offerTurns, restTurns })) if (!(Number.isSafeInteger(n) && n >= 0)) throw new Error(`vassals.${k} must be a whole number, 0 or more: ${n}`);
  if (!(Number.isFinite(threatGdp) && threatGdp >= 0)) throw new Error(`vassals.threatGdp must be 0 or more: ${threatGdp}`);
}

/** Why the first cannot become the protector of the second now, or ''. */
export function startRefusal(state: GameState, protector: string, vassal: string): string {
  if (protector === vassal) return 'a country cannot protect itself';
  const [p, v] = [countryOf(state, protector), countryOf(state, vassal)];
  if (p === null || v === null) return `unknown country: ${String(p === null ? protector : vassal)}`;
  const now = protectorOf(state, vassal);
  if (now !== null) return `${vassal} already has a protector: ${now}`;
  if (protectorOf(state, protector) !== null) return `${protector} is a vassal itself and can protect nobody`;
  if (vassalsOf(state, vassal).length > 0) return `${vassal} protects ${vassalsOf(state, vassal).join(' and ')} and must end that first`;
  if (!areNeighbours(p, v)) return 'only a neighbour can be the protector';
  for (const x of [vassal, protector]) if (inWar(state, x)) return `${x} is at war`;
  if (blocked(state, p, v)) return 'there is a sanction between the two';
  const { startRelation } = state.settings.vassals;
  const r = relation(state, protector, vassal);
  if (r < startRelation) return `the relation is ${r}, below ${startRelation}`;
  return strengthOf(state, p) > strengthOf(state, v) ? '' : `the army of ${protector} is not stronger than that of ${vassal}`;
}

/** The records between these two, whoever is the protector. */
const between = (state: GameState, a: string, b: string): Vassalage[] => [`${a}|${b}`, `${b}|${a}`].map((k) => state.vassals[k]).filter((v) => v !== undefined);
const pair = (id: string, withId: string, as: VassalRole): { protector: string; vassal: string } => (as === 'protector' ? { protector: id, vassal: withId } : { protector: withId, vassal: id });
const addressOf = (v: Pick<Vassalage, 'protector' | 'vassal'>): string => `world.vassals.${vassalKey(v)}`;

/** What is left of a proposal or a vassalage that is over: 3 while neither may attack the other yet, else 0 = nothing. */
const rest = (state: GameState, v: Vassalage): number => (v.endedTurn > 0 && restsAfter(state, v.protector, v.vassal) ? 3 : 0);

/** Why this part of an order must be refused, or ''. `as` only for proposals. */
export function vassalRefusal(state: GameState, id: string, what: Action, withId: string, as?: VassalRole): string {
  if (withId === id) return 'a country cannot protect itself';
  if (countryOf(state, withId) === null) return `unknown country: ${String(withId)}`;
  const there = between(state, id, withId);
  if (what === 'cancel') return there.some((v) => v.status === 2 || (v.status === 1 && v.proposedBy === id)) ? '' : 'there is no vassalage or own proposal to end';
  if (what !== 'propose') {
    const open = there.find((v) => v.status === 1 && v.proposedBy === withId);
    if (open === undefined) return 'there is no open proposal from this country';
    return what === 'refuse' ? '' : startRefusal(state, open.protector, open.vassal);
  }
  if (as !== 'protector' && as !== 'vassal') return `unknown role: ${String(as)}`;
  if (there.some((v) => v.status === 1 && v.proposedBy === id)) return 'its proposal is still open';
  const { protector, vassal } = pair(id, withId, as);
  return startRefusal(state, protector, vassal);
}

/** Ends a vassalage. One logged "vassalEnd" calculation. */
export function endVassalage(state: GameState, v: Vassalage, why: string, subject = 'world'): number {
  v.endedTurn = state.turn;
  return calculate(state, { rule: 'vassalEnd', section: '25', subject, inputs: { sinceTurn: v.sinceTurn, relation: relation(state, v.protector, v.vassal) }, result: { status: 3 },
    note: `${v.protector} no longer protects ${v.vassal}: ${why}`, sets: [{ address: addressOf(v), value: 3 }] }).id;
}

/** Ends every vassalage of a country at once, as protector and as vassal, with its open proposals. */
export function endVassalagesOf(state: GameState, id: string, why: string): void {
  for (const v of Object.values(state.vassals)) {
    if (v.protector !== id && v.vassal !== id) continue;
    if (v.status === 2) endVassalage(state, v, why);
    else if (v.status === 1) dropProposal(state, v, why);
  }
}

/** Takes an open proposal away. One logged "vassalAnswer" calculation, or "vassalCancel" if the one that made it does so. */
function dropProposal(state: GameState, v: Vassalage, why: string, subject = 'world'): number {
  return calculate(state, { rule: subject === v.proposedBy ? 'vassalCancel' : 'vassalAnswer', section: '25', subject, inputs: { relation: relation(state, v.protector, v.vassal) }, result: { agreed: 0, refused: 0 },
    note: `${v.protector} as the protector of ${v.vassal}: ${why}`, sets: [{ address: addressOf(v), value: rest(state, v) }] }).id;
}

/** Both agree: the protection begins. The vassal's Military alliance ends, and so do proposals that this makes impossible. */
function begin(state: GameState, v: Vassalage, by: string, why: string): number {
  Object.assign(v, { sinceTurn: state.turn, endedTurn: 0 });
  const [p, x] = [countryOf(state, v.protector) as CountryState, countryOf(state, v.vassal) as CountryState];
  const { id } = calculate(state, { rule: 'vassalAnswer', section: '25', subject: by, inputs: { relation: relation(state, v.protector, v.vassal), protectorArmy: strengthOf(state, p), vassalArmy: strengthOf(state, x) }, result: { agreed: 1, refused: 0 },
    note: `${v.protector} now protects ${v.vassal}${why}`, sets: [{ address: addressOf(v), value: 2 }] });
  for (const [k, a] of Object.entries(state.alliances)) if (a.type === 'military' && k.split('|').includes(v.vassal)) endAlliance(state, k, `${v.vassal} is now a vassal`);
  for (const o of Object.values(state.vassals)) if (o.status === 1 && ([o.protector, o.vassal].includes(v.vassal) || o.vassal === v.protector)) dropProposal(state, o, `${v.protector} now protects ${v.vassal}`);
  return id;
}

/** Carries out or refuses one part of an order. A proposal that the other has already made is accepted. */
function act(state: GameState, id: string, asked: Action, withId: string, as?: VassalRole, why = ''): VassalResult {
  const refusal = vassalRefusal(state, id, asked, withId, as);
  const done = (what: Action, calcId: number, no = ''): VassalResult => ({ countryId: id, what, with: withId, refusal: no, calcId });
  if (refusal !== '') {
    return done(asked, calculate(state, { rule: ({ cancel: 'vassalCancel', refuse: 'vassalAnswer', accept: 'vassalAnswer', propose: 'vassalOffer' } as const)[asked], section: '25', subject: id, inputs: {}, result: { refused: 1 },
      note: `refused: ${asked} protection, ${String(withId)}: ${refusal}` }).id, refusal);
  }
  const there = between(state, id, withId);
  if (asked === 'cancel') {
    const v = there.find((x) => x.status === 2);
    if (v !== undefined) return done('cancel', endVassalage(state, v, `${id} has ended it`, id));
    return done('cancel', dropProposal(state, there.find((x) => x.status === 1 && x.proposedBy === id) as Vassalage, `taken back by ${id}`, id));
  }
  const open = there.find((x) => x.status === 1 && x.proposedBy === withId);
  if (asked === 'refuse') return done('refuse', dropProposal(state, open as Vassalage, `${id} said no${why}`, id));
  if (asked === 'accept') return done('accept', begin(state, open as Vassalage, id, why));
  const { protector, vassal } = pair(id, withId, as as VassalRole);
  if (open?.protector === protector) return done('accept', begin(state, open, id, ': both had proposed it'));
  const key = `${protector}|${vassal}`;
  state.vassals[key] = { protector, vassal, proposedBy: id, proposedTurn: state.turn, sinceTurn: 0, endedTurn: state.vassals[key]?.endedTurn ?? 0, status: state.vassals[key]?.status ?? 0 }; // the calculation opens it
  return done('propose', calculate(state, { rule: 'vassalOffer', section: '25', subject: id, inputs: { relation: relation(state, id, withId) }, result: { refused: 0 }, note: `proposed to ${withId}: ${protector} protects ${vassal}`,
    sets: [{ address: addressOf({ protector, vassal }), value: 1 }] }).id);
}

/** Whether a country without its own orders says yes: always as the protector, as the vassal only if another neighbour is much larger. */
export function automaticVassalAnswer(state: GameState, v: Vassalage): boolean {
  if (v.proposedBy === v.vassal) return true;
  const me = countryOf(state, v.vassal) as CountryState;
  return [...me.landNeighbours, ...me.seaNeighbours].some((n) => n.id !== v.protector && (countryOf(state, n.id) as CountryState).gdp >= state.settings.vassals.threatGdp * me.gdp);
}

/** A country's orders, an empty order included, or null = it has none; null for all until players and the AI exist. */
export type VassalOrdersOf = (countryId: string) => VassalOrder | null;

/** Stage 6: endings, answers and proposals. Nothing is logged without vassals or orders. */
export function vassalStage(state: GameState, ordersOf: VassalOrdersOf = () => null): VassalResult[] {
  checkVassalSettings(state.settings);
  const out: VassalResult[] = [];
  const own = new Map<string, VassalOrder>();
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.set(c.data.id, o);
  }
  for (const v of Object.values(state.vassals)) if (v.status === 3 && rest(state, v) === 0) {
    calculate(state, { rule: 'vassalRest', section: '25', subject: 'world', inputs: { endedTurn: v.endedTurn }, result: { status: 0 }, note: `${v.protector} and ${v.vassal}: war between them is possible again`, sets: [{ address: addressOf(v), value: 0 }] });
  }
  for (const [id, o] of own) {
    for (const w of o.cancel ?? []) out.push(act(state, id, 'cancel', w));
    for (const w of o.refuse ?? []) out.push(act(state, id, 'refuse', w));
  }
  for (const [id, o] of own) for (const w of o.accept ?? []) out.push(act(state, id, 'accept', w));
  for (const [id, o] of own) for (const p of o.propose ?? []) out.push(act(state, id, 'propose', p.with, p.as));
  // The answers of the countries without their own orders, the best relation first, because a country has only one protector.
  const open = Object.values(state.vassals).filter((v) => v.status === 1).map((v) => ({ v, r: relation(state, v.protector, v.vassal) }));
  open.sort((x, y) => y.r - x.r || (vassalKey(x.v) < vassalKey(y.v) ? -1 : 1));
  for (const { v } of open) {
    const answers = v.proposedBy === v.protector ? v.vassal : v.protector;
    if (state.vassals[vassalKey(v)]?.status !== 1) continue; // an earlier answer ended it
    if (own.has(answers)) { if (state.turn >= v.proposedTurn + state.settings.vassals.offerTurns) dropProposal(state, v, 'nobody answered'); continue; }
    const problem = startRefusal(state, v.protector, v.vassal);
    if (problem === '' && automaticVassalAnswer(state, v)) out.push(act(state, answers, 'accept', v.proposedBy, undefined, ' (no own orders)'));
    else out.push(act(state, answers, 'refuse', v.proposedBy, undefined, problem === '' ? ' (no own orders)' : `: ${problem}`));
  }
  return out;
}

/** Stage 2: every vassal pays its protector. One logged "vassalFee" calculation each; without the full amount nothing is paid and the protection ends. */
export function feeStage(state: GameState): void {
  if (Object.keys(state.vassals).length === 0) return;
  checkVassalSettings(state.settings);
  for (const c of state.countries) {
    const plan = feePlan(state, c);
    if (plan === null) continue;
    const { v, due, paid } = plan;
    calculate(state, { rule: feeRule, section: '26', subject: c.data.id, inputs: { nationalIncome: c.nationalIncome, money: c.money }, result: { due, paid }, note: `to ${v.protector}`, moves: feeMoves(plan) });
    if (paid < due) endVassalage(state, v, `${v.vassal} cannot pay the whole fee`);
  }
}
