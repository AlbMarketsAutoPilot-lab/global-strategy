// "Will you attack Austria with me?" (Phase 12 step 9c, section 48; owner, 25 December 2026). Stage 6, after the offers of peace and before new wars.
// - A country with a Military alliance must ask its ally before it declares a war, and wait for the answer (waitsForAlly in question-terms.ts). A country
//   without its own orders answers at once, any other the next year; no answer is a no. So war can be declared from the year after the answer on.
// - Yes: when the war is declared, the ally fights in it to the end (joinAttack in wars.ts). It counts until then, as long as the Military alliance lasts.
// - No: the Military alliance ends at once; those of other types go on. The country may then attack alone.
// - An ally with a peace or an alliance with the target is not asked, and nothing happens to the alliance.
// Not in the concept: only a war that the country could declare itself now can be asked about; one question at a time, and a new one takes the place of a
// yes for another war; a yes ends when it can no longer count (the alliance is over, the two countries are at war or at peace, the ally and the
// target became friends, or one of the three is no country any more).
// Without its own orders a country never asks, and says yes if its relation with the one that asks is better than with the target (until the AI exists).
// Step 10 (owner, 25 December 2026): a protector may ask one of its vassals in the same way when no military ally must be asked. A vassal may say no and
// nothing happens; the protector can also attack without asking. It must only wait for an answer once it has asked.
// The question is secret; spies of the target can find it (knowledge.ts).
import { allyOf } from './alliance-terms.ts';
import { end as endAlliance } from './alliances.ts';
import { calculate } from './calclog.ts';
import { pairKey } from './diplomacy.ts';
import { peaceBetween } from './peace-terms.ts';
import { allyToAsk, friends, hasYes, questionKey, questionOf, toVassal } from './question-terms.ts';
import { protectorOf } from './vassal-terms.ts';
import { relation } from './relations.ts';
import type { GameState, WarQuestion } from './state.ts';
import { countryOf } from './trade.ts';
import { warBetween } from './war-terms.ts';
import { warRefusal } from './wars.ts';

/** One country's orders of a turn. */
export interface QuestionOrder {
  /** Asks its military ally to attack this country together, or the vassal named in `vassal`. */
  ask?: string;
  vassal?: string;
  /** Answers the question of its military ally or protector: true = yes. */
  answer?: boolean;
}

export interface QuestionResult {
  countryId: string;
  what: 'ask' | 'yes' | 'no';
  /** The country to attack. */
  target: string;
  refusal: string;
  calcId: number;
}

const address = (q: WarQuestion): string => `world.warQuestions.${questionKey(q)}`;

/** Why a country cannot ask its ally, or this vassal, about an attack on `target` now, or ''. */
export function askRefusal(state: GameState, id: string, target: string, vassal?: string): string {
  const problem = warRefusal(state, id, target);
  if (problem !== '') return problem;
  if (vassal !== undefined) {
    if (protectorOf(state, vassal) !== id) return `${String(vassal)} is not its vassal`;
    const first = allyToAsk(state, id, target);
    if (first !== null) return `its military ally ${first} must be asked`;
    if (vassal === target || friends(state, vassal, target)) return `${vassal} is a friend of ${target}: it is not asked`;
    return hasYes(state, id, vassal, target) ? `${vassal} has already said yes` : '';
  }
  const military = allyOf(state, id, 'military');
  if (military === null) return 'it has no military ally';
  const ally = allyToAsk(state, id, target);
  if (ally === null) return `${military} is a friend of ${target}: it is not asked`;
  return hasYes(state, id, ally, target) ? `${ally} has already said yes` : '';
}

/** Whether the two are still those who can ask each other: military allies, or protector and vassal. */
const linked = (state: GameState, q: WarQuestion): boolean => allyOf(state, q.asker, 'military') === q.ally || toVassal(state, q);

/** Why a question no longer counts, or ''. */
function overBecause(state: GameState, q: WarQuestion): string {
  for (const id of [q.asker, q.ally, q.target]) if (countryOf(state, id) === null) return `${id} is no country any more`;
  if (!linked(state, q)) return 'their link is over';
  if (warBetween(state, q.asker, q.target) !== null || peaceBetween(state, q.asker, q.target) !== null) return `${q.asker} and ${q.target} are at war or at peace`;
  return friends(state, q.ally, q.target) ? `${q.ally} is now a friend of ${q.target}` : '';
}

