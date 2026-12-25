// The minister's question before atomic bombs are ordered (owner, 25 December 2026; section 48): what a first use costs, then "are you still sure?".
// Nothing is ordered without a yes. An answer to a strike has no price and is not asked about.
import type { PlayerView } from './messages.ts';
import { plain } from './text.ts';

/** Who else is touched by a strike (step 9): the countries that fight beside the target, and those that help us because we were attacked. */
export interface Others { partners: readonly string[]; helpers: readonly string[] }
const noOthers: Others = { partners: [], helpers: [] };

/** What the minister says; every number comes from the settings of the game. */
export function bombWarning(a: Pick<PlayerView['atomic'], 'survival' | 'penalty'>, enemy: string, others: Others = noOthers): { title: string; intro: string; price: string[]; after: string; question: string } {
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
      `Our relations with every country fall by up to ${plain(p.relation)} points, for ${plain(p.relationTurns)} years.`,
      `Our happiness falls by ${plain(p.happiness)} points for ${plain(p.happinessTurns)} years. Expect revolts and a large fall of our economy.`,
      'We can never win the game by diplomacy or by culture.',
      ...back,
    ],
    after: `Only an answer costs nothing: set how many of our bombs answer a strike by ${enemy}.`,
  };
}

/** Asks in the minister's window. `yes` runs only after a yes; `closed` runs after every answer, also when the window is only closed. */
export function askBombs(a: PlayerView['atomic'], enemy: string, yes: () => void, closed: () => void, others: Others = noOthers): void {
  const d = document.getElementById('minister') as HTMLDialogElement;
  const w = bombWarning(a, enemy, others);
  const make = (tag: string, text: string): HTMLElement => { const el = document.createElement(tag); el.textContent = text; return el; };
  const list = document.createElement('ul');
  list.append(...w.price.map((line) => make('li', line)));
  const press = (text: string, run: () => void): HTMLElement => { const b = make('button', text); b.onclick = () => { run(); d.close(); }; return b; };
  const buttons = document.createElement('div');
  buttons.className = 'do';
  buttons.append(press('No, cancel the order', () => {}), press('Yes, use them', yes)); // the first one has the focus
  d.replaceChildren(make('h2', w.title), make('p', w.intro), list, ...(w.after === '' ? [] : [make('p', w.after)]), make('strong', w.question), buttons);
  d.onclose = closed;
  d.showModal();
}
