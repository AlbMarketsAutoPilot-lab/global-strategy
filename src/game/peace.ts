// Peace and tribute (Phase 12 step 4, sections 11 and 48; owner, 23 December 2026). Terms of a tribute in peace-terms.ts.
// Stage 6, after the sanctions and before new wars and this year's battles (peaceStage): one side offers peace, the other accepts or
// refuses. So a peace agreed now stops this year's battle, and the two may trade again in stage 8.
// Stage 2, after the loans and before the upkeep (tributeStage): tributes are paid, and a peace without tribute gets a year older.
// In every peace all waves go back; the dead and the lost power stay lost.
// The offers (step 5c; owner, 24 December 2026), each with or without tribute:
// - the side on foreign land offers its withdrawal: "you pay tribute" or "without conditions";
// - the other side, and at the border both, offer to end the war: "I pay tribute" or "without conditions".
// Not in the concept:
// - in this order: refusals, acceptances, offers, the answers of countries without their own orders, offers of last turn that nobody
//   answered. One open offer per war;
// - countries without their own orders accept every peace, but pay a tribute that is asked of them only after settings.war.tributeFromWaves lost
//   waves; before that they refuse;
// - two offers that meet end the war if each side would take the other's; if they differ, nobody pays. If one side asks for tribute
//   and the other wants no conditions, the newer offer stays; in the same turn the one without conditions;
// - an offer that no longer fits the front ends after the battle (wars.ts);
// - after every peace neither may attack the other for settings.war.peace.turns turns, or until the tribute is paid or broken.
// Countries without their own orders never offer peace. A war that ends with a fallen capital is in wars.ts.
import type { GameState, Peace, War } from './state.ts';
import { calculate } from './calclog.ts';
import { tributeMoves, tributePlan, tributeRule } from './peace-terms.ts';
import { countryOf } from './trade.ts';
import { isDemand, offerIn, offerNumber, offerOf, ownWavesLost, wavesLost, type PeaceOffer } from './war-terms.ts';

/** One country's orders of a turn; other countries by id. */
export interface PeaceOrder {
  refuse?: readonly string[];
  accept?: readonly string[];
  /** With tribute the side on foreign land asks the other to pay it, everybody else offers to pay it; otherwise nobody pays. */
  offer?: readonly { to: string; tribute: boolean }[];
}

