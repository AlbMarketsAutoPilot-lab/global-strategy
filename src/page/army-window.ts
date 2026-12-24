// The small window that opens with a click on an army (Phase 12 step 5b): all seven forces, soldiers, morale and military levels.
import { armyColours, starsOf } from './armies.ts';
import type { PositionView } from './messages.ts';
import { heading, percent, plain, table, words } from './text.ts';

/** Draws the window of this country's army, or hides it; false = there is nothing to show. */
export function drawArmyWindow(box: HTMLElement, id: string | null, p: PositionView | null, nameOf: (id: string) => string, close: () => void): boolean {
  const w = id === null ? undefined : p?.wars.find((x) => x.attacker === id || x.defender === id);
  box.hidden = w === undefined;
  if (w === undefined || id === null) return false;
  const a = w.attacker === id ? w.armies.attacker : w.armies.defender;
  const me = p?.player?.id;
  const title = heading(`Army of ${nameOf(id)}`);
  title.style.color = (me === w.attacker || me === w.defender ? id === me : id === w.defender) ? armyColours.own : armyColours.enemy;
  const x = document.createElement('button');
  x.textContent = '×';
  x.setAttribute('aria-label', 'Close');
  x.onclick = close;
  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.append(title, x);
  const note = document.createElement('p');
  note.className = 'hint';
  if (a === null) {
    note.textContent = 'Not known: you need a valid spy report on this country.';
    box.replaceChildren(bar, note);
    return true;
  }
  note.textContent = a.reportTurn === null ? 'Numbers of now.' : `From the spy report of turn ${a.reportTurn}, before that year's battle.`;
  if (!w.bySea) note.textContent += ' Ships do not fight in this war on land.';
  box.replaceChildren(bar, table([
    ...Object.entries(a.forces).map(([k, n]): [string, string] => [words(k), plain(n)]),
    ['Soldiers', plain(a.soldiers)], ['Morale', percent(a.morale)],
    ['Science: land, air, sea, space', [a.levels.land, a.levels.air, a.levels.sea, a.levels.space].join(', ')], ['Stars', `${starsOf(a, w.bySea)} of 5`],
  ]), note);
  return true;
}
