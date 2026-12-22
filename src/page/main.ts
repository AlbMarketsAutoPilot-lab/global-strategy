// The test page (Phase 8b): the map, the "next turn" button and each country's numbers. It is not the real interface
// (Phase 15). The game itself runs in worker.ts.
import type { AllianceView, CountryView, FromGame, GameKind, KnownFingerprints, PositionView, ToGame } from './messages.ts';
import { mapBox, shapes } from './shapes.ts';

const el = <T extends Element = HTMLElement>(id: string): T => document.getElementById(id) as unknown as T;
const next = el<HTMLButtonElement>('next');
const restart = el<HTMLButtonElement>('restart');
const gameChoice = el<HTMLSelectElement>('game');
const colours = el<HTMLSelectElement>('colours');
const countryChoice = el<HTMLSelectElement>('country');
const svg = el<SVGSVGElement>('map');
const tip = el('tip');

let now: PositionView | null = null;
/** The position one turn earlier, for the changes. */
let before: PositionView | null = null;
let selected = 'usa';
let game: GameKind = 'plan';
let known: KnownFingerprints | null = null;
/** The first turn that differed from Node; 0 = none. */
let differed = 0;

// ---- Numbers ----

const minus = (text: string): string => text.replace('-', '−');
const plain = (n: number, digits = 0): string => minus(n.toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
/** 1,234 billion, 12.3 billion, 45.6 million. */
function short(n: number): string {
  const size = Math.abs(n);
  if (size >= 1e9) return `${plain(n / 1e9, size >= 1e11 ? 0 : 1)} bn`;
  if (size >= 1e6) return `${plain(n / 1e6, size >= 1e8 ? 0 : 1)} m`;
  return plain(n);
}
const percent = (share: number): string => `${plain(share * 100, 1)}%`;
const signed = (n: number, text: string): string => (n > 0 ? `+${text}` : text);
/** Change since last turn in %, or in points for shares and scores; '' when there is nothing to compare. */
function change(is: number, was: number | undefined, kind: 'percent' | 'points' | 'share'): string {
  if (was === undefined || (kind === 'percent' && was <= 0)) return '';
  const by = kind === 'percent' ? (is / was - 1) * 100 : kind === 'share' ? (is - was) * 100 : is - was;
  const rounded = Math.round(by * 10) / 10 || 0;
  return `${signed(rounded, plain(rounded, 1))}${kind === 'percent' ? '%' : ''}`;
}
const words = (key: string): string => {
  const text = key.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);
  return text[0].toUpperCase() + text.slice(1);
};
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
    value: (c) => (now?.played ? c.happiness : null),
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

/** The alliances' colours, one for each number up to allianceColourCount (view.ts); none is a blue or the grey of free countries. */
const allianceColour = ['#e07b00', '#2e8b3d', '#8e44ad', '#e6c229', '#c8372d', '#17a398', '#e78ac3', '#7a4b22'];
const allianceOf = (id: string): AllianceView | undefined => now?.alliances.find((a) => a.members.some((m) => m.id === id));
const nameOf = (id: string): string => now?.countries.find((c) => c.id === id)?.name ?? id;
const allianceName = (a: AllianceView): string => `Alliance of ${nameOf(a.leaderId)}`;
const roleOf = (a: AllianceView, id: string): string => (id === a.leaderId ? 'leader' : a.members.find((m) => m.id === id)?.type ?? '');
const showsAlliances = (): boolean => colours.value === 'alliances';

