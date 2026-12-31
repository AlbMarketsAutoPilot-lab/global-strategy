// The test page (Phase 8b): the map, the "next turn" button and each country's numbers. It is not the real interface
// (Phase 15). The game itself runs in worker.ts.
import type { CountryView, FromGame, GameKind, KnownFingerprints, PositionView, ToGame } from './messages.ts';
import { landOf, ownerOf, setOwners } from './lands.ts';
import { showPopups } from './ministry.ts';
import { answered,  clearOrders, drawOrders, drawOwn, drawTarget, orders } from './orders.ts';
import { drawRanking } from './ranking.ts';
import { mapBox, shapes } from './shapes.ts';
import { change, heading, percent, plain, short, signed, table, words } from './text.ts';
import type { Shown } from './armies.ts';
import { drawArmyWindow } from './army-window.ts';
import { playScene } from './scene.ts';
import { closeWidth, drawMarkers, drawOver, markersOf, waveColours } from './warmap.ts';

const el = <T extends Element = HTMLElement>(id: string): T => document.getElementById(id) as unknown as T;
const next = el<HTMLButtonElement>('next');
const restart = el<HTMLButtonElement>('restart');
const gameChoice = el<HTMLSelectElement>('game');
const colours = el<HTMLSelectElement>('colours');
const playerChoice = el<HTMLSelectElement>('player');
const countryChoice = el<HTMLSelectElement>('country');
const svg = el<SVGSVGElement>('map');
const tip = el('tip');

let now: PositionView | null = null;
/** The position one turn earlier, for the changes. */
let before: PositionView | null = null;
let selected = 'usa';
let withPlan = true;
const played = (): string | null => playerChoice.value || null;
let known: KnownFingerprints | null = null;
/** The first turn that differed from Node; 0 = none. */
let differed = 0;

const relation = (a: string, b: string): number => now?.relations[a < b ? `${a}|${b}` : `${b}|${a}`] ?? 0;

// ---- Map colours: each class starts at `from` ----

interface Scale { classes: { from: number; colour: string; label: string }[]; value(c: CountryView): number | null; text(n: number): string }
const none = '#d9d9d9';
const scales: Record<string, Scale> = {
  gdp: {
    classes: [
      { from: 0, colour: '#cce3fd', label: 'under 600' }, { from: 600, colour: '#9dc8f7', label: '600 to 800' }, { from: 800, colour: '#6aabf1', label: '800 to 1,000' },
      { from: 1000, colour: '#338ced', label: '1,000 to 1,200' }, { from: 1200, colour: '#1b64be', label: '1,200 to 1,600' }, { from: 1600, colour: '#0e3d7e', label: '1,600 or more' },
    ],
    value: (c) => (now?.played ? c.gdpPerPerson : null),
    text: (n) => plain(n),
  },
  happiness: {
    classes: [
      { from: -100, colour: '#b3261e', label: 'under −20' }, { from: -20, colour: '#ef9a95', label: '−20 to 0' }, { from: 0, colour: '#cce3fd', label: '0 to 5' },
      { from: 5, colour: '#9dc8f7', label: '5 to 10' }, { from: 10, colour: '#519ced', label: '10 to 15' }, { from: 15, colour: '#2370cd', label: '15 to 20' }, { from: 20, colour: '#0e3d7e', label: '20 or more' },
    ],
    value: (c) => (now?.played ? c.own?.happiness ?? c.report?.happiness ?? null : null),
    text: (n) => plain(n, 1),
  },
  relations: {
    classes: [
      { from: -100, colour: '#b3261e', label: 'under −20' }, { from: -20, colour: '#ef9a95', label: '−20 to 0' }, { from: 0, colour: '#cce3fd', label: 'above 0 to 10' },
      { from: 10, colour: '#84b9f3', label: '10 to 20' }, { from: 20, colour: '#2370cd', label: '20 to 50' }, { from: 50, colour: '#0e3d7e', label: '50 or more' },
    ],
    value: (c) => (c.id === selected ? null : relation(c.id, selected) || null),
    text: (n) => plain(n, 1),
  },
};
const noValue = (): string => (colours.value === 'relations' ? 'no relation' : now?.played && colours.value === 'happiness' && now.player ? 'not known without a spy report' : 'no turn played yet');

