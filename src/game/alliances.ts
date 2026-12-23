// Alliances: who is a member (Phase 9 step 1, sections 20, 21, 25, 27, 37 and 50; owner, 22 December 2026). First in stage 6, so a
// change counts for this turn's sanctions, diplomacy and trade. Its money is in alliance-budget.ts, its diplomacy in diplomacy.ts, its
// research in alliance-science.ts.
// - A country in no alliance invites a neighbour; if that one accepts, the alliance is founded and the inviter leads it. A leader
//   invites and answers requests to join. The newcomer must be a land or sea neighbour of any member.
// - A voluntary member leaves when it wants; the leader expels any member. A forced member can leave only when it
//   meets the independence rule (step 5, independence.ts); it is then paid its part of the budget at once.
// - The leader can dissolve the alliance: voluntary members go free, and forced members that meet the
//   independence rule; the others stay under it. If nobody would go free, it is refused (not in the concept).
// Not in the concept:
// - the relation with the leader must be lowestRelation or more, when it is proposed and when it is accepted;
// - the leader cannot leave or hand over; an alliance with only its leader left ends at the end of this stage;
// - a country with an open loan leads no alliance and can join only the one of its lender (Phase 10 step 1, loan-terms.ts).
//   Only a default can make a country lead although it has a loan (defaults.ts); it cannot take new members then;
// - until Phase 10 step 4 an alliance that somebody owes a loan does not end: its leader cannot dissolve it if nobody would stay, and
//   it goes on with only its leader. Otherwise the debt would have no lender;
// - after leaving, expulsion, a refusal or an answer that never came, a country waits waitTurns turns before it can join the same
//   leader, whatever alliance that one leads then;
// - in this order: waits that are over, leave, dissolve, expel, refusals, acceptances (the oldest invitation first, then the
//   countries' order), new invitations and requests, answers of the countries without their own orders, endings;
// - a country without its own orders (null) never invites, asks or leaves. It accepts an invitation only from autoRelation, and then
//   with the chance (relation − 20) ÷ 80, drawn from the recorded stream allianceAccept; if it has several, the highest relation
//   comes first. A leader without its own orders refuses requests;
// - an alliance has no largest size, and members stay when a member between them leaves.
// Without orders nothing happens here, so a game without alliances stays as it is.
import { payOut, zeroParts } from './alliance-budget.ts';
import { alliancePartKeys, noParts, type AllianceMember, type AllianceState, type GameState, type Invitation } from './state.ts';
import type { Settings } from './settings.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { forgetWithout, independenceProblem } from './independence.ts';
import { chance } from './random.ts';
import { allianceParty, isAllianceParty, isOwed, openLoanOf } from './loan-terms.ts';
import { relation } from './relations.ts';
import { countryOf } from './trade.ts';

/** One country's orders of a turn; other countries by id. */
export interface AllianceOrder {
  leave?: boolean;
  dissolve?: boolean;
  expel?: readonly string[];
  /** Answers to an invitation, or as a leader to a request. */
  refuse?: readonly string[];
  accept?: readonly string[];
  invite?: readonly string[];
  /** Leaders whose alliance it wants to join. */
  ask?: readonly string[];
}
type Action = keyof AllianceOrder;