function answer(state: GameState, q: WarQuestion, yes: boolean, why: string): QuestionResult {
  q.answeredTurn = state.turn;
  const e = calculate(state, { rule: 'warAnswer', section: '48', subject: q.ally, inputs: { withAsker: relation(state, q.ally, q.asker), withTarget: relation(state, q.ally, q.target) }, result: { yes: yes ? 1 : 0 },
    note: `${q.asker} asked to attack ${q.target} together: ${yes ? 'yes' : 'no'}${why}`, sets: [{ address: address(q), value: yes ? 2 : 3 }] });
  if (!yes && !toVassal(state, q)) endAlliance(state, pairKey(q.asker, q.ally), `${q.ally} does not fight with ${q.asker}`);
  return { countryId: q.ally, what: yes ? 'yes' : 'no', target: q.target, refusal: '', calcId: e.id };
}

/** A country's orders, an empty order included, or null = it has none; null for all until players and the AI exist. */
export type QuestionOrdersOf = (countryId: string) => QuestionOrder | null;

/** Stage 6: what no longer counts, the answers to last year's questions, new questions. Nothing is logged without a question or an order. */
export function questionStage(state: GameState, ordersOf: QuestionOrdersOf = () => null): QuestionResult[] {
  const out: QuestionResult[] = [];
  const own = new Map<string, QuestionOrder>();
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.set(c.data.id, o);
  }
  const drop = (q: WarQuestion, why: string): void => void calculate(state, { rule: 'warQuestionEnds', section: '48', subject: q.asker, inputs: { before: q.status }, result: { status: 0 }, note: `${q.asker} and ${q.ally} against ${q.target}: ${why}`, sets: [{ address: address(q), value: 0 }] });
  // Two allies can ask each other in the same year; after a no of one of them no alliance is left for the other question.
  const settle = (q: WarQuestion, yes: boolean, why: string): void => { if (linked(state, q)) out.push(answer(state, q, yes, why)); else drop(q, 'their link is over'); };
  for (const q of Object.values(state.warQuestions)) {
    const why = q.status === 3 ? 'it was answered with no' : overBecause(state, q);
    if (why !== '') drop(q, why);
  }
  const answered = new Set<string>();
  for (const q of Object.values(state.warQuestions)) {
    if (q.status !== 1) continue;
    const said = own.get(q.ally)?.answer;
    if (said !== undefined) answered.add(q.ally);
    settle(q, said === true, said === undefined ? ': no answer is a no' : '');
  }
  const refused = (id: string, what: QuestionResult['what'], target: string, refusal: string): void => {
    const e = calculate(state, { rule: what === 'ask' ? 'warQuestion' : 'warAnswer', section: '48', subject: id, inputs: {}, result: { refused: 1 }, note: `refused: ${refusal}` });
    out.push({ countryId: id, what, target, refusal, calcId: e.id });
  };
  const asked: WarQuestion[] = [];
  for (const [id, o] of own) {
    if (o.answer !== undefined && !answered.has(id)) refused(id, o.answer ? 'yes' : 'no', '', 'nobody has asked');
    if (o.ask === undefined) continue;
    const refusal = askRefusal(state, id, o.ask, o.vassal);
    if (refusal !== '') { refused(id, 'ask', String(o.ask), refusal); continue; }
    const q: WarQuestion = { asker: id, ally: o.vassal ?? (allyToAsk(state, id, o.ask) as string), target: o.ask, askedTurn: state.turn, answeredTurn: 0, status: 0 }; // 0 until the calculation opens it
    const e = calculate(state, { rule: 'warQuestion', section: '48', subject: id, inputs: { relation: relation(state, id, q.ally) }, result: { refused: 0 }, note: `asked ${q.ally} to attack ${q.target} together`, sets: [{ address: put(state, q), value: 1 }] });
    out.push({ countryId: id, what: 'ask', target: q.target, refusal, calcId: e.id });
    asked.push(q);
  }
  for (const q of asked) if (!own.has(q.ally)) settle(q, relation(state, q.ally, q.asker) > relation(state, q.ally, q.target), ' (no own orders)');
  return out;
}

/** Puts a new question in the place of an older yes. */
function put(state: GameState, q: WarQuestion): string {
  const old = questionOf(state, q.asker); // to the same country or, with vassals, to another one
  if (old !== null) calculate(state, { rule: 'warQuestionEnds', section: '48', subject: q.asker, inputs: { before: old.status }, result: { status: 0 }, note: `${q.asker} and ${q.ally} against ${old.target}: ${q.asker} now asks about ${q.target}`, sets: [{ address: address(old), value: 0 }] });
  state.warQuestions[questionKey(q)] = q;
  return address(q);
}