/** What happened to one part of an order, or the answer of a country without orders. An offer that met the other's offer is an "accept". */
export interface PeaceResult {
  countryId: string;
  what: 'refuse' | 'accept' | 'offer';
  with: string;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

const warBetween = (state: GameState, a: string, b: string): War | null => state.wars[`${a}|${b}`] ?? state.wars[`${b}|${a}`] ?? null;

function checkPeaceSettings(state: GameState): void {
  const { tributeFromWaves } = state.settings.war;
  const { turns, tributeShare, breaksAfter } = state.settings.war.peace;
  for (const [k, v] of [['tributeFromWaves', tributeFromWaves], ['peace.turns', turns], ['peace.breaksAfter', breaksAfter]] as const) {
    if (!(Number.isSafeInteger(v) && v >= 1)) throw new Error(`war.${k} must be a whole number, 1 or more: ${v}`);
  }
  if (!(tributeShare >= 0 && tributeShare <= 1)) throw new Error(`war.peace.tributeShare must be from 0 to 1: ${tributeShare}`);
}

/** Ends a war: all waves go back, and the peace begins. One logged "peace" calculation. `payer` = who pays tribute, or null. */
export function makePeace(state: GameState, war: War, payer: string | null, subject: string, why: string): number {
  const [a, d] = [war.attacker, war.defender];
  const [first, second] = payer === d ? [d, a] : [a, d];
  const { turns } = state.settings.war.peace;
  const key = `${first}|${second}`;
  state.peaces[key] = { first, second, tribute: payer === null ? 0 : 1, sinceTurn: state.turn, left: 0, missed: 0 }; // 0 until the calculation starts it
  const address = `world.wars.${a}|${d}`;
  const back = (['front', 'winner', 'offer'] as const).filter((k) => war[k] !== 0).map((k) => ({ address: `${address}.${k}`, value: 0 }));
  const plans = [a, d].filter((id) => countryOf(state, id)?.warPlan !== 0).map((id) => ({ address: `${id}.warPlan`, value: 0 }));
  return calculate(state, { rule: 'peace', section: '48', subject, inputs: { sinceTurn: war.sinceTurn, front: war.front, wavesLost: wavesLost(war.front) }, result: { tribute: payer === null ? 0 : 1, turns },
    note: `${a} and ${d}: ${why}: ${payer === null ? 'nobody pays' : `${payer} pays tribute`}`, sets: [...back, { address, value: 0 }, ...plans, { address: `world.peaces.${key}`, value: turns }] }).id;
}

/** Why this part of an order must be refused, or ''. */
export function peaceRefusal(state: GameState, id: string, what: PeaceResult['what'], other: string): string {
  if (countryOf(state, other) === null) return `unknown country: ${String(other)}`;
  const w = warBetween(state, id, other);
  if (w === null) return `there is no war with ${other}`;
  return what === 'offer' || offerIn(w)?.to === id ? '' : `${other} has not offered peace`;
}

function refused(state: GameState, id: string, what: PeaceResult['what'], other: string, refusal: string): PeaceResult {
  const e = calculate(state, { rule: 'peaceOrder', section: '48', subject: id, inputs: {}, result: { refused: 1 }, note: `refused: ${what} peace, ${String(other)}: ${refusal}` });
  return { countryId: id, what, with: other, refusal, calcId: e.id };
}

/** Accepts or refuses the other's open offer. */
function answer(state: GameState, id: string, what: 'refuse' | 'accept', other: string, why = ''): PeaceResult {
  const refusal = peaceRefusal(state, id, what, other);
  if (refusal !== '') return refused(state, id, what, other, refusal);
  const w = warBetween(state, id, other) as War;
  if (what === 'accept') return { countryId: id, what, with: other, refusal, calcId: makePeace(state, w, offerIn(w)?.payer ?? null, id, `${id} accepted the peace that ${other} offered${why}`) };
  const e = calculate(state, { rule: 'peaceAnswer', section: '48', subject: id, inputs: { offer: w.offer }, result: { agreed: 0 }, note: `not accepted: the peace that ${other} offered`,
    sets: [{ address: `world.wars.${w.attacker}|${w.defender}.offer`, value: 0 }] });
  return { countryId: id, what, with: other, refusal, calcId: e.id };
}

/** Whether one of these two offers of the two sides asks for a tribute that the other does not give. */
const conflict = (a: PeaceOffer, b: PeaceOffer): boolean => a.payer !== b.payer && (isDemand(a) || isDemand(b));

/** A country's orders, an empty order included, or null = it has none and answers by the rule above; null for all until players and the AI
 *  exist. */
export type PeaceOrdersOf = (countryId: string) => PeaceOrder | null;

/** Stage 6, after the sanctions: answers and offers of peace. Nothing is logged without wars or orders. */
export function peaceStage(state: GameState, ordersOf: PeaceOrdersOf = () => null): PeaceResult[] {
  checkPeaceSettings(state);
  const out: PeaceResult[] = [];
  const own = new Map<string, PeaceOrder>();
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.set(c.data.id, o);
  }
  for (const what of ['refuse', 'accept'] as const) for (const [id, o] of own) for (const w of o[what] ?? []) out.push(answer(state, id, what, w));
  const fresh = new Set<War>();
  for (const [id, o] of own) for (const { to, tribute } of o.offer ?? []) {
    const refusal = peaceRefusal(state, id, 'offer', to);
    if (refusal !== '') { out.push(refused(state, id, 'offer', to, refusal)); continue; }
    const w = warBetween(state, id, to) as War;
    const mine = offerOf(w, id, tribute);
    const theirs = offerIn(w);
    if (theirs?.to === id) {
      if (!conflict(mine, theirs)) { out.push({ countryId: id, what: 'accept', with: to, refusal, calcId: makePeace(state, w, mine.payer === theirs.payer ? mine.payer : null, id, 'both offered peace') }); continue; }
      if (isDemand(mine) && fresh.has(w)) { out.push(refused(state, id, 'offer', to, `${to} offered peace without conditions in the same year`)); continue; }
    }
    const offer = offerNumber(mine, w.attacker);
    fresh.add(w);
    const e = calculate(state, { rule: 'peaceOffer', section: '48', subject: id, inputs: { before: w.offer }, result: { offer, tribute: tribute ? 1 : 0 }, note: `offered to ${to}: ${mine.payer === null ? 'nobody pays' : `${mine.payer} pays tribute`}`,
      sets: [{ address: `world.wars.${w.attacker}|${w.defender}.offer`, value: offer }] });
    out.push({ countryId: id, what: 'offer', with: to, refusal, calcId: e.id });
  }
  for (const w of Object.values(state.wars)) {
    const offer = offerIn(w);
    if (offer === null) continue;
    if (!own.has(offer.to)) {
      const accepts = !isDemand(offer) || ownWavesLost(state, offer.to) >= state.settings.war.tributeFromWaves;
      out.push(answer(state, offer.to, accepts ? 'accept' : 'refuse', offer.by, ' (no own orders)'));
    }
    else if (!fresh.has(w)) calculate(state, { rule: 'peaceLapse', section: '48', subject: offer.by, inputs: { offer: w.offer }, result: { lapsed: 1 }, note: `${offer.to} did not answer the offer of peace`,
      sets: [{ address: `world.wars.${w.attacker}|${w.defender}.offer`, value: 0 }] });
  }
  return out;
}