/** What happened to one part of an order, or the answer of a country without orders. */
export interface AllianceResult {
  countryId: string;
  what: Action;
  /** The other country; empty for leave and dissolve. */
  with: string;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** The key of an invitation or a wait: the (future) leader first. */
export const joinKey = (leaderId: string, countryId: string): string => `${leaderId}|${countryId}`;

export const allianceOf = (state: GameState, c: CountryState): AllianceState | null => state.alliances.find((a) => a.id === c.allianceId) ?? null;
export const memberOf = (a: AllianceState, countryId: string): AllianceMember | null => a.members.find((m) => m.countryId === countryId) ?? null;

function checkAllianceSettings(s: Settings): void {
  const { lowestRelation, autoRelation, chanceRange, waitTurns, offerTurns } = s.alliances;
  if (!(lowestRelation >= -100 && lowestRelation <= 100)) throw new Error(`alliances.lowestRelation must be from -100 to 100: ${lowestRelation}`);
  if (!(autoRelation >= lowestRelation && autoRelation <= 100)) throw new Error(`alliances.autoRelation must be from lowestRelation to 100: ${autoRelation}`);
  if (!(Number.isFinite(chanceRange) && chanceRange > 0)) throw new Error(`alliances.chanceRange must be above 0: ${chanceRange}`);
  for (const [k, v] of [['waitTurns', waitTurns], ['offerTurns', offerTurns]] as const) if (!(Number.isSafeInteger(v) && v >= 0)) throw new Error(`alliances.${k} must be a whole number, 0 or more: ${v}`);
}

/** Section 49: the chance that an invitation is accepted, 0 to 1. */
export function acceptanceChance(r: number, s: Settings): number {
  return Math.min(1, Math.max(0, (r - s.alliances.lowestRelation) / s.alliances.chanceRange));
}

/** Whether a country borders the leader or, if it leads an alliance, any of its members. */
export function bordersAlliance(state: GameState, leader: CountryState, countryId: string): boolean {
  const a = allianceOf(state, leader);
  const members = a === null ? [leader] : a.members.map((m) => countryOf(state, m.countryId) as CountryState);
  return members.some((m) => m.landNeighbours.some((n) => n.id === countryId) || m.seaNeighbours.some((n) => n.id === countryId));
}

/** Why this country cannot join this leader now, or ''. */
function joinProblem(state: GameState, leader: CountryState, joiner: CountryState): string {
  const [l, j] = [leader.data.id, joiner.data.id];
  const led = allianceOf(state, leader);
  if (led !== null && led.leaderId !== l) return `${l} does not lead its alliance`;
  if (joiner.allianceId !== null) return joiner.allianceId === leader.allianceId ? `${j} is already a member` : `${j} is in another alliance and must leave it first`;
  if (openLoanOf(state, l) !== null) return `${l} has an open loan and cannot lead an alliance`;
  const lender = openLoanOf(state, j)?.lender ?? l;
  const ownLender = lender === l || (led !== null && (isAllianceParty(lender) ? lender === allianceParty(led.id) : memberOf(led, lender) !== null));
  if (!ownLender) return `${j} has an open loan and can join only the alliance of its lender, ${lender}`;
  if (!bordersAlliance(state, leader, j)) return `${j} borders no member`;
  const until = state.allianceWaits[joinKey(l, j)] ?? 0;
  if (until > state.turn) return `${j} can join ${l} again from turn ${until}`;
  const r = relation(state, l, j);
  const { lowestRelation } = state.settings.alliances;
  return r < lowestRelation ? `the relation is ${r}, below ${lowestRelation}` : '';
}

/** The invitation or request that this country can answer: from the other as leader, or a request to itself as leader. */
function answerable(state: GameState, id: string, other: string): Invitation | null {
  const invited = state.invitations[joinKey(other, id)];
  if (invited?.status === 1) return invited;
  const asked = state.invitations[joinKey(id, other)];
  return asked?.status === 2 ? asked : null;
}

/** Who goes free when the leader dissolves the alliance: the leader too if no forced member has to stay. */
function goingFree(state: GameState, a: AllianceState): string[] {
  const stay = a.members.filter((m) => m.type === 'forced' && independenceProblem(state, a, m.countryId) !== '').map((m) => m.countryId);
  return a.members.map((m) => m.countryId).filter((id) => !stay.includes(id) && (stay.length === 0 || id !== a.leaderId));
}

/** Why this part of an order must be refused, or ''. */
export function allianceRefusal(state: GameState, id: string, what: Action, other: string): string {
  const c = countryOf(state, id) as CountryState;
  const own = allianceOf(state, c);
  const leads = own !== null && own.leaderId === id;
  if (what === 'leave') {
    if (own === null) return 'it is in no alliance';
    if (leads) return 'the leader cannot leave its alliance, only dissolve it';
    return (memberOf(own, id) as AllianceMember).type === 'forced' ? independenceProblem(state, own, id) : '';
  }
  if (what === 'dissolve') {
    if (own === null) return 'it is in no alliance';
    if (!leads) return 'only the leader can dissolve the alliance';
    const free = goingFree(state, own).length;
    if (own.members.length > 1 && free === 0) return 'its forced members do not meet the independence rule, so nobody would go free';
    return free === own.members.length && isOwed(state, allianceParty(own.id)) ? 'the alliance has lent money that is not repaid yet' : '';
  }
  if (other === id) return `a country cannot ${what} itself`;
  const partner = countryOf(state, other);
  if (partner === null) return `unknown country: ${String(other)}`;
  if (what === 'expel') {
    if (!leads) return own === null ? 'it is in no alliance' : 'only the leader can expel';
    return memberOf(own, other) === null ? `${other} is not a member` : '';
  }
  if (what === 'refuse' || what === 'accept') {
    const i = answerable(state, id, other);
    if (i === null) return `there is no open invitation or request from ${other}`;
    return what === 'refuse' ? '' : joinProblem(state, countryOf(state, i.leaderId) as CountryState, countryOf(state, i.countryId) as CountryState);
  }
  if (what === 'invite') {
    if (own !== null && !leads) return 'only the leader can invite';
    const open = state.invitations[joinKey(id, other)];
    if (open !== undefined) return open.status === 1 ? 'its invitation is still open' : `${other} has asked to join: answer it`;
    return joinProblem(state, c, partner);
  }
  if (own !== null) return 'it is in an alliance and must leave it first';
  if (partner.allianceId === null) return `${other} is in no alliance: invite it instead`;
  const open = state.invitations[joinKey(other, id)];
  if (open !== undefined) return open.status === 2 ? 'its request is still open' : `${other} has invited it: answer that`;
  return joinProblem(state, partner, c);
}

type Sets = { address: string; value: number }[];
const membership = (countryId: string, allianceId: string): string => `${countryId}.membership.${allianceId}`;
/** Closes an invitation, if there is one, and starts the wait. */
function waitSets(state: GameState, leaderId: string, countryId: string): Sets {
  const key = joinKey(leaderId, countryId);
  const until = state.turn + state.settings.alliances.waitTurns;
  return [...(state.invitations[key] === undefined ? [] : [{ address: `world.invitations.${key}`, value: 0 }]), ...(until > state.turn ? [{ address: `world.allianceWaits.${key}`, value: until }] : [])];
}

/** The alliance of this country, and what founds it if there is none yet: it then leads it. The calculation must make it or another
 *  country a member. */
export function foundSets(state: GameState, leaderId: string): { alliance: AllianceState; sets: Sets } {
  const leader = countryOf(state, leaderId) as CountryState;
  const own = allianceOf(state, leader);
  if (own !== null) return { alliance: own, sets: [] };
  const a: AllianceState = { id: `${leaderId}-${state.turn}`, name: `Alliance of ${leader.data.name}`, leaderId, members: [], budget: 0, shares: noParts(), split: noParts(), diplomacyShares: {}, scienceShares: {}, topUp: {}, independence: {}, growth: {} }; // empty until the calculation fills it
  state.alliances.push(a);
  return { alliance: a, sets: [...alliancePartKeys.filter((k) => state.settings.allianceShares[k] !== 0).map((k) => ({ address: `alliance.${a.id}.shares.${k}`, value: state.settings.allianceShares[k] })),
    { address: membership(leaderId, a.id), value: 1 }] };
}

/** The changes when an invitation or request is accepted: the invitation closes and the country is a member. Founds the alliance if
 *  the leader has none yet. */
function joinSets(state: GameState, i: Invitation): Sets {
  const { alliance: a, sets: founding } = foundSets(state, i.leaderId);
  const sets: Sets = [{ address: `world.invitations.${joinKey(i.leaderId, i.countryId)}`, value: 0 }, ...founding];
  sets.push({ address: membership(i.countryId, a.id), value: 1 });
  return sets;
}

/** Carries out or refuses one part of an order: one logged calculation. */
function act(state: GameState, id: string, what: Action, other = '', inputs: Record<string, number> = {}, why = ''): AllianceResult {
  const refusal = allianceRefusal(state, id, what, other);
  const to = other === '' ? '' : ` ${String(other)}`;
  if (refusal !== '') {
    const e = calculate(state, { rule: 'allianceOrder', section: '21', subject: id, inputs: {}, result: { refused: 1 }, note: `refused: ${what}${to}: ${refusal}` });
    return { countryId: id, what, with: other, refusal, calcId: e.id };
  }
  const own = allianceOf(state, countryOf(state, id) as CountryState);
  let sets: Sets;
  let note: string;
  let rule = 'allianceMember';
  if (what === 'leave' || what === 'expel') {
    const a = own as AllianceState;
    const goes = what === 'leave' ? id : other;
    const freed = what === 'leave' && (memberOf(a, id) as AllianceMember).type === 'forced';
    if (what === 'expel' || freed) payOut(state, a, [goes]); // a voluntary member that leaves loses what it paid this turn
    sets = [...forgetWithout(a, [goes]), { address: membership(goes, a.id), value: 0 }, ...waitSets(state, a.leaderId, goes)];
    note = freed ? `became independent of the alliance ${a.id}` : what === 'leave' ? `left the alliance ${a.id}` : `expelled ${other} from the alliance ${a.id}`;
  } else if (what === 'dissolve') {
    const a = own as AllianceState;
    const free = goingFree(state, a);
    const stay = a.members.filter((m) => m.countryId !== id && !free.includes(m.countryId)).map((m) => m.countryId);
    payOut(state, a, free);
    sets = [...(stay.length === 0 ? zeroParts(a) : forgetWithout(a, free)), ...free.map((x) => ({ address: membership(x, a.id), value: 0 }))];
    note = `dissolved the alliance ${a.id}${stay.length === 0 ? '' : `; forced members stay: ${stay.join(', ')}`}`;
  } else if (what === 'invite' || what === 'ask') {
    rule = 'allianceInvitation';
    const [leaderId, countryId] = what === 'invite' ? [id, other] : [other, id];
    const key = joinKey(leaderId, countryId);
    state.invitations[key] = { leaderId, countryId, turn: state.turn, status: 0 }; // 0 until the calculation opens it
    inputs = { relation: relation(state, leaderId, countryId) };
    sets = [{ address: `world.invitations.${key}`, value: what === 'invite' ? 1 : 2 }];
    note = what === 'invite' ? `invited ${other}` : `asked to join ${other}`;
  } else {
    const i = answerable(state, id, other) as Invitation;
    const kind = i.status === 1 ? `the invitation of ${other}` : `the request of ${other}`;
    inputs = { relation: relation(state, id, other), ...inputs };
    if (what === 'refuse') {
      rule = 'allianceInvitation';
      sets = waitSets(state, i.leaderId, i.countryId);
      note = `did not accept ${kind}${why === '' ? '' : `: ${why}`}`;
    } else {
      sets = joinSets(state, i);
      note = `accepted ${kind}: member of the alliance ${(sets.at(-1) as Sets[number]).address.split('.')[2]}`;
    }
  }
  const e = calculate(state, { rule, section: '21', subject: id, inputs, result: { refused: 0 }, note, sets });
  return { countryId: id, what, with: other, refusal: '', calcId: e.id };
}

/** Countries without their own orders answer what is open to them. */
function answerAlone(state: GameState, own: ReadonlyMap<string, AllianceOrder>): AllianceResult[] {
  const s = state.settings;
  const out: AllianceResult[] = [];
  const open = Object.values(state.invitations).map((i) => ({ i, r: relation(state, i.leaderId, i.countryId), by: i.status === 1 ? i.countryId : i.leaderId })).filter((x) => !own.has(x.by));
  open.sort((a, b) => b.r - a.r || a.i.turn - b.i.turn); // equal ones stay in the order they were made
  for (const { i, r, by } of open) {
    if (i.status === 2) { out.push(act(state, by, 'refuse', i.countryId, {}, 'a leader without orders takes nobody')); continue; }
    if (joinProblem(state, countryOf(state, i.leaderId) as CountryState, countryOf(state, i.countryId) as CountryState) !== '') continue; // it ends below or can be answered next turn
    if (r < s.alliances.autoRelation) { out.push(act(state, by, 'refuse', i.leaderId, {}, `the relation is below ${s.alliances.autoRelation}`)); continue; }
    const odds = acceptanceChance(r, s);
    const yes = chance(state.random, 'allianceAccept', odds);
    out.push(act(state, by, yes ? 'accept' : 'refuse', i.leaderId, { chance: odds }, yes ? '' : 'the chance decided against it'));
  }
  return out;
}

/** Endings by rule: alliances with only a leader, invitations nobody can accept any more or nobody answered. */
function endings(state: GameState): void {
  for (const a of [...state.alliances]) {
    if (a.members.length > 1 || isOwed(state, allianceParty(a.id))) continue;
    payOut(state, a, a.members.map((m) => m.countryId));
    calculate(state, { rule: 'allianceEnd', section: '21', subject: a.leaderId, inputs: { members: a.members.length }, result: { ended: 1 }, note: `only the leader was left: the alliance ${a.id} has ended`,
      sets: [...zeroParts(a), ...a.members.map((m) => ({ address: membership(m.countryId, a.id), value: 0 }))] });
  }
  for (const [key, i] of Object.entries(state.invitations)) {
    const [leader, joiner] = [countryOf(state, i.leaderId) as CountryState, countryOf(state, i.countryId) as CountryState];
    const led = allianceOf(state, leader);
    const gone = joiner.allianceId !== null ? `${i.countryId} is in an alliance` : led !== null && led.leaderId !== i.leaderId ? `${i.leaderId} no longer leads`
      : i.status === 2 && led === null ? `${i.leaderId} is in no alliance any more` : !bordersAlliance(state, leader, i.countryId) ? `${i.countryId} borders no member any more` : '';
    const late = state.turn >= i.turn + state.settings.alliances.offerTurns;
    if (gone === '' && !late) continue;
    calculate(state, { rule: 'allianceInvitation', section: '21', subject: i.countryId, inputs: { sinceTurn: i.turn }, result: { ended: 1 },
      note: `${gone === '' ? 'not accepted in time' : gone}: ${i.status === 1 ? 'invitation' : 'request'}, ${i.leaderId} and ${i.countryId}`,
      sets: gone === '' ? waitSets(state, i.leaderId, i.countryId) : [{ address: `world.invitations.${key}`, value: 0 }] });
  }
}

/** A country's orders, an empty order included, or null = it has none; null for all until players and the AI exist. */
export type AllianceOrdersOf = (countryId: string) => AllianceOrder | null;

/** Stage 6, first: every change of membership. Nothing is logged without alliances or orders. */
export function allianceStage(state: GameState, ordersOf: AllianceOrdersOf = () => null): AllianceResult[] {
  checkAllianceSettings(state.settings);
  const out: AllianceResult[] = [];
  const own = new Map<string, AllianceOrder>();
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.set(c.data.id, o);
  }
  const over = Object.entries(state.allianceWaits).filter(([, until]) => until <= state.turn);
  if (over.length > 0) calculate(state, { rule: 'allianceWaitEnd', section: '25', subject: 'world', inputs: {}, result: { ended: over.length }, sets: over.map(([key]) => ({ address: `world.allianceWaits.${key}`, value: 0 })) });
  for (const [id, o] of own) if (o.leave === true) out.push(act(state, id, 'leave'));
  for (const [id, o] of own) if (o.dissolve === true) out.push(act(state, id, 'dissolve'));
  for (const what of ['expel', 'refuse'] as const) for (const [id, o] of own) for (const w of o[what] ?? []) out.push(act(state, id, what, w));
  const accepts: { id: string; w: string; turn: number }[] = [];
  for (const [id, o] of own) for (const w of o.accept ?? []) accepts.push({ id, w, turn: answerable(state, id, w)?.turn ?? state.turn });
  accepts.sort((a, b) => a.turn - b.turn);
  for (const { id, w } of accepts) out.push(act(state, id, 'accept', w));
  for (const what of ['invite', 'ask'] as const) for (const [id, o] of own) for (const w of o[what] ?? []) out.push(act(state, id, what, w));
  out.push(...answerAlone(state, own));
  endings(state);
  return out;
}
