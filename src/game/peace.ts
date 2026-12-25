// Peace and tribute (Phase 12 step 4, sections 11 and 48; owner, 23 December 2026). Terms of a tribute in peace-terms.ts.
// Stage 6, after the sanctions and before new wars and this year's battles (peaceStage): one side offers peace, the other accepts or
// refuses. So a peace agreed now stops this year's battle, and the two may trade again in stage 8.
// Stage 2, after the loans and before the upkeep (tributeStage): tributes are paid, and a peace without tribute gets a year older.
// In every peace all waves go back; the dead and the lost power stay lost.
// The offers (step 5c; owner, 24 December 2026), each with or without tribute:
// - the side on foreign land offers its withdrawal: "you pay tribute" or "without conditions";
// - the other side, and at the border both, offer to end the war: "I pay tribute" or "without conditions".
// The rule (step 5c-2; owner, 24 December 2026): one side proposes, the other must answer yes or no; no = the war goes on. An offer names
// who pays, so it stays as it was made when the front moves. Not in the concept:
// - an answer comes the next turn, and before anything new is offered; no answer counts as no. A country without its own orders answers at
//   once (automaticAnswer: how the computer decides until the AI exists, no rule of peace);
// - one open offer per war: if both sides offer in the same year, the attacked country's offer counts;
// - after every peace neither may attack the other for settings.war.peace.turns turns, or until the tribute is paid or broken.
// - only the two of the war itself offer and answer; the country that helps the attacked one has no say, pays nothing and gets nothing, and goes home with
//   the peace (endHelp, step 9; owner, 25 December 2026).
//   So has the ally beside the attacker, which stays until the war is over (endSupport, step 9c).
// Countries without their own orders never offer peace. A war that ends with a fallen capital is in wars.ts.
import type { GameState, Peace, War } from './state.ts';
import { calculate } from './calclog.ts';
import { peaceBetween, tributeMoves, tributePlan, tributeRule } from './peace-terms.ts';
import { countryOf } from './trade.ts';
import { atWar, frontsOf, helperOf, landHolder, sidesOf, supporterOf, warBetween, warKey, offerIn, offerNumber, offerOf, ownWavesLost, wavesLost, type PeaceOffer } from './war-terms.ts';

/** One country's orders of a turn; other countries by id. */
export interface PeaceOrder {
  /** Says no; no answer is a no too. */
  refuse?: readonly string[];
  accept?: readonly string[];
  /** With tribute the side on foreign land asks the other to pay it, everybody else offers to pay it; otherwise nobody pays. */
  offer?: readonly { to: string; tribute: boolean }[];
}

