// The question to a military ally before an attack (Phase 12 step 9c, section 48; owner, 25 December 2026): what can be read without changing anything.
// war-questions.ts asks and answers, wars.ts needs the answer before a war can be declared.
import { allianceBetween, allyOf } from './alliance-terms.ts';
import { peaceBetween } from './peace-terms.ts';
import type { GameState, WarQuestion } from './state.ts';
import { protectorOf, restsAfter, vassalageBetween } from './vassal-terms.ts';
import { helperOf, supporterOf } from './war-terms.ts';

export const questionKey = (q: Pick<WarQuestion, 'asker' | 'ally'>): string => `${q.asker}|${q.ally}`;

/** The question of this country, open or answered, or null. It never has more than one. */
export const questionOf = (state: GameState, asker: string): WarQuestion | null => Object.values(state.warQuestions).find((q) => q.asker === asker) ?? null;

/** Whether these two fight side by side in a war now, also when their alliance is over. */
export const sideBySide = (state: GameState, a: string, b: string): boolean => Object.values(state.wars).some((w) =>
  [[w.defender, helperOf(w)], [w.attacker, supporterOf(w)]].some((side) => side.includes(a) && side.includes(b)));

/** Whether a country cannot attack another because they are friends: an alliance, a peace, a vassalage that lasts or has just ended, or the same side in a war. */
export const friends = (state: GameState, a: string, b: string): boolean => allianceBetween(state, a, b) !== null || vassalageBetween(state, a, b) !== null || restsAfter(state, a, b) || peaceBetween(state, a, b) !== null || sideBySide(state, a, b);

/** The military ally that must be asked before an attack on `target`, or null: it has none, or that ally is a friend of the target. */
export function allyToAsk(state: GameState, asker: string, target: string): string | null {
  const ally = allyOf(state, asker, 'military');
  return ally === null || ally === target || friends(state, ally, target) ? null : ally;
}

/** Whether this question went to a vassal of the asker (step 10). It is a wish: the attack is possible without it, and a no costs nothing. */
export const toVassal = (state: GameState, q: Pick<WarQuestion, 'asker' | 'ally'>): boolean => protectorOf(state, q.ally) === q.asker;

/** The vassal that has said yes to this attack and may fight in it, or null. Only for a country without a military ally to ask (allyToAsk). */
export function vassalWithYes(state: GameState, asker: string, target: string): string | null {
  const q = questionOf(state, asker);
  return q !== null && toVassal(state, q) && hasYes(state, asker, q.ally, target) && !friends(state, q.ally, target) ? q.ally : null;
}

/** Whether the ally has said yes to this attack. */
export const hasYes = (state: GameState, asker: string, ally: string, target: string): boolean => {
  const q = state.warQuestions[`${asker}|${ally}`];
  return q !== undefined && q.status === 2 && q.target === target;
};

/** Why a country cannot declare war on `target` yet: it does not know whether its military ally fights with it; or ''. */
export function waitsForAlly(state: GameState, id: string, target: string): string {
  const q = questionOf(state, id);
  if (q !== null && toVassal(state, q)) {
    if (q.target === target && q.status === 1) return `it must wait for the answer of its vassal ${q.ally}`;
    if (q.target === target && q.status === 2 && q.answeredTurn === state.turn) return `the answer of ${q.ally} came only this year: war can be declared from next year on`;
  } else if (q !== null && q.answeredTurn === state.turn && (q.target === target || q.status === 3)) return `the answer of ${q.ally} came only this year: war can be declared from next year on`;
  const ally = allyToAsk(state, id, target);
  if (ally === null || hasYes(state, id, ally, target)) return '';
  return q !== null && q.status === 1 && q.target === target ? `it must wait for the answer of its military ally ${ally}` : `it must first ask its military ally ${ally}`;
}