/** Stage 2, after the loans and before the upkeep: every tribute, out of the money the country has now, so that tribute received in the
 *  same part does not count and the order of the countries does not matter; then the years of peace without tribute. One logged "tribute"
 *  calculation per payer (calclog.ts sets the years), one "truce" per peace without tribute. */
export function tributeStage(state: GameState): void {
  const peaces = Object.values(state.peaces);
  if (peaces.length === 0) return;
  checkPeaceSettings(state);
  const payers = new Set(peaces.filter((p) => p.tribute === 1).map((p) => p.first));
  const has = new Map(state.countries.map((c) => [c.data.id, c.money]));
  const { breaksAfter } = state.settings.war.peace;
  for (const c of state.countries) {
    const id = c.data.id;
    if (!payers.has(id)) continue;
    const money = has.get(id) as number;
    const plan = tributePlan(state, c, money);
    const result: Record<string, number> = { due: plan[0].due };
    const words: string[] = [];
    for (const p of plan) {
      const to = p.peace.second;
      const full = p.paid === p.due && p.due > 0;
      result[`paid.${to}`] = p.paid;
      result[`full.${to}`] = full ? 1 : 0;
      const n = p.peace.missed + 1;
      words.push(full ? `${to}: ${p.left === 0 ? 'the last payment' : `${p.left} more to pay`}`
        : n < breaksAfter ? `${to}: warning ${n} of ${breaksAfter}: after ${breaksAfter} missed tributes in a row the peace ends` : `${to}: ${n} missed tributes in a row: the peace is over`);
    }
    calculate(state, { rule: tributeRule, section: '48', subject: id, inputs: { nationalIncome: c.nationalIncome, money }, result, note: words.join('; '), moves: tributeMoves(plan) });
  }
  for (const p of peaces as Peace[]) {
    if (p.tribute === 1) continue;
    calculate(state, { rule: 'truce', section: '48', subject: 'world', inputs: { before: p.left }, result: { left: p.left - 1 }, note: `${p.first} and ${p.second}`, sets: [{ address: `world.peaces.${p.first}|${p.second}`, value: p.left - 1 }] });
  }
}
