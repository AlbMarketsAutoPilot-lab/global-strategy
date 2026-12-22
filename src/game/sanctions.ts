// Sanctions (Phase 8 step 5, sections 17 and 22; owner, 22 December 2026). An alliance, through its leader, sanctions a country or
// another alliance. While that lasts there is no trade at all between the members and the target: resources, metals for science,
// food and deals (trade.ts). Their relations take settings.sanctions.relationPenalty (relations.ts). Members must obey.
// A sanction belongs to the alliance, not to its leader. Who is hit follows from today's members, so a country that joins or leaves
// is bound or free at once. Here, first in stage 6, so a change counts for this turn's diplomacy, trade and relations.
// Inside an alliance all diplomacy is the alliance's (owner, 22 December 2026): a sanction against a member is one against its whole
// alliance, and a country under a sanction that joins an alliance brings the sanction with it, for as long as it is a member.
// Not in the concept:
// - in this order: endings by rule, lifted sanctions, new sanctions;
// - several sanctions on the same two countries count as one;
// - a sanction ends by itself when one of the alliances is gone or the target country joins the alliance that sanctions it;
// - no cost, no shortest length, no wait before the next one;
// - agreed deals pause and tie up no surplus; open offers, trade agreements and proposals end; default diplomacy money goes elsewhere.
// Phase 9 must change memberships before this stage. Without alliances every order is refused, so real games have no sanctions yet.
import type { GameState, Sanction } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { pairKey } from './diplomacy.ts';
import { allied, countryOf } from './trade.ts';

export interface SanctionTarget {
  against: 'country' | 'alliance';
  /** The id of the country or of the alliance. */
  id: string;
}

/** One country's orders of a turn. */
export interface SanctionOrder {
  lift?: readonly SanctionTarget[];
  impose?: readonly SanctionTarget[];
}

/** What happened to one part of an order. */
export interface SanctionResult {
  countryId: string;
  what: 'lift' | 'impose';
  target: SanctionTarget;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

const keyOf = (allianceId: string, t: SanctionTarget): string => `${allianceId}|${t.against}:${t.id}`;
const named = (t: SanctionTarget): string => (t.against === 'alliance' ? `the alliance ${t.id}` : String(t.id));
/** Whether a sanction is aimed at this country or its alliance. */
function isTarget(state: GameState, x: Pick<Sanction, 'against' | 'target'>, c: CountryState): boolean {
  if (x.against === 'alliance') return c.allianceId === x.target;
  return c.data.id === x.target || (c.allianceId !== null && c.allianceId === countryOf(state, x.target)?.allianceId);
}

/** Whether a sanction stops all trade between these two countries now. Never between allies. */
export function blocked(state: GameState, a: CountryState, b: CountryState): boolean {
  if (allied(a, b)) return false;
  for (const key in state.sanctions) {
    const x = state.sanctions[key];
    if ((a.allianceId === x.allianceId && isTarget(state, x, b)) || (b.allianceId === x.allianceId && isTarget(state, x, a))) return true;
  }
  return false;
}

/** The pairs of countries that a sanction hits now, by pairKey. */
export function blockedPairs(state: GameState): Set<string> {
  const out = new Set<string>();
  if (Object.keys(state.sanctions).length === 0) return out;
  const all = state.countries;
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) if (blocked(state, all[i], all[j])) out.add(pairKey(all[i].data.id, all[j].data.id));
  }
  return out;
}

/** Whether a sanction is ordered by this country's alliance or aimed at the country or its alliance, for the yearly report. */
export function concerns(state: GameState, key: string, c: CountryState): boolean {
  const [by, aim] = key.split('|');
  const [against, target] = aim.split(':');
  return by === c.allianceId || isTarget(state, { against: against as Sanction['against'], target }, c);
}

/** What an order is really aimed at: the whole alliance if the country is a member of one, unless the country brought a sanction of
 *  its own along. */
function aimOf(state: GameState, own: string, t: SanctionTarget): SanctionTarget {
  if (t.against !== 'country' || state.sanctions[keyOf(own, t)] !== undefined) return t;
  const theirs = countryOf(state, t.id)?.allianceId ?? null;
  return theirs === null || theirs === own ? t : { against: 'alliance', id: theirs };
}

