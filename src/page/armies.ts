// The two armies of a war at the front line (Phase 12 step 5b; owner, 24 December 2026). It only shows what the game has calculated and
// what the played country knows. A full marker has the name, 0 to 5 stars and four fields (step 5d): land (ground forces and air defence),
// air (bombers and drones), sea (ships; grey in a war on land) and space (military satellites, step 5e).
// "~" = numbers that the own satellites see only rounded.
// Of an army on the attack only the forces at the front count, not those at home. On a narrow map, or when the invaded country is small on
// it, a marker is a shield with all power together. Icons are drawn here: emoji characters look different on every device.
import { capitals } from './capitals.ts';
import type { ArmyView, WarView } from './messages.ts';
import { mapBox } from './shapes.ts';
import { make } from './svg.ts';
import { plain } from './text.ts';
import { ringsOf, shifts, wavesOf } from './waves.ts';

export const armyColours = { own: '#1f5fb0', enemy: '#a3341f' };
/** Average level of the military sciences from which an army has 1, 2, … 5 stars. */
const starLevels = [1, 3, 6, 10, 15];
/** Below this width of the map picture, or of the invaded country in it, in pixels, markers are small. */
const [narrowMap, smallCountry] = [600, 130];

type Point = readonly [number, number];
type Arm = 'land' | 'air' | 'sea';
type Field = Arm | 'space';
/** The part of the map that shows, and its width on the screen in pixels. */
export interface Shown { x: number; y: number; w: number; h: number; screen: number }

export function starsOf(a: ArmyView, bySea: boolean): number {
  if (a.levels === null) return 0; // not known without a spy report
  const mean = (a.levels.land + a.levels.air + (bySea ? a.levels.sea : 0)) / (bySea ? 3 : 2);
  return starLevels.filter((n) => mean >= n).length;
}
/** The units at the front: of an army on the attack those it sent, else all. */
export function armsOf(a: ArmyView, bySea: boolean): [Arm, number][] {
  const f = a.attacking ?? a.forces;
  return [['land', f.ground + f.airDefence], ['air', f.bombers + f.drones], ...(bySea ? [['sea', f.destroyers + f.battleships + f.carriers] as [Arm, number]] : [])];
}
/** 850, 6.2k, 24k, 1.3m. */
export function brief(n: number): string {
  if (n < 1000) return plain(n);
  if (n < 999_500) return `${plain(n / 1000, n < 9_950 ? 1 : 0)}k`;
  return `${plain(n / 1e6, n < 9_950_000 ? 1 : 0)}m`;
}

// ---- Icons, each in a box of 24 × 24 ----