const noValue = (): string => (colours.value === 'relations' ? 'no relation' : 'no turn played yet');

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
svg.style.aspectRatio = `${mapBox[2]} / ${mapBox[3]}`;
let view = { x: mapBox[0], y: mapBox[1], w: mapBox[2] };
const heightOf = (w: number): number => (w * mapBox[3]) / mapBox[2];
// Stripes for forced members, one pattern for each colour, and the leaders' dots, which stay above the countries.
const svgPart = (name: string, attributes: Record<string, string | number>): SVGElement => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, String(v));
  return e;
};
const patterns = allianceColour.map((colour, i) => {
  const p = svgPart('pattern', { id: `forced${i}`, width: 6, height: 6, patternUnits: 'userSpaceOnUse' });
  p.append(svgPart('rect', { width: 6, height: 6, fill: '#fff' }), svgPart('rect', { width: 4, height: 6, fill: colour }));
  return p;
});
const defs = svgPart('defs', {});
defs.append(...patterns);
const dots = svgPart('g', {});
svg.prepend(defs);
svg.append(dots);
/** Keeps the stripes equally wide on the screen at every zoom. */
function sizeStripes(): void {
  const scale = view.w / (svg.clientWidth || 1000);
  for (const p of patterns) p.setAttribute('patternTransform', `rotate(45) scale(${scale})`);
}
/** The middle of a country's biggest piece of land. */
function middle(id: string): [number, number] {
  let best = { area: 0, x: 0, y: 0 };
  for (const ring of shapes[id].split('z')) {
    const n = (ring.match(/-?\d+/g) ?? []).map(Number);
    let [x, y, area, mx, my] = [n[0], n[1], 0, 0, 0];
    for (let i = 2; i < n.length; i += 2) {
      const [nx, ny] = [x + n[i], y + n[i + 1]];
      const cross = (x - n[0]) * (ny - n[1]) - (nx - n[0]) * (y - n[1]);
      area += cross;
      mx += cross * (x + nx + n[0]);
      my += cross * (y + ny + n[1]);
      [x, y] = [nx, ny];
    }
    if (Math.abs(area) > Math.abs(best.area)) best = { area, x: mx / area / 3, y: my / area / 3 };
  }
  return [best.x, best.y];
}
function setView(x: number, y: number, w: number): void {
  const width = Math.min(mapBox[2], Math.max(100, w));
  view = {
    w: width,
    x: Math.min(mapBox[0] + mapBox[2] - width, Math.max(mapBox[0], x)),
    y: Math.min(mapBox[1] + mapBox[3] - heightOf(width), Math.max(mapBox[1], y)),
  };
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${heightOf(view.w)}`);
  if (now?.alliances.length) sizeStripes();
  svg.style.touchAction = width === mapBox[2] ? 'pan-y' : 'none'; // while the whole map shows, a finger on it still scrolls the page
}
setView(view.x, view.y, view.w);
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
svg.addEventListener('pointerdown', (e) => {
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
svg.addEventListener('click', (e) => {
  const id = (e.target as SVGElement).dataset.id;
  if (id && travelled <= 6) choose(id);
});
svg.addEventListener('pointermove', (e) => {
  const id = (e.target as SVGElement).dataset.id;
  const c = now?.countries.find((x) => x.id === id);
  tip.hidden = !c || e.pointerType !== 'mouse' || fingers.size > 0;
  if (!c || tip.hidden) return;
  if (showsAlliances()) {
    const a = allianceOf(c.id);
    tip.textContent = `${c.name}: ${a ? `${allianceName(a)}, ${roleOf(a, c.id)}` : 'in no alliance'}`;
  } else tip.textContent = tipText(c);
  tip.style.left = `${Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${e.clientY + 16}px`;
});
function tipText(c: CountryView): string {
  const scale = scales[colours.value];
  const n = scale.value(c);
  return `${c.name}: ${c.id === selected && colours.value === 'relations' ? 'chosen' : n === null ? noValue() : scale.text(n)}`;
}
svg.addEventListener('pointerleave', () => { tip.hidden = true; });

/** Chooses a country; from the list, a country too small to see is brought closer. */
function choose(id: string, fromList = false): void {
  selected = id;
  countryChoice.value = id;
  const p = paths.get(id) as SVGPathElement;
  svg.insertBefore(p, dots); // on top, so that its outline is whole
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

function table(rows: [string, string, string?][]): HTMLTableElement {
  const t = document.createElement('table');
  for (const [name, value, changed] of rows) {
    const r = t.insertRow();
    const th = document.createElement('th');
    th.textContent = name;
    r.append(th);
    r.insertCell().textContent = value;
    if (changed !== undefined) {
      const c = r.insertCell();
      c.className = 'change';
      c.textContent = changed;
    }
  }
  return t;
}
const heading = (text: string): HTMLElement => {
  const h = document.createElement('h3');
  h.textContent = text;
  return h;
};

/** A button that looks like a link and chooses a country. */
function chooser(id: string, text: string, colour = ''): HTMLButtonElement {
  const b = document.createElement('button');
  if (colour !== '') {
    const i = document.createElement('i');
    i.style.background = colour;
    b.append(i);
  }
  b.append(text);
  b.onclick = () => choose(id, true);
  return b;
}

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
  const list = known ? (game === 'plan' ? known.withPlan : game === 'alliances' ? known.withAlliances : known.withoutOrders) : null;
  if (list && differed === 0 && p.played >= 1 && p.played <= list.length && list[p.played - 1] !== p.fingerprint) differed = p.played;
  const line = el('check');
  line.className = differed > 0 ? 'bad' : '';
  if (!list) line.textContent = 'Same game as the tests: cannot be checked, the known values did not load.';
  else if (differed > 0) line.textContent = `✗ Different from the tests since turn ${differed}.`;
  else if (p.played === 0) line.textContent = `Every turn up to ${list.length} is compared with the tests.`;
  else line.textContent = `✓ Same game as the tests: ${Math.min(p.played, list.length)} of ${Math.min(p.played, list.length)} turns match${p.played > list.length ? ' (later turns are not compared)' : ''}.`;
}

function drawLegend(parts: { colour: string; label: string; kind?: string }[]): void {
  el('legend').replaceChildren(...parts.map((k) => {
    const s = document.createElement('span');
    const i = document.createElement('i');
    i.className = k.kind ?? '';
    if (k.colour !== '') i.style.background = k.colour;
    s.append(i, k.label);
    return s;
  }));
}

/** Every alliance in one colour with lighter borders inside, a dot on its leader and stripes on forced members (section 20). */
function drawAllianceMap(p: PositionView): void {
  for (const c of p.countries) {
    const path = paths.get(c.id) as SVGPathElement;
    const a = allianceOf(c.id);
    const forced = a !== undefined && roleOf(a, c.id) === 'forced';
    path.setAttribute('fill', a === undefined ? none : forced ? `url(#forced${a.colour})` : allianceColour[a.colour]);
    path.style.setProperty('--edge', a === undefined ? '' : `color-mix(in srgb, ${allianceColour[a.colour]} 30%, #fff)`);
    path.classList.toggle('selected', c.id === selected);
  }
  sizeStripes();
  dots.replaceChildren(...p.alliances.flatMap((a) => {
    const [x, y] = middle(a.leaderId);
    const at = { x1: x, y1: y, x2: x, y2: y };
    return [svgPart('line', at), svgPart('line', { ...at, class: 'dot' })];
  }));
  const forced = p.alliances.some((a) => a.members.some((m) => m.type === 'forced'));
  drawLegend([{ colour: '', label: 'leader', kind: 'leader' }, ...(forced ? [{ colour: '', label: 'forced member', kind: 'forced' }] : []), { colour: none, label: 'in no alliance' }]);
}

function drawAlliances(p: PositionView): void {
  if (game !== 'alliances') return el('alliances').replaceChildren();
  const t = table(p.alliances.map((a) => ['', plain(a.members.length), short(a.gdp)]));
  p.alliances.forEach((a, i) => t.rows[i].cells[0].append(chooser(a.leaderId, allianceName(a), allianceColour[a.colour])));
  const head = t.createTHead().insertRow();
  for (const text of ['Name', 'Members', 'GDP together']) {
    const th = document.createElement('th');
    th.textContent = text;
    if (text !== 'Name') th.style.textAlign = 'right';
    head.append(th);
  }
  el('alliances').replaceChildren(heading(`Alliances: ${p.alliances.length}`), ...(p.alliances.length > 0 ? [t] : []));
}

function drawMap(p: PositionView): void {
  if (showsAlliances()) return drawAllianceMap(p);
  dots.replaceChildren();
  const scale = scales[colours.value];
  for (const c of p.countries) {
    const path = paths.get(c.id) as SVGPathElement;
    const n = scale.value(c);
    let colour = none;
    if (n !== null) for (const k of scale.classes) if (n >= k.from) colour = k.colour;
    path.setAttribute('fill', colour);
    path.style.removeProperty('--edge');
    path.classList.toggle('selected', c.id === selected);
  }
  drawLegend([...scale.classes, { colour: none, label: noValue() }]);
}

/** The alliance of a country and what it paid and got back this turn. A country that left this turn still shows what it paid. */
function allianceTables(p: PositionView, c: CountryView): HTMLTableElement[] {
  const a = allianceOf(c.id);
  const rows: [string, string][] = a === undefined ? [['Name', 'none']]
    : [['Name', allianceName(a)], ['Founded in turn', plain(a.sinceTurn)], ['Leader', nameOf(a.leaderId)], ['This country', roleOf(a, c.id)]];
  if (a !== undefined || c.alliancePaid > 0) rows.push(['Paid this turn', short(c.alliancePaid)], ['Got back this turn', short(c.allianceReturned)]);
  const out = [table(rows)];
  if (a === undefined) return out;
  const members = table(a.members.map((m) => ['', roleOf(a, m.id)]));
  a.members.forEach((m, i) => members.rows[i].cells[0].append(chooser(m.id, nameOf(m.id))));
  return [...out, members];
}

function drawCountry(p: PositionView): void {
  const c = p.countries.find((x) => x.id === selected) as CountryView;
  const b = before?.countries.find((x) => x.id === selected);
  const seen = p.played > 0;
  // The numbers of a turn are 0 before turn 1, so turn 1 has nothing to compare them with.
  const turnBefore = p.played > 1 ? b : undefined;
  const h = document.createElement('h2');
  h.textContent = c.name;
  const parts: HTMLElement[] = [h, table([
    ['Population', short(c.population), change(c.population, b?.population, 'percent')],
    ['GDP', seen ? short(c.gdp) : '–', change(c.gdp, turnBefore?.gdp, 'percent')],
    ['GDP per person', seen ? plain(c.gdpPerPerson) : '–', change(c.gdpPerPerson, turnBefore?.gdpPerPerson, 'percent')],
    ['Reserve', short(c.reserve), change(c.reserve, turnBefore?.reserve, 'percent')],
    ['Happiness', seen ? plain(c.happiness, 1) : '–', change(c.happiness, turnBefore?.happiness, 'points')],
    ['Unemployment', seen ? percent(c.unemployment) : '–', change(c.unemployment, turnBefore?.unemployment, 'share')],
    ['Food missing', seen ? percent(c.foodMissing) : '–', change(c.foodMissing, turnBefore?.foodMissing, 'share')],
    ['Services per person', seen ? plain(c.servicesPerPerson) : '–', change(c.servicesPerPerson, turnBefore?.servicesPerPerson, 'percent')],
    ['Tax rate', percent(c.taxRate), ''],
    ['Government', words(c.system), ''],
    ['Science levels, sum', plain(c.science), change(c.science, b?.science, 'points')],
  ])];
  if (game === 'alliances') parts.push(heading('Alliance'), ...allianceTables(p, c));
  const friends = p.countries.filter((x) => x.id !== selected && relation(x.id, selected) !== 0).sort((x, y) => Math.abs(relation(y.id, selected)) - Math.abs(relation(x.id, selected))).slice(0, 5);
  if (friends.length > 0) parts.push(heading('Strongest relations'), table(friends.map((x) => [x.name, plain(relation(x.id, selected), 1)])));
  if (seen) parts.push(heading('Output by sector'), table(Object.entries(c.output).sort((x, y) => y[1] - x[1]).map(([k, n]) => [words(k), short(n), change(n, turnBefore?.output[k as keyof CountryView['output']], 'percent')])));
  if (c.levels.length > 0) parts.push(heading('Science'), table(c.levels.map((l) => [words(l.name), `level ${l.level}`])));
  el('details').replaceChildren(...parts);
}

function draw(): void {
  if (!now) return;
  drawWorld(now);
  drawMap(now);
  drawCountry(now);
  drawAlliances(now);
}

// ---- The game ----

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
function ask(m: ToGame): void {
  next.disabled = restart.disabled = gameChoice.disabled = true;
  next.textContent = m.type === 'play' ? 'Playing…' : 'Loading…';
  worker.postMessage(m);
}
function start(): void {
  const other = gameChoice.value !== game;
  game = gameChoice.value as GameKind;
  const option = colours.options[0]; // the colours of alliances exist only in the game with alliances
  option.hidden = option.disabled = game !== 'alliances';
  if (other && game === 'alliances') colours.value = 'alliances';
  else if (game !== 'alliances' && showsAlliances()) colours.value = 'gdp';
  now = before = null;
  differed = 0;
  ask({ type: 'start', game });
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
  before = now;
  now = m;
  if (countryChoice.options.length === 0) {
    const sorted = [...m.countries].sort((a, b) => a.name.localeCompare(b.name, 'en'));
    countryChoice.append(...sorted.map((c) => new Option(c.name, c.id)));
    choose(selected);
  }
  draw();
  drawCheck(m);
  next.disabled = restart.disabled = gameChoice.disabled = false;
  next.textContent = 'Next turn';
};
worker.onerror = (e) => problem(e.message || 'the game could not be loaded');
next.onclick = () => ask({ type: 'play' });
restart.onclick = start;
gameChoice.onchange = start;
colours.onchange = draw;
countryChoice.onchange = () => choose(countryChoice.value, true);

try {
  const answer = await fetch('fingerprints.json');
  if (answer.ok) known = await answer.json() as KnownFingerprints;
} catch { /* the page says that it cannot compare */ }
start();