/** Why this part of an order must be refused, or ''. */
export function sanctionRefusal(state: GameState, id: string, what: 'lift' | 'impose', t: SanctionTarget): string {
  const own = (countryOf(state, id) as CountryState).allianceId;
  if (own === null) return 'only an alliance can sanction, and this country is in none';
  if (!state.alliances.some((a) => a.id === own && a.leaderId === id)) return 'only the leader of the alliance decides on sanctions';
  if (t.against !== 'country' && t.against !== 'alliance') return `a sanction is against a country or an alliance: ${String(t.against)}`;
  const there = state.sanctions[keyOf(own, aimOf(state, own, t))] !== undefined;
  if (what === 'lift') return there ? '' : 'there is no such sanction to lift';
  if (t.against === 'alliance') {
    if (!state.alliances.some((a) => a.id === t.id)) return `unknown alliance: ${String(t.id)}`;
    if (t.id === own) return 'an alliance cannot sanction itself';
  } else {
    const target = countryOf(state, t.id);
    if (target === null) return `unknown country: ${String(t.id)}`;
    if (target.allianceId === own) return 'an alliance cannot sanction its own member';
  }
  return there ? 'it is already under this sanction' : '';
}

/** Carries out or refuses one part of an order: one logged "sanction" calculation. */
function act(state: GameState, id: string, what: 'lift' | 'impose', t: SanctionTarget): SanctionResult {
  const refusal = sanctionRefusal(state, id, what, t);
  if (refusal !== '') {
    const e = calculate(state, { rule: 'sanction', section: '17', subject: id, inputs: {}, result: { refused: 1 }, note: `refused: ${what} a sanction, ${named(t)}: ${refusal}` });
    return { countryId: id, what, target: t, refusal, calcId: e.id };
  }
  const allianceId = (countryOf(state, id) as CountryState).allianceId as string;
  const aim = aimOf(state, allianceId, t);
  const key = keyOf(allianceId, aim);
  const status = what === 'impose' ? 1 : 0;
  if (what === 'impose') state.sanctions[key] = { allianceId, against: aim.against, target: aim.id, sinceTurn: state.turn, status: 0 }; // 0 until the calculation starts it
  const e = calculate(state, { rule: 'sanction', section: '17', subject: id, inputs: { sinceTurn: state.sanctions[key].sinceTurn }, result: { status, refused: 0 },
    note: `${what === 'impose' ? 'started' : 'lifted'}: sanction of the alliance ${allianceId} against ${named(aim)}${aim === t ? '' : `, because of its member ${t.id}`}`, sets: [{ address: `world.sanctions.${key}`, value: status }] });
  return { countryId: id, what, target: t, refusal: '', calcId: e.id };
}

/** Why a sanction is over by rule, or ''. */
function overBecause(state: GameState, x: Sanction): string {
  if (!state.alliances.some((a) => a.id === x.allianceId)) return 'the alliance that sanctions is gone';
  if (x.against === 'alliance') return state.alliances.some((a) => a.id === x.target) ? '' : 'the sanctioned alliance is gone';
  return (countryOf(state, x.target) as CountryState).allianceId === x.allianceId ? 'the country has joined the alliance' : '';
}

/** A country's orders, or null = it has none; null for all until players and the AI exist. */
export type SanctionOrdersOf = (countryId: string) => SanctionOrder | null;

/** Stage 6, first: endings, lifted and new sanctions. Nothing is logged without sanctions or orders. */
export function sanctionStage(state: GameState, ordersOf: SanctionOrdersOf = () => null): SanctionResult[] {
  const out: SanctionResult[] = [];
  for (const [key, x] of Object.entries(state.sanctions)) {
    const why = overBecause(state, x);
    if (why === '') continue;
    calculate(state, { rule: 'sanctionEnd', section: '17', subject: 'world', inputs: { sinceTurn: x.sinceTurn }, result: { ended: 1 },
      note: `${why}: sanction of the alliance ${x.allianceId} against ${named({ against: x.against, id: x.target })}`, sets: [{ address: `world.sanctions.${key}`, value: 0 }] });
  }
  const own: [string, SanctionOrder][] = [];
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.push([c.data.id, o]);
  }
  for (const [id, o] of own) for (const t of o.lift ?? []) out.push(act(state, id, 'lift', t));
  for (const [id, o] of own) for (const t of o.impose ?? []) out.push(act(state, id, 'impose', t));
  return out;
}