// ---- Map ----

const paths = new Map<string, SVGPathElement>();
for (const [id, d] of Object.entries(shapes)) {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  p.setAttribute('fill-rule', 'evenodd');
  p.setAttribute('fill', none);
  p.dataset.id = id;
  svg.append(p);
  paths.set(id, p);
}
/** A conquered country has no shape of its own any more: its land is part of its owner's. */
let landsNow = '';
function drawLands(p: PositionView): void {
  const owners = Object.fromEntries(Object.entries(p.conquered).map(([id, x]) => [id, x.by]));
  const key = JSON.stringify(owners);
  if (key === landsNow) return;
  landsNow = key;
  setOwners(owners);
  for (const [id, path] of paths) {
    if (ownerOf(id) !== id) { path.remove(); continue; }
    path.setAttribute('d', landOf(id));
    if (!path.isConnected) over.before(path);
  }
}
/** Capitals, waves and war signs; clicks go through it to the countries. */
const over = document.createElementNS('http://www.w3.org/2000/svg', 'g');
over.classList.add('over');
svg.append(over);
const shown = (): Shown => ({ x: view.x, y: view.y, w: view.w, h: heightOf(view.w), screen: svg.clientWidth });
const markers = (wars = now?.wars ?? []) => markersOf(wars, now?.player?.id ?? null, nameOf, shown());
const drawArmies = (): void => drawMarkers(over, markers(), view.w / Math.max(1, svg.clientWidth));
/** Ends the scene that is playing, if any. */
let endScene = (): void => {};
function drawWars(): void {
  endScene();
  drawOver(over, now?.wars ?? [], selected, shown());
  drawArmies();
}
let drawnWidth = 0;
svg.style.aspectRatio = `${mapBox[2]} / ${mapBox[3]}`;
let view = { x: mapBox[0], y: mapBox[1], w: mapBox[2] };
const heightOf = (w: number): number => (w * mapBox[3]) / mapBox[2];
function setView(x: number, y: number, w: number): void {
  const width = Math.min(mapBox[2], Math.max(100, w));
  view = {
    w: width,
    x: Math.min(mapBox[0] + mapBox[2] - width, Math.max(mapBox[0], x)),
    y: Math.min(mapBox[1] + mapBox[3] - heightOf(width), Math.max(mapBox[1], y)),
  };
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${heightOf(view.w)}`);
  if (view.w !== drawnWidth) { // lines, dots and signs keep their size on the screen
    drawnWidth = view.w;
    drawWars();
  } else if (now !== null && now.wars.length > 0) {
    endScene();
    drawArmies(); // they stay in the picture
  }
  svg.style.touchAction = width === mapBox[2] ? 'pan-y' : 'none'; // while the whole map shows, a finger on it still scrolls the page
}
setView(view.x, view.y, view.w);
window.addEventListener('resize', drawWars);
/** Zooms so that the map point under (px, py), shares of the picture, stays where it is. */
function zoom(factor: number, px = 0.5, py = 0.5): void {
  const w = Math.min(mapBox[2], Math.max(100, view.w / factor));
  setView(view.x + (view.w - w) * px, view.y + (heightOf(view.w) - heightOf(w)) * py, w);
}
el('in').onclick = () => zoom(1.8);
el('out').onclick = () => zoom(1 / 1.8);
svg.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = svg.getBoundingClientRect();
  zoom(Math.exp(-e.deltaY * 0.002), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
}, { passive: false });

// One finger or the mouse moves the map, two fingers zoom it; a press without moving chooses a country.
const fingers = new Map<number, { x: number; y: number }>();
let travelled = 0;
let playing = false;
svg.addEventListener('pointerdown', (e) => {
  skipped = playing;
  endScene();
  if (fingers.size === 0) travelled = 0;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
window.addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  const r = svg.getBoundingClientRect();
  const is = { x: e.clientX, y: e.clientY };
  travelled += Math.hypot(is.x - was.x, is.y - was.y);
  if (fingers.size === 1) {
    if (travelled > 6) setView(view.x - ((is.x - was.x) / r.width) * view.w, view.y - ((is.y - was.y) / r.height) * heightOf(view.w), view.w);
  } else {
    for (const [id, other] of fingers) {
      if (id === e.pointerId) continue;
      const far = Math.hypot(was.x - other.x, was.y - other.y);
      if (far > 0) zoom(Math.hypot(is.x - other.x, is.y - other.y) / far, (other.x - r.left) / r.width, (other.y - r.top) / r.height);
      break;
    }
  }
  fingers.set(e.pointerId, is);
});
for (const name of ['pointerup', 'pointercancel'] as const) window.addEventListener(name, (e) => { fingers.delete(e.pointerId); });
/** The army whose window is open: "<attacker>|<defender>#<country>". */
let army: string | null = null;
const drawArmy = (): void => { if (!drawArmyWindow(el('army'), army, now, nameOf, () => { army = null; drawArmy(); })) army = null; };
const armyAt = (e: Event): string | null => (e.target as Element).closest<SVGGElement>('[data-army]')?.dataset.army ?? null;
svg.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ' || armyAt(e) === null) return;
  e.preventDefault();
  army = armyAt(e);
  drawArmy();
});
let skipped = false; // this press ended a scene, so it chooses nothing
svg.addEventListener('click', (e) => {
  if (skipped) return;
  if (travelled <= 6 && armyAt(e) !== null) {
    army = armyAt(e);
    return drawArmy();
  }
  const id = (e.target as SVGElement).dataset.id;
  if (id && travelled <= 6) choose(id);
});
svg.addEventListener('pointermove', (e) => {
  const id = (e.target as SVGElement).dataset.id;
  const c = now?.countries.find((x) => x.id === id);
  tip.hidden = !c || e.pointerType !== 'mouse' || fingers.size > 0;
  if (!c || tip.hidden) return;
  const scale = scales[colours.value];
  const n = scale.value(c);
  tip.textContent = `${c.name}: ${c.id === selected && colours.value === 'relations' ? 'chosen' : n === null ? noValue() : scale.text(n)}`;
  tip.style.left = `${Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${e.clientY + 16}px`;
});
svg.addEventListener('pointerleave', () => { tip.hidden = true; });

/** Brings these countries onto the whole map picture. */
function showLand(ids: readonly string[]): void {
  const boxes = ids.map((id) => (paths.get(id) as SVGPathElement).getBBox());
  const [left, top] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
  const [right, bottom] = [Math.max(...boxes.map((b) => b.x + b.width)), Math.max(...boxes.map((b) => b.y + b.height))];
  const w = Math.min(closeWidth, 1.1 * Math.max(right - left, ((bottom - top) * mapBox[2]) / mapBox[3]));
  setView((left + right - w) / 2, (top + bottom - heightOf(w)) / 2, w);
  svg.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/** Chooses a country; from the list, a country too small to see is brought closer. */
function choose(id: string, fromList = false): void {
  selected = id;
  countryChoice.value = id;
  const p = paths.get(id) as SVGPathElement;
  over.before(p); // on top, so that its outline is whole
  if (fromList) {
    const b = p.getBBox();
    const size = Math.max(b.width, b.height);
    const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
    const outside = cx < view.x || cx > view.x + view.w || cy < view.y || cy > view.y + heightOf(view.w);
    if (size < view.w / 120) setView(cx - size * 10, cy - heightOf(size * 20) / 2, size * 20);
    if (size >= view.w / 120 && outside) setView(cx - view.w / 2, cy - heightOf(view.w) / 2, view.w);
  }
  draw();
}

// ---- Drawing ----

function drawWorld(p: PositionView): void {
  const w = p.world;
  const b = before?.world;
  const cells: [string, string, string][] = [
    ['Turns played', plain(p.played), ''],
    ['World GDP', p.played ? short(w.gdp) : '–', change(w.gdp, b?.gdp, 'percent')],
    ['Population', short(w.population), change(w.population, b?.population, 'percent')],
    ['Reserve', short(w.reserve), change(w.reserve, b?.reserve, 'percent')],
    ['Happiness, average', p.played ? plain(w.happiness, 1) : '–', p.played > 1 ? change(w.happiness, b?.happiness, 'points') : ''],
    ['Last turn took', p.played ? `${plain(p.ms / 1000, 2)} s` : '–', ''],
  ];
  el('world').replaceChildren(...cells.map(([name, value, changed]) => {
    const div = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = name;
    const dd = document.createElement('dd');
    dd.textContent = value;
    const small = document.createElement('small');
    small.textContent = changed || '\u00a0';
    dd.append(small);
    div.append(dt, dd);
    return div;
  }));
}

function drawCheck(p: PositionView): void {
  const list = known ? (withPlan ? known.withPlan : known.withoutOrders) : null;
  if (p.comparable && list && differed === 0 && p.played >= 1 && p.played <= list.length && list[p.played - 1] !== p.fingerprint) differed = p.played;
  const line = el('check');
  line.className = differed > 0 ? 'bad' : '';
  if (!p.comparable) {
    line.className = '';
    line.textContent = gameChoice.value === 'armies' ? 'Not compared with the tests: every country has an army in this game.' : gameChoice.value === 'loans' ? 'Not compared with the tests: random loans, also for your country, and random borrowers lose their money.' : 'No longer compared with the tests: you have given orders.';
  } else if (!list) line.textContent = 'Same game as the tests: cannot be checked, the known values did not load.';
  else if (differed > 0) line.textContent = `✗ Different from the tests since turn ${differed}.`;
  else if (p.played === 0) line.textContent = `Every turn up to ${list.length} is compared with the tests.`;
  else line.textContent = `✓ Same game as the tests: ${Math.min(p.played, list.length)} of ${Math.min(p.played, list.length)} turns match${p.played > list.length ? ' (later turns are not compared)' : ''}.`;
}

function drawMap(p: PositionView): void {
  const scale = scales[colours.value];
  for (const c of p.countries) {
    const path = paths.get(c.id) as SVGPathElement;
    const n = scale.value(c);
    let colour = none;
    if (n !== null) for (const k of scale.classes) if (n >= k.from) colour = k.colour;
    path.setAttribute('fill', colour);
    path.classList.toggle('selected', c.id === selected);
  }
  el('legend').replaceChildren(...[...scale.classes, { colour: none, label: noValue() },
    ...(p.wars.length > 0 ? [{ colour: waveColours.held, label: 'at war: held' }, { colour: waveColours.taken, label: 'ground taken' }, { colour: waveColours.lost, label: 'wave lost' }] : [])].map((k) => {
    const s = document.createElement('span');
    const i = document.createElement('i');
    i.style.background = k.colour;
    s.append(i, k.label);
    return s;
  }));
}

/** Also of the countries that are conquered now. */
const allNames = new Map<string, string>();
function nameOf(id: string): string { return allNames.get(id) ?? id; }
const names = (ids: readonly string[]): string => ids.map(nameOf).join(', ');

/** Its wars and what ties it to others: public for everyone. */
function drawKnown(c: CountryView): HTMLElement[] {
  const out: HTMLElement[] = [];
  const { wars, peaces, alliances, protector, vassals, tradeAgreements, sanctions, sanctionedBy } = c.known;
  for (const w of wars) {
    const show = document.createElement('button');
    show.textContent = 'Show the war on the map';
    show.onclick = () => showLand([c.id, w.with]);
    out.push(heading(`War with ${nameOf(w.with)}`), table([
      ['Declared by', `${nameOf(w.declaredBy)}, turn ${w.sinceTurn}`],
      ['Lost by this country', `${percent(w.ownLost)}, ${Math.floor(4 * w.ownLost + 1e-9)} of 4 waves`],
      ...(w.helper === '' ? [] : [['Helped by its ally', `${nameOf(w.declaredBy === w.with ? c.id : w.with)}: ${nameOf(w.helper)}`] as [string, string]]),
      ...(w.supporter === '' ? [] : [['Attacks with its ally', `${nameOf(w.declaredBy)}: ${nameOf(w.supporter)}`] as [string, string]]),
      [`Lost by ${nameOf(w.with)}`, `${percent(w.enemyLost)}, ${Math.floor(4 * w.enemyLost + 1e-9)} of 4 waves`],
    ]), show);
  }
  const ties: [string, string][] = [
    ...c.known.helps.map((x): [string, string] => [`${x.attacks ? 'Attacks with' : 'Helps'} ${nameOf(x.country)}`, `against ${nameOf(x.against)}, since turn ${x.sinceTurn}`]),
    ...peaces.map((x): [string, string] => [`Peace with ${nameOf(x.with)}`, `${x.left} turns left, ${x.payer === null ? 'no tribute' : `${nameOf(x.payer)} pays tribute`}`]),
    ...(protector === '' ? [] : [['Protected by', nameOf(protector)] as [string, string]]),
    ...(vassals.length === 0 ? [] : [['Protects', vassals.map(nameOf).join(', ')] as [string, string]]),
    ...alliances.map((x): [string, string] => [`${words(x.type)} alliance`, nameOf(x.with)]),
  ];
  if (c.known.defeatYears > 0) ties.push(['Lost a war that it declared', `less morale, ${plain(c.known.defeatYears)} more years`]);
  if (c.known.embargo > 0) ties.push(['Used atomic bombs', `nobody trades with it, ${plain(c.known.embargo)} more years`]);
  if (c.known.uraniumBan) ties.push(['No foreign uranium', 'for ever, because of atomic bombs']);
  for (const [what, ids] of [['Trade agreements', tradeAgreements], ['Sanctions', sanctions], ['Sanctioned by', sanctionedBy]] as const) if (ids.length > 0) ties.push([what, names(ids)]);
  if (ties.length > 0) out.push(heading('Agreements'), table(ties));
  const taken = Object.entries(now?.conquered ?? {}).filter(([, x]) => x.by === c.id);
  if (taken.length > 0 && now?.player?.id !== c.id) out.push(heading('Conquered countries'), table(taken.map(([id, x]): [string, string] => [nameOf(id), `${x.byWar ? 'since' : 'after missed loan payments, since'} turn ${x.turn}`])));
  return out;
}

/** What the player sees now by its own satellites or by those of a country that shares. */
function drawSeen(c: CountryView): HTMLElement[] {
  if (c.seen === null) return [];
  const { exact, forces, satellites, atomicBombs } = c.seen;
  const all = Object.entries({ ...forces, milSatellites: satellites, atomicBombs }).filter(([, n]) => n > 0).map(([k, n]): [string, string] => [words(k), `${exact ? '' : 'about '}${plain(n)}`]);
  return [heading(c.seen.by === now?.player?.id ? 'Seen by our satellites now' : `Seen by the satellites of ${nameOf(c.seen.by)} now`), table(all.length > 0 ? all : [['Forces', 'none']])];
}

/** What the player's spies found. */
function drawReport(c: CountryView): HTMLElement[] {
  const r = c.report;
  if (r === null) return [];
  const above = (all: Record<string, number>): [string, string][] => Object.entries(all).filter(([, n]) => n > 0).map(([k, n]) => [words(k), plain(n)]);
  return [heading(r.by === now?.player?.id && c.known.protector === r.by ? 'Our vassal now' : r.by !== now?.player?.id ? `Report of the spies of our vassal ${nameOf(r.by)}, turn ${r.turn}` : `Spy report of turn ${r.turn}`), table([
    ['Happiness', plain(r.happiness, 1)], ['National income', short(r.nationalIncome)], ['Reserve', short(r.money)], ['Debt', short(r.debt)],
    ['Defence share', percent(r.departmentShares.defence)], ...above(r.forces), ...above({ milSatellites: r.satellites, atomicBombs: r.atomicBombs, bombsStarted: r.bombsStarted }), ...(r.retaliation > 0 ? [['Bombs that answer a strike', plain(r.retaliation)] satisfies [string, string]] : []), ['Soldiers', short(r.soldiers)],
    ['War plan', r.warPlan === null ? 'at peace' : words(r.warPlan)],
  ]), ...(above(r.levels).length > 0 ? [heading('Science in the report'), table(above(r.levels))] : [])];
}

function drawCountry(p: PositionView): void {
  const c = p.countries.find((x) => x.id === selected) as CountryView;
  const b = before?.countries.find((x) => x.id === selected);
  const seen = p.played > 0;
  // The numbers of a turn are 0 before turn 1, so turn 1 has nothing to compare them with.
  const turnBefore = p.played > 1 ? b : undefined;
  const h = document.createElement('h2');
  h.textContent = c.name;
  const parts: HTMLElement[] = [h];
  if (p.player) parts.push(...(p.player.id === selected ? drawOwn(p.player, nameOf, p.played) : drawTarget(p.player, selected, nameOf)));
  const own = c.own;
  const was = turnBefore?.own;
  parts.push(...drawKnown(c), heading(own ? 'Numbers' : 'Public numbers'), table([
    ['Population', short(c.population), change(c.population, b?.population, 'percent')],
    ['GDP', seen ? short(c.gdp) : '–', change(c.gdp, turnBefore?.gdp, 'percent')],
    ['GDP per person', seen ? plain(c.gdpPerPerson) : '–', change(c.gdpPerPerson, turnBefore?.gdpPerPerson, 'percent')],
    ...(own ? [
      ['Reserve', short(own.reserve), change(own.reserve, was?.reserve, 'percent')],
      ['Happiness', seen ? plain(own.happiness, 1) : '–', change(own.happiness, was?.happiness, 'points')],
      ['Unemployment', seen ? percent(own.unemployment) : '–', change(own.unemployment, was?.unemployment, 'share')],
      ['Food missing', seen ? percent(own.foodMissing) : '–', change(own.foodMissing, was?.foodMissing, 'share')],
      ['Services per person', seen ? plain(own.servicesPerPerson) : '–', change(own.servicesPerPerson, was?.servicesPerPerson, 'percent')],
      ['Science levels, sum', plain(own.science), change(own.science, b?.own?.science, 'points')],
    ] as [string, string, string][] : []),
    ['Quality of life', `${signed(c.qualityOfLife - 1, percent(c.qualityOfLife - 1))} output`, ''],
    ['Immigration', c.known.bordersClosed ? 'closed' : 'open doors', ''],
    ['Tax rate', percent(c.taxRate), ''],
    ['Government', words(c.system), ''],
  ]), ...drawSeen(c), ...drawReport(c));
  const friends = p.countries.filter((x) => x.id !== selected && relation(x.id, selected) !== 0).sort((x, y) => Math.abs(relation(y.id, selected)) - Math.abs(relation(x.id, selected))).slice(0, 5);
  if (friends.length > 0) parts.push(heading('Strongest relations'), table(friends.map((x) => [x.name, plain(relation(x.id, selected), 1)])));
  if (seen && own) parts.push(heading('Output by sector'), table(Object.entries(own.output).sort((x, y) => y[1] - x[1]).map(([k, n]) => [words(k), short(n), change(n, was?.output[k as keyof typeof own.output], 'percent')])));
  if (own && own.levels.length > 0) parts.push(heading('Science'), table(own.levels.map((l) => [words(l.name), `level ${l.level}`])));
  el('details').replaceChildren(...parts);
}

function draw(): void {
  if (!now) return;
  drawWorld(now);
  drawMap(now);
  drawWars();
  drawArmy();
  drawCountry(now);
  drawOrders(now.player, nameOf, draw);
  drawRanking(el('ranking'), now, before, selected, nameOf, (id) => choose(id, true));
  checkAnswer();
}

/** "Next turn" waits for a yes or no to a proposal of peace. */
function checkAnswer(): void {
  if (now === null || busy) return;
  const ready = answered(now.player);
  next.disabled = !ready;
  next.textContent = ready ? 'Next turn' : 'Answer first';
}

/** After a turn on the big map: the armies move to the new front. */
function startScene(): void {
  if (now === null || before === null || now.played !== before.played + 1 || view.w > closeWidth || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const old = before.wars;
  const moved = now.wars.filter((w) => w.battle !== null && old.some((o) => o.attacker === w.attacker && o.defender === w.defender));
  if (moved.length === 0) return;
  // The numbers of now, at the front of a turn ago.
  const from = now.wars.map((w) => ({ ...w, front: old.find((o) => o.attacker === w.attacker && o.defender === w.defender)?.front ?? w.front }));
  playing = true;
  const stop = playScene(over, from, now.wars, markers(from), markers(), selected, view.w / Math.max(1, svg.clientWidth), () => endScene());
  endScene = () => {
    endScene = () => {};
    playing = false;
    stop();
    drawWars();
  };
}

// ---- The game ----

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let busy = true;
function ask(m: ToGame): void {
  busy = true;
  next.disabled = restart.disabled = gameChoice.disabled = playerChoice.disabled = true;
  next.textContent = m.type === 'play' ? 'Playing…' : 'Loading…';
  worker.postMessage(m);
}
function start(): void {
  const game = gameChoice.value as GameKind;
  withPlan = game !== 'none';
  if (!withPlan) playerChoice.value = '';
  clearOrders();
  now = before = null;
  differed = 0;
  ask({ type: 'start', game, player: played() });
}
function problem(text: string): void {
  el('check').className = 'bad';
  el('check').textContent = `The game stopped: ${text}`;
  next.textContent = 'Stopped';
  restart.disabled = gameChoice.disabled = false;
}
worker.onmessage = (e: MessageEvent<FromGame>) => {
  const m = e.data;
  if (m.type === 'problem') return problem(m.text);
  // Choosing another country to play is no new turn.
  before = m.played === 0 || m.player?.id !== now?.player?.id ? null : now;
  now = m;
  clearOrders();
  for (const c of m.countries) allNames.set(c.id, c.name);
  drawLands(m);
  if (countryChoice.options.length !== m.countries.length) {
    const sorted = [...m.countries].sort((a, b) => a.name.localeCompare(b.name, 'en'));
    countryChoice.replaceChildren(...sorted.map((c) => new Option(c.name, c.id)));
    playerChoice.replaceChildren(playerChoice.options[0], ...sorted.map((c) => new Option(c.name, c.id)));
    playerChoice.value = m.player?.id ?? '';
    choose(ownerOf(selected));
  }
  busy = false;
  draw();
  startScene();
  const { lost } = m;
  const text = lost === null ? '' : lost.byWar ? `${nameOf(lost.id)} was conquered by ${nameOf(lost.by)} in turn ${lost.turn}.`
    : `${nameOf(lost.id)} missed too many loan payments in a row and became part of ${nameOf(lost.by)} in turn ${lost.turn}.`;
  el('lost').hidden = lost === null;
  el('lost').textContent = `You have lost: ${text} You can go on watching, or start a new game.`;
  showPopups(m.player, nameOf, () => { if (m.player) choose(m.player.id, true); }, lost?.turn === m.played ? [lost.byWar ? 'Your capital has fallen.' : 'Your country could not pay its loan.', text] : null);
  drawCheck(m);
  checkAnswer();
  restart.disabled = gameChoice.disabled = false;
  playerChoice.disabled = !withPlan || lost !== null;
};
worker.onerror = (e) => problem(e.message || 'the game could not be loaded');
next.onclick = () => ask({ type: 'play', orders: orders() });
restart.onclick = start;
gameChoice.onchange = start;
playerChoice.onchange = () => {
  if (playerChoice.value) choose(playerChoice.value, true);
  ask({ type: 'player', player: played() });
};
colours.onchange = draw;
countryChoice.onchange = () => choose(countryChoice.value, true);

try {
  const answer = await fetch('fingerprints.json');
  if (answer.ok) known = await answer.json() as KnownFingerprints;
} catch { /* the page says that it cannot compare */ }
start();