const part = (d: string, fill: string, width = 1): SVGPathElement => make('path', { d, fill, stroke: '#1f2933', 'stroke-width': width, 'stroke-linejoin': 'round' });
export const icons: Record<Field | 'all', () => SVGGElement> = {
  land: () => make('g', {}, part('M12.5,8.2L22.5,5.6L23,7.4L13,10.4Z', '#4d7c3a'), part('M6,12.5L7,7.8Q7.3,6.5 8.6,6.5H13Q14.3,6.5 14.7,7.8L16,12.5Z', '#7fb765'), part('M2.2,12H20.4L22,15H1Z', '#5f9a48'),
    part('M3.5,14.5H19.8A3.2,3.2 0 0 1 19.8,20.9H3.5A3.2,3.2 0 0 1 3.5,14.5Z', '#3e4a53'), ...[4.2, 9.2, 14.2, 19.1].map((cx) => make('circle', { cx, cy: 17.7, r: 1.7, fill: '#c3ccd3' }))),
  air: () => make('g', { transform: 'rotate(45 12 12)' }, part('M12,1Q13.8,2.6 13.8,6V9L22.5,14.5V17L13.8,14.6V19L16.6,21.2V23L12,21.8L7.4,23V21.2L10.2,19V14.6L1.5,17V14.5L10.2,9V6Q10.2,2.6 12,1Z', '#8ec5f0'), part('M12,3.6Q13,4.6 12.9,6.6H11.1Q11,4.6 12,3.6Z', '#1f4e79', 0.6)),
  sea: () => make('g', {}, part('M11.2,3H12.6V8H11.2Z', '#6b7780', 0.7), part('M8,12V7.6H15V12Z', '#cfd8de'), part('M4,12.4V10.4H6.8V12.4ZM16.5,12.4V10.4H19.5V12.4Z', '#8c99a3', 0.7), part('M1,12H23L20.4,18.5H4Z', '#7b8a95'),
    part('M0.8,18.2Q3.2,16.2 5.6,18.2T10.4,18.2T15.2,18.2T20,18.2T23.2,18V22H0.8Z', '#3d8fdc', 0.7)),
  space: () => make('g', { transform: 'rotate(-35 12 12)' }, part('M0.8,8.5H7.6V15.5H0.8ZM16.4,8.5H23.2V15.5H16.4Z', '#3b62b5', 0.8), part('M4.2,8.5V15.5M0.8,12H7.6M19.8,8.5V15.5M16.4,12H23.2', 'none', 0.6), part('M7.6,11.2H16.4V12.8H7.6Z', '#8c99a3', 0.7),
    part('M9.2,7H14.8V17H9.2Z', '#d9b44a'), part('M9.4,20.6Q12,17.2 14.6,20.6Z', '#cfd8de', 0.8)),
  all: () => make('g', {}, part('M12,1.8Q16,4.6 21,4.6Q21.6,16.4 12,22.4Q2.4,16.4 3,4.6Q8,4.6 12,1.8Z', '#c9a227'), part('M12,4.6Q15,6.7 18.6,7Q18.4,15.2 12,19.6Z', '#5f9a48', 0.6), part('M12,4.6Q9,6.7 5.4,7Q5.6,15.2 12,19.6Z', '#8ec5f0', 0.6)),
};
function star(x: number, y: number, r: number): SVGPolygonElement {
  const points = Array.from({ length: 10 }, (_, i) => { const far = i % 2 === 1 ? r * 0.45 : r; return `${x + far * Math.sin((i * Math.PI) / 5)},${y - far * Math.cos((i * Math.PI) / 5)}`; });
  return make('polygon', { points: points.join(' '), fill: '#f5b301', stroke: '#8a5a00', 'stroke-width': 0.6 });
}
function text(t: string, x: number, y: number, more: Record<string, string | number> = {}): SVGTextElement {
  const e = make('text', { x, y, fill: '#191919', 'font-size': 12, 'font-weight': 700, ...more });
  e.textContent = t;
  return e;
}

// ---- Markers ----

/** `armies` = its own, and that of the country that helps it (step 9); null = not known. */
interface Tag { id: string; name: string; colour: string; armies: (ArmyView | null)[]; at: Point }
/** `war` = "<attacker>|<defender>". */
export interface Marker { war: string; bySea: boolean; small: boolean; front: Point; tags: Tag[] }
const sizeOf = (m: Pick<Marker, 'bySea' | 'small'>): [number, number] => (m.small ? [64, 36] : [122, 68]);

const extents = new Map<string, number>();
function extentOf(id: string): number {
  let size = extents.get(id);
  if (size === undefined) {
    const points = ringsOf(id).flat();
    const across = (k: 0 | 1): number => points.reduce((n, p) => Math.max(n, p[k]), -Infinity) - points.reduce((n, p) => Math.min(n, p[k]), Infinity);
    size = Math.max(across(0), across(1));
    extents.set(id, size);
  }
  return size;
}

/** This x of a country, or the same place over the edge of the map if that is nearer to `to`: Russia and the United States meet there. */
export const nearest = (x: number, id: string, enemy: string, to: number): number =>
  shifts(id, enemy).map((dx) => x + dx).reduce((best, n) => (Math.abs(n - to) < Math.abs(best - to) ? n : best));

