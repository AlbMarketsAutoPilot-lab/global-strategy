// The minister's questions before an order that is hard to take back (owner, 25 December 2026; section 48): atomic bombs, with what a first use costs, and a war on a country
// whose land would go to somebody else (step 9b); then "are you still sure?".
// Nothing is ordered without a yes. An answer to a strike has no price and is not asked about.
import type { PlayerView } from './messages.ts';
import { plain } from './text.ts';

/** Who else is touched by a strike (step 9): the countries that fight beside the target, and those that help us because we were attacked. */
export interface Others { partners: readonly string[]; helpers: readonly string[] }
const noOthers: Others = { partners: [], helpers: [] };

/** One question of the minister. */
interface Question { title: string; intro: string; price: string[]; after: string; question: string }

/** What the minister says; every number comes from the settings of the game. */
export function bombWarning(a: Pick<PlayerView['atomic'], 'survival' | 'penalty'>, enemy: string, others: Others = noOthers): Question {
  const p = a.penalty;
  const title = `Minister of Defence: atomic bombs on ${enemy}`;
  const question = 'Are you still sure you want to use atomic bombs?';
  const back = [`If ${enemy} has atomic bombs, it can strike back in the same year.`, ...others.partners.map((x) => `${x} fights beside ${enemy} and can strike back too.`)];
  if (a.survival) return { title, intro: 'Only our capital is left. This year we may use atomic bombs to survive, without any penalty.', price: back, after: '', question };
  return {
    title, question,
    intro: 'If we strike first, this is the price:',
    price: [
      `Nobody trades with us for ${plain(p.sanctionTurns)} years, not even our old allies. We could run short of food.`,
      'We never get foreign uranium again.',
      `All our alliances end.${others.helpers.length > 0 ? ` ${others.helpers.join(' and ')} no longer ${others.helpers.length > 1 ? 'help' : 'helps'} us in this war.` : ''}`,
      'Nobody protects us any more, and we protect nobody.',
      `Our relations with every country fall by up to ${plain(p.relation)} points, for ${plain(p.relationTurns)} years.`,
      `Our happiness falls by ${plain(p.happiness)} points for ${plain(p.happinessTurns)} years. Expect revolts and a large fall of our economy.`,
      'We can never win the game by diplomacy or by culture.',
      ...back,
    ],
    after: `Only an answer costs nothing: set how many of our bombs answer a strike by ${enemy}.`,
  };
}

/** What he says before an attack on a country that has an older war: `first`, its enemy there, would get all of it. */
export function attackWarning(d: PlayerView['defeat'], target: string, first: string): Question {
  return {
    title: `Minister of Defence: war on ${target}`, question: 'Are you still sure you want to declare this war?',
    intro: `${target} is already at war with ${first}. If we attack too:`,
    price: [
      `${first} gets the whole country when the capital falls, however much land we hold. We get nothing.`,
      `Only a tribute would make us a winner. Without it we count as the loser: ${Math.round(100 * d.morale)}% less morale for ${plain(d.lasts)} years.`,
      `If our army has attacked and we lose, ${target} can learn from us in the military sciences.`,
    ],
    after: '',
  };
}

/** Asks in the minister's window. `yes` runs only after a yes; `closed` runs after every answer, also when the window is only closed. */
function ask(w: Question, no: string, sure: string, yes: () => void, closed: () => void): void {
  const d = document.getElementById('minister') as HTMLDialogElement;
  const make = (tag: string, text: string): HTMLElement => { const el = document.createElement(tag); el.textContent = text; return el; };
  const list = document.createElement('ul');
  list.append(...w.price.map((line) => make('li', line)));
  const press = (text: string, run: () => void): HTMLElement => { const b = make('button', text); b.onclick = () => { run(); d.close(); }; return b; };
  const buttons = document.createElement('div');
  buttons.className = 'do';
  buttons.append(press(no, () => {}), press(sure, yes)); // the first one has the focus
  d.replaceChildren(make('h2', w.title), make('p', w.intro), list, ...(w.after === '' ? [] : [make('p', w.after)]), make('strong', w.question), buttons);
  d.onclose = closed;
  d.showModal();
}

export const askBombs = (a: PlayerView['atomic'], enemy: string, yes: () => void, closed: () => void, others: Others = noOthers): void =>
  ask(bombWarning(a, enemy, others), 'No, cancel the order', 'Yes, use them', yes, closed);
export const askAttack = (d: PlayerView['defeat'], target: string, first: string, yes: () => void, closed: () => void): void =>
  ask(attackWarning(d, target, first), 'No, cancel the order', 'Yes, declare war', yes, closed);
