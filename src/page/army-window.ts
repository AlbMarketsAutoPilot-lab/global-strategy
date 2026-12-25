// The small window that opens with a click on an army (Phase 12 steps 5b and 5d): all seven forces, on the attack
// and at home, satellites (step 5e), soldiers, supplies, what morale is made of, and military levels.
import { satelliteBoost } from '../game/satellite-terms.ts';
import { settings } from '../game/settings.ts';
import { armyColours, onOwnSide, starsOf } from './armies.ts';
import type { ArmyView, PlayerView, PositionView } from './messages.ts';
import { heading, percent, plain, short, signed, table, words } from './text.ts';

/** What the window shows of one army; `p` only when it is the own one. */
function armyParts(a: ArmyView | null, bySea: boolean, p: PlayerView | null): HTMLElement[] {
  const note = document.createElement('p');
  note.className = 'hint';
  if (a === null) {
    note.textContent = 'Not known: you need a valid spy report on this country, or satellites.';
    return [note];
  }
  const partner = a.sight === 'exact' && a.levels === null && a.satellites === 0;
  const seen = a.sight === null ? '' : `Forces and satellites: seen by ${partner ? 'our own troops beside them, or by satellites,' : 'satellites'} now${a.sight === 'rounded' ? ', rounded' : ''}.`;
  const report = a.reportTurn === null ? '' : `${a.sight === null ? 'From' : 'The rest is from'} the spy report of turn ${a.reportTurn}, before that year's battle.`;
  note.textContent = [seen, report].filter((t) => t !== '').join(' ') || 'Numbers of now.';
  if (a.share < 1) note.textContent += ` Only the forces at this front: ${p === null ? 'probably ' : ''}${percent(a.share)} of its army.`;
  if (a.levels === null) note.textContent += ' Soldiers, morale, science and the war plan need a spy report.';
  if (!bySea) note.textContent += ' Ships do not fight in this war on land.';
  const away = a.attacking;
  const moraleOf = a.parts;
  const parts: [string, number | null][] = moraleOf === null ? [] : [['happiness', moraleOf.happiness], ['victory', moraleOf.victory], ['war weariness', moraleOf.weariness], ['missing supplies', moraleOf.supplies], ['a lost war', moraleOf.defeat], ['science', moraleOf.science]];
  const made = parts.flatMap(([k, n]) => (n === null || Math.abs(n) < 0.0005 ? [] : [`${k} ${signed(n, percent(n))}`])).join(', ');
  if (moraleOf?.weariness === null) note.textContent += ' Its war weariness and its supplies are not known, so its real morale can be lower.';
  const needs = p?.attackNeeds;
  const forces = table([
    ...(away === null ? [] : [['', 'Attacking', 'At home'] as [string, string, string]]),
    ...Object.entries(a.forces).map(([k, n]): [string, string, string?] => (away === null ? [words(k), plain(n)] : [words(k), plain(away[k as keyof typeof away]), plain(n - away[k as keyof typeof away])])),
  ]);
  const { levels } = a;
  return [forces, table([
    ['Military satellites', plain(a.satellites)], ...(a.satellites > 0 && a.sight !== 'rounded' ? [['Strength by satellites', `+${plain((satelliteBoost(a.satellites, settings) - 1) * 100)}%`] as [string, string]] : []),
    ...(a.soldiers === null || a.morale === null ? [] : [['Soldiers', plain(a.soldiers)], ['Morale', percent(a.morale)]] as [string, string][]), ...(made === '' ? [] : [['Made of', `100%, ${made}`] as [string, string]]),
    ...(needs ? [['Oil for a full attack', short(needs.oil)], ['Oil in stock', short(needs.oilInStock)], ['Extra food for it', short(needs.food)]] as [string, string][] : []),
    ...(levels === null ? [] : [['Science: land, air, sea, space', [levels.land, levels.air, levels.sea, levels.space].join(', ')], ['Stars', `${starsOf(a, bySea)} of 5`]] as [string, string][]),
  ]), note];
}

/** Draws the window of one side of a war, or hides it; false = there is nothing to show. `key` = "<attacker>|<defender>#<country>" (armies.ts). */
export function drawArmyWindow(box: HTMLElement, key: string | null, p: PositionView | null, nameOf: (id: string) => string, close: () => void): boolean {
  const [war, id] = (key ?? '#').split('#');
  const w = p?.wars.find((x) => `${x.attacker}|${x.defender}` === war);
  box.hidden = w === undefined;
  if (w === undefined) return false;
  const me = p?.player?.id;
  const title = heading(`Army of ${nameOf(id)}`);
  title.style.color = onOwnSide(w, id, me ?? null) ? armyColours.own : armyColours.enemy;
  const x = document.createElement('button');
  x.textContent = '×';
  x.setAttribute('aria-label', 'Close');
  x.onclick = close;
  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.append(title, x);
  const own = (who: string): PlayerView | null => (who === me ? p?.player ?? null : null);
  box.replaceChildren(bar, ...armyParts(id === w.attacker ? w.armies.attacker : w.armies.defender, w.bySea, own(id)),
    ...(id === w.attacker && w.supporter !== '' ? [heading(`Troops of ${nameOf(w.supporter)}, who attacks with it`), ...armyParts(w.armies.supporter, w.bySea, own(w.supporter))] : []),
    ...(id === w.defender && w.helper !== '' ? [heading(`Troops of ${nameOf(w.helper)}, who helps`), ...armyParts(w.armies.helper, w.bySea, own(w.helper))] : []));
  return true;
}