/** Whether this side of a war has the colour of the own one: that of the played country and its partner; in a war of others the attacked one. */
export const onOwnSide = (w: Pick<WarView, 'attacker' | 'defender' | 'supporter'>, id: string, me: string | null): boolean =>
  (me !== null && (w.attacker === me || w.supporter === me) ? id === w.attacker : id === w.defender);

/** Where the markers of a war stand: on both sides of the front, never over each other. */
export function markerOf(w: WarView, me: string | null, nameOf: (id: string) => string, shown: Shown): Marker {
  const pixel = shown.w / Math.max(1, shown.screen);
  const [invaded, other] = w.front >= 0 ? [w.defender, w.attacker] : [w.attacker, w.defender];
  const front = wavesOf(invaded, other).front(Math.abs(w.front));
  const m = { war: `${w.attacker}|${w.defender}`, bySea: w.bySea, small: shown.screen < narrowMap || extentOf(invaded) / pixel < smallCountry };
  const [width, height] = sizeOf(m).map((n) => n * pixel);
  const [dx, dy] = [nearest(capitals[invaded].x, invaded, other, front[0]) - nearest(capitals[other].x, other, invaded, front[0]), capitals[invaded].y - capitals[other].y];
  const long = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / long, dy / long];
  const away = Math.min(width / 2 / Math.max(1e-6, Math.abs(ux)), height / 2 / Math.max(1e-6, Math.abs(uy))) + 9 * pixel;
  // While the front shows, both markers together are moved into the picture (or onto the map).
  const inPicture = front[0] > shown.x && front[0] < shown.x + shown.w && front[1] > shown.y && front[1] < shown.y + shown.h;
  const box = inPicture ? shown : { x: mapBox[0], y: mapBox[1], w: mapBox[2], h: mapBox[3] };
  const into = (at: number, reach: number, from: number, size: number): number => Math.max(from + reach, Math.min(from + size - reach, at)) - at;
  const [mx, my] = [into(front[0], Math.abs(ux) * away + width / 2 + 3 * pixel, box.x, box.w), into(front[1], Math.abs(uy) * away + height / 2 + 3 * pixel, box.y, box.h)];
  const tags = ([['attacker', w.attacker], ['defender', w.defender]] as const).map(([side, id]): Tag => {
    const way = id === invaded ? away : -away;
    const helped = side === 'defender' && w.helper !== '';
    return { id, name: helped ? `${nameOf(id)} + ${nameOf(w.helper)}` : nameOf(id), colour: onOwnSide(w, id, me) ? armyColours.own : armyColours.enemy, armies: [w.armies[side], ...(helped ? [w.armies.helper] : side === 'attacker' && w.supporter !== '' ? [w.armies.supporter] : [])], at: [front[0] + ux * way + mx, front[1] + uy * way + my] };
  });
  return { ...m, front, tags };
}

/** Markers of different wars that would cover each other: a later one gives way, both its armies together, by the shortest of a few steps to the side.
 *  The front stays where it is, so the lines to it get longer. The first ones do not move. */
export function apart(markers: readonly Marker[], pixel: number): Marker[] {
  const out: Marker[] = [];
  const free = (m: Marker): boolean => out.every((o) => boxesOf(o, pixel).every((a) => boxesOf(m, pixel).every((b) => a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3])));
  for (const m of markers) {
    let place = m;
    for (let far = 1; !free(place) && far <= 40; far++) for (let i = 0; i < 16 && !free(place); i++) {
      const [dx, dy] = [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)].map((x) => x * far * 12 * pixel);
      place = { ...m, tags: m.tags.map((t) => ({ ...t, at: [t.at[0] + dx, t.at[1] + dy] as const })) };
    }
    out.push(place);
  }
  return out;
}

/** What a marker covers of the map: left, top, right, bottom. */
export function boxesOf(m: Marker, pixel: number): [number, number, number, number][] {
  const [w, h] = sizeOf(m).map((n) => (n / 2) * pixel);
  return m.tags.map(({ at }) => [at[0] - w, at[1] - h, at[0] + w, at[1] + h]);
}

