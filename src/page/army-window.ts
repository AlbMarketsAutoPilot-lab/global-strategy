// The small window that opens with a click on an army (Phase 12 steps 5b and 5d): all seven forces, on the attack
// and at home, soldiers, supplies, what morale is made of, and military levels.
import { armyColours, starsOf } from './armies.ts';
import type { PositionView } from './messages.ts';
import { heading, percent, plain, short, signed, table, words } from './text.ts';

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
  const away = a.attacking;
  const { weariness, supplies } = a.parts;
  const parts: [string, number | null][] = [['happiness', a.parts.happiness], ['victory', a.parts.victory], ['war weariness', weariness], ['missing supplies', supplies], ['science', a.parts.science]];
  const made = parts.flatMap(([k, n]) => (n === null || Math.abs(n) < 0.0005 ? [] : [`${k} ${signed(n, percent(n))}`])).join(', ');
  if (weariness === null) note.textContent += ' Its war weariness and its supplies are not known, so its real morale can be lower.';
  const needs = id === me ? p?.player?.attackNeeds : null;
  const forces = table([
    ...(away === null ? [] : [['', 'Attacking', 'At home'] as [string, string, string]]),
    ...Object.entries(a.forces).map(([k, n]): [string, string, string?] => (away === null ? [words(k), plain(n)] : [words(k), plain(away[k as keyof typeof away]), plain(n - away[k as keyof typeof away])])),
  ]);
  box.replaceChildren(bar, forces, table([
    ['Soldiers', plain(a.soldiers)], ['Morale', percent(a.morale)], ...(made === '' ? [] : [['Made of', `100%, ${made}`] as [string, string]]),
    ...(needs ? [['Oil for a full attack', short(needs.oil)], ['Oil in stock', short(needs.oilInStock)], ['Extra food for it', short(needs.food)]] as [string, string][] : []),
    ['Science: land, air, sea, space', [a.levels.land, a.levels.air, a.levels.sea, a.levels.space].join(', ')], ['Stars', `${starsOf(a, w.bySea)} of 5`],
  ]), note);
  return true;
}