/** What happened to one part of an order, or the answer of a country without orders. */
export interface PeaceResult {
  countryId: string;
  what: 'refuse' | 'accept' | 'offer';
  with: string;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

function checkPeaceSettings(state: GameState): void {
  const { tributeFromWaves } = state.settings.war;
  const { turns, tributeShare, breaksAfter } = state.settings.war.peace;
  for (const [k, v] of [['tributeFromWaves', tributeFromWaves], ['peace.turns', turns], ['peace.breaksAfter', breaksAfter]] as const) {
    if (!(Number.isSafeInteger(v) && v >= 1)) throw new Error(`war.${k} must be a whole number, 1 or more: ${v}`);
  }
  if (!(tributeShare >= 0 && tributeShare <= 1)) throw new Error(`war.peace.tributeShare must be from 0 to 1: ${tributeShare}`);
}

/** The changes that take the war plan from countries that have no other war than this one. */
const noPlan = (state: GameState, war: War, ids: readonly string[]): { address: string; value: number }[] =>
  ids.filter((id) => countryOf(state, id)?.warPlan !== 0 && frontsOf(state, id).every((f) => f.war === war)).map((id) => ({ address: `${id}.warPlan`, value: 0 }));

/** The country that helps in this war goes home (step 9; owner, 25 December 2026): the war is over, or it goes on without it. One logged "helpEnds"
 *  calculation; nothing without a helper. `gone` = a country that is no country any more. */
export function endHelp(state: GameState, war: War, why: string, gone = ''): void {
  const { attacker } = war;
  const helper = helperOf(war);
  if (helper === '') return;
  const rest = truces(state, sidesOf(war)[0].map((x) => [x, helper]), gone);
  calculate(state, { rule: 'helpEnds', section: '23', subject: helper, inputs: { sinceTurn: war.sinceTurn, front: war.front }, result: { truce: rest.length > 0 ? state.settings.war.peace.turns : 0 }, note: `${helper} no longer helps ${war.defender} against ${attacker}: ${why}`,
    sets: [{ address: `world.wars.${warKey(war)}.helping`, value: 0 }, ...noPlan(state, war, [helper]), ...rest] });
}

/** The ally beside the attacker goes home (step 9c; owner, 25 December 2026): only when the war is over or it is no country any more. One logged "supportEnds"
 *  calculation; nothing without such an ally. */
export function endSupport(state: GameState, war: War, why: string, gone = ''): void {
  const supporter = supporterOf(war);
  if (supporter === '') return;
  const rest = truces(state, sidesOf(war)[1].map((x) => [supporter, x]), gone);
  calculate(state, { rule: 'supportEnds', section: '48', subject: supporter, inputs: { sinceTurn: war.sinceTurn, front: war.front }, result: { truce: rest.length > 0 ? state.settings.war.peace.turns : 0 }, note: `${supporter} no longer fights beside ${war.attacker} against ${war.defender}: ${why}`,
    sets: [{ address: `world.wars.${warKey(war)}.supporting`, value: 0 }, ...noPlan(state, war, [supporter]), ...rest] });
}

/** After a common war none of these pairs may attack each other for settings.war.peace.turns turns, unless they have a war of their own or a peace already. */
function truces(state: GameState, pairs: [string, string][], gone: string): { address: string; value: number }[] {
  return pairs.filter(([x, y]) => x !== gone && y !== gone && warBetween(state, x, y) === null && peaceBetween(state, x, y) === null).map(([first, second]) => {
    state.peaces[`${first}|${second}`] = { first, second, tribute: 0, sinceTurn: state.turn, left: 0, missed: 0 }; // 0 until the calculation starts it
    return { address: `world.peaces.${first}|${second}`, value: state.settings.war.peace.turns };
  });
}

/** Ends a war: all waves go back, and the peace begins. One logged "peace" calculation. `payer` = who pays tribute, or null. */
export function makePeace(state: GameState, war: War, payer: string | null, subject: string, why: string): number {
  const [a, d] = [war.attacker, war.defender];
  endHelp(state, war, 'the war is over');
  endSupport(state, war, 'the war is over');
  const [first, second] = payer === d ? [d, a] : [a, d];
  const { turns } = state.settings.war.peace;
  const key = `${first}|${second}`;
  state.peaces[key] = { first, second, tribute: payer === null ? 0 : 1, sinceTurn: state.turn, left: 0, missed: 0 }; // 0 until the calculation starts it
  const address = `world.wars.${a}|${d}`;
  const back = (['front', 'winner', 'offer', 'attacked'] as const).filter((k) => war[k] !== 0).map((k) => ({ address: `${address}.${k}`, value: 0 }));
  const plans = noPlan(state, war, [a, d]);
  return calculate(state, { rule: 'peace', section: '48', subject, inputs: { sinceTurn: war.sinceTurn, front: war.front, wavesLost: wavesLost(war.front), attacked: war.attacked }, result: { tribute: payer === null ? 0 : 1, turns },
    note: `${a} and ${d}: ${why}: ${payer === null ? 'nobody pays' : `${payer} pays tribute`}`, sets: [...back, { address, value: 0 }, ...plans, { address: `world.peaces.${key}`, value: turns }] }).id;
}

/** Why this part of an order must be refused, or ''. */
export function peaceRefusal(state: GameState, id: string, what: PeaceResult['what'], other: string): string {
  if (countryOf(state, other) === null) return `unknown country: ${String(other)}`;
  const w = warBetween(state, id, other);
  if (w === null) return atWar(state, id, other) ? 'only the attacker and the attacked country decide on peace, not their allies' : `there is no war with ${other}`;
  const offer = offerIn(w);
  if (what === 'offer') return offer === null ? '' : offer.by === id ? 'one offer a year' : `${other} has offered peace this year and needs an answer first`;
  return offer?.to === id ? '' : `${other} has not offered peace`;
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
  const e = calculate(state, { rule: 'peaceAnswer', section: '48', subject: id, inputs: { offer: w.offer }, result: { agreed: 0 }, note: `no to the peace that ${other} offered${why}`,
    sets: [{ address: `world.wars.${w.attacker}|${w.defender}.offer`, value: 0 }] });
  return { countryId: id, what, with: other, refusal, calcId: e.id };
}

/** How a country without its own orders answers. A tribute it would pay: yes from settings.war.tributeFromWaves lost waves on. Peace without
 *  tribute: yes, unless it holds as many waves of the other and is not yet weary of the war. A tribute it would get: yes. */
export function automaticAnswer(state: GameState, w: War, offer: PeaceOffer): boolean {
  const { tributeFromWaves, weariness } = state.settings.war;
  if (offer.payer === offer.to) return ownWavesLost(state, offer.to) >= tributeFromWaves;
  if (offer.payer !== null) return true;
  const winning = landHolder(w) === offer.to && wavesLost(w.front) >= tributeFromWaves;
  return !winning || (countryOf(state, offer.to)?.warYears ?? 0) >= weariness.slowYears;
}

/** A country's orders, an empty order included, or null = it has none; null for all until players and the AI exist. */
export type PeaceOrdersOf = (countryId: string) => PeaceOrder | null;

/** Stage 6, after the sanctions: answers to the offers of last turn, then new offers. Nothing is logged without wars or orders. */
export function peaceStage(state: GameState, ordersOf: PeaceOrdersOf = () => null): PeaceResult[] {
  checkPeaceSettings(state);
  const out: PeaceResult[] = [];
  const own = new Map<string, PeaceOrder>();
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.set(c.data.id, o);
  }
  const automatic = (w: War, offer: PeaceOffer): PeaceResult => answer(state, offer.to, automaticAnswer(state, w, offer) ? 'accept' : 'refuse', offer.by, ' (no own orders)');
  for (const what of ['refuse', 'accept'] as const) for (const [id, o] of own) for (const other of o[what] ?? []) out.push(answer(state, id, what, other));
  for (const w of Object.values(state.wars)) {
    const offer = offerIn(w);
    if (offer !== null) out.push(own.has(offer.to) ? answer(state, offer.to, 'refuse', offer.by, ': no answer is a no') : automatic(w, offer));
  }
  const attacked = new Set(Object.values(state.wars).map((w) => w.defender));
  for (const id of [...own.keys()].sort((x, y) => Number(attacked.has(y)) - Number(attacked.has(x)))) for (const { to, tribute } of own.get(id)?.offer ?? []) {
    const refusal = peaceRefusal(state, id, 'offer', to);
    if (refusal !== '') { out.push(refused(state, id, 'offer', to, refusal)); continue; }
    const w = warBetween(state, id, to) as War;
    const mine = offerOf(w, id, tribute);
    const e = calculate(state, { rule: 'peaceOffer', section: '48', subject: id, inputs: {}, result: { offer: offerNumber(mine, w.attacker), tribute: tribute ? 1 : 0 }, note: `offered to ${to}: ${mine.payer === null ? 'nobody pays' : `${mine.payer} pays tribute`}`,
      sets: [{ address: `world.wars.${w.attacker}|${w.defender}.offer`, value: offerNumber(mine, w.attacker) }] });
    out.push({ countryId: id, what: 'offer', with: to, refusal, calcId: e.id });
    if (!own.has(to)) out.push(automatic(w, mine));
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