function drawTag(t: Tag, m: Marker): SVGGElement {
  const [w, h] = sizeOf(m);
  const [left, top] = [-w / 2, -h / 2];
  const { colour } = t;
  const known = t.armies.filter((a) => a !== null);
  const stars = t.armies[0] === null ? 0 : starsOf(t.armies[0], m.bySea);
  const about = known.some((a) => a.sight === 'rounded') ? '~' : '';
  // Both partners together; "+?" = nobody has seen the army of one of them.
  const amount = (of: (a: ArmyView) => number): string => {
    if (known.length === 0) return '?';
    const n = known.reduce((sum, a) => sum + of(a), 0);
    return `${n > 0 ? about : ''}${brief(n)}${known.length < t.armies.length ? '+?' : ''}`;
  };
  const armOf = (a: ArmyView, arm: Arm): number => new Map(armsOf(a, true)).get(arm) as number;
  const g = make('g', { 'data-army': `${m.war}#${t.id}`, role: 'button', tabindex: 0, 'aria-label': `Army of ${t.name}` }, make('rect', { x: left, y: top, width: w, height: h, rx: 7, fill: '#fff', stroke: colour, 'stroke-width': 2.5 }));
  if (m.small) {
    const down = stars > 0 ? 18 : 22;
    g.append(make('g', { transform: `translate(${left + 4} ${top + down - 15}) scale(0.88)` }, icons.all()), text(amount((a) => armsOf(a, m.bySea).reduce((n, [, x]) => n + x, 0)), left + 28, top + down));
    for (let i = 0; i < stars; i++) g.append(star((i - (stars - 1) / 2) * 9, h / 2 - 7, 4.4));
    return g;
  }
  g.append(make('path', { d: `M${left},${top + 17}V${top + 7}q0,-7 7,-7H${w / 2 - 7}q7,0 7,7V${top + 17}Z`, fill: colour }));
  // A long name must leave room for the stars.
  const room = w - 16 - 10 * stars;
  g.append(text(t.name, left + 7, top + 12.5, { 'font-size': 11, fill: '#fff', ...(t.name.length * 6.6 > room ? { textLength: room, lengthAdjust: 'spacingAndGlyphs' } : {}) }));
  for (let i = 0; i < stars; i++) g.append(star(w / 2 - 10 - 10 * i, top + 8.8, 5));
  const fields: [Field, string][] = (['land', 'air', 'sea'] as const).map((arm) => [arm, arm === 'sea' && !m.bySea ? '–' : amount((a) => armOf(a, arm))]);
  fields.push(['space', amount((a) => a.satellites)]);
  fields.forEach(([field, shown], i) => {
    const [x, y] = [left + 5 + (i % 2) * 59, top + 20 + Math.floor(i / 2) * 23];
    const grey = field === 'sea' && !m.bySea;
    g.append(make('g', { 'data-field': field, ...(grey ? { opacity: 0.35, style: 'filter: grayscale(1)' } : {}) }, make('g', { transform: `translate(${x} ${y}) scale(0.88)` }, icons[field]()), text(shown, x + 23, y + 15)));
  });
  return g;
}

export function drawMarker(m: Marker, pixel: number): SVGElement[] {
  const [fx, fy] = m.front;
  return [
    ...m.tags.map((t) => make('line', { x1: fx, y1: fy, x2: t.at[0], y2: t.at[1], stroke: t.colour, 'stroke-width': 3 * pixel })),
    make('circle', { cx: fx, cy: fy, r: 4 * pixel, fill: '#fff', stroke: '#191919', 'stroke-width': 2 * pixel }),
    ...m.tags.map((t) => make('g', { transform: `translate(${t.at[0]} ${t.at[1]}) scale(${pixel})` }, drawTag(t, m))),
  ];
}
