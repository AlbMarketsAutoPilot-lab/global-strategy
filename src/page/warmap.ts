// Capitals, waves and war signs on the map (Phase 12 step 5; owner, 23 December 2026). The whole world shows only a sign for each war;
// from `closeWidth` on, the map shows the capitals and, for both countries of a war, the four waves: green = held, red = lost, light red =
// taken inside a wave that has not fallen. The dark line is the front, with the armies on both sides of it (armies.ts). Step 5b added them and
// the scene in which they move after a turn (scene.ts).
import { apart, boxesOf, drawMarker, markerOf, type Marker, type Shown } from './armies.ts';
import { capitals } from './capitals.ts';
import type { WarView } from './messages.ts';
import { landOf, ownerOf } from './lands.ts';
import { mapBox } from './shapes.ts';
import { make } from './svg.ts';
import { shifts, wavesOf } from './waves.ts';

/** The map is "close" when it shows at most this width of the world. */
export const closeWidth = 1600;
export const waveColours = { held: '#8ccf9b', taken: '#f3aaa2', lost: '#c62f26', front: '#191919' };

/** One country's waves. `fronts` = its enemies and the share of it that each holds; `pixel` = the size of a screen pixel on the map. With one enemy all
 *  waves show, counted from its land; with several only the ground that each has taken, one over the other, so what any of them holds shows as lost. */
function wavesLayer(id: string, fronts: readonly { enemy: string; lost: number }[], pixel: number): SVGGElement {
  const g = make('g', { 'clip-path': `url(#land-${id})`, 'data-waves': id });
  const clip = make('clipPath', { id: `land-${id}` });
  clip.append(make('path', { d: landOf(id), 'clip-rule': 'evenodd' }));
  const { held, taken, lost: red, front } = waveColours;
  const land = (fill: string): SVGElement => make('rect', { x: mapBox[0], y: mapBox[1], width: mapBox[2], height: mapBox[3], fill });
  g.append(clip);
  if (fronts.length > 1) g.append(land(held));
  for (const { enemy, lost } of fronts) {
    const w = wavesOf(id, enemy);
    const full = Math.floor(4 * lost + 1e-9);
    // Shares of the first three waves, from the enemy's land inwards.
    const taking = (lost * 4) / 3;
    const colourAt = (share: number): string => (share > taking ? held : Math.floor(share * 3) < full ? red : taken);
    let limits = [1 / 3, 2 / 3].filter((x) => Math.abs(x - taking) > 1e-9).map((share) => ({ share, line: '#fff', width: 1.5 }));
    if (taking > 0 && taking < 1) limits.push({ share: taking, line: front, width: 3 });
    limits.sort((x, y) => y.share - x.share);
    if (fronts.length === 1 || taking >= 1) g.append(land(colourAt((limits[0].share + 1) / 2)));
    if (fronts.length > 1) limits = limits.filter((l) => l.share <= taking);
    // From the farthest limit to the nearest: each is a wide line around the enemy's land, so the nearer ones cover the farther ones.
    limits.forEach((l, i) => {
      const reach = w.reach(l.share);
      const inside = colourAt((l.share + (limits[i + 1]?.share ?? 0)) / 2);
      for (const [stroke, width] of [[l.line, reach * 2 + l.width * 2 * pixel], [inside, reach * 2]] as const) {
        for (const dx of shifts(id, enemy)) g.append(make('path', { d: landOf(enemy), transform: `translate(${dx} 0)`, fill: 'none', 'stroke-linejoin': 'round', stroke, 'stroke-width': width }));
      }
    });
  }
  const c = capitals[id];
  const { radius } = wavesOf(id, fronts[0].enemy);
  const lost = Math.min(1, fronts.reduce((n, f) => n + f.lost, 0));
  const inCapital = Math.max(0, Math.min(1, lost * 4 - 3));
  g.append(make('circle', { cx: c.x, cy: c.y, r: radius, fill: inCapital >= 1 ? red : inCapital > 0 ? taken : held, stroke: lost >= 0.75 && inCapital === 0 ? front : '#fff', 'stroke-width': (lost >= 0.75 && inCapital === 0 ? 3 : 1.5) * pixel }));
  if (inCapital > 0 && inCapital < 1) g.append(make('circle', { cx: c.x, cy: c.y, r: radius * Math.sqrt(1 - inCapital), fill: held, stroke: front, 'stroke-width': 3 * pixel }));
  return g;
}

/** Crossed swords in a circle, `size` wide. */
function warSign(x: number, y: number, size: number, title: string): SVGGElement {
  const g = make('g', { transform: `translate(${x} ${y}) scale(${size / 24})`, 'data-sign': title });
  g.append(make('circle', { r: 11, fill: '#fff', stroke: waveColours.lost, 'stroke-width': 2 }));
  for (const side of [1, -1]) {
    g.append(make('path', { d: `M${-5 * side},5.5L${5.5 * side},-6M${-6.5 * side},2L${-2 * side},6.5`, fill: 'none', stroke: '#191919', 'stroke-width': 2, 'stroke-linecap': 'round' }));
  }
  return g;
}

const group = (layer: SVGGElement, name: string): SVGGElement => {
  let g = layer.querySelector<SVGGElement>(`:scope > [data-part=${name}]`);
  if (g === null) layer.append(g = make('g', { 'data-part': name }));
  return g;
};

/** The waves of all wars and the outlines of the countries that fight. */
export function drawWaves(layer: SVGGElement, wars: readonly Pick<WarView, 'attacker' | 'defender' | 'front'>[], selected: string, pixel: number): void {
  const fronts = new Map<string, { enemy: string; lost: number }[]>();
  for (const w of wars) for (const [id, enemy, lost] of [[w.defender, w.attacker, w.front], [w.attacker, w.defender, -w.front]] as const) fronts.set(id, [...(fronts.get(id) ?? []), { enemy, lost: Math.max(0, lost) }]);
  const parts: SVGElement[] = [...fronts].map(([id, list]) => wavesLayer(id, list, pixel));
  for (const id of fronts.keys()) parts.push(make('path', { d: landOf(id), fill: 'none', stroke: '#191919', 'stroke-width': (id === selected ? 3 : 1.5) * pixel, 'stroke-linejoin': 'round' }));
  group(layer, 'waves').replaceChildren(...parts);
}

/** The army markers; the name of a capital under one is hidden. `extra` = what flies and sails in the scene. */
export function drawMarkers(layer: SVGGElement, markers: readonly Marker[], pixel: number, extra: readonly SVGElement[] = []): void {
  const boxes = markers.flatMap((m) => boxesOf(m, pixel));
  for (const t of layer.querySelectorAll<SVGTextElement>('[data-part=capitals] > text')) {
    const [x, y, wide] = [Number(t.getAttribute('x')), Number(t.getAttribute('y')), (t.textContent ?? '').length * 7 * pixel];
    t.style.display = boxes.some((b) => x < b[2] && x + wide > b[0] && y - 11 * pixel < b[3] && y + 3 * pixel > b[1]) ? 'none' : '';
  }
  group(layer, 'armies').replaceChildren(...markers.flatMap((m) => drawMarker(m, pixel)), ...extra);
}

/** The markers of all wars on the big map, the player's on top and in their place; others give way to them. None on the world map. */
export function markersOf(wars: readonly WarView[], me: string | null, nameOf: (id: string) => string, shown: Shown): Marker[] {
  if (shown.w > closeWidth) return [];
  const mine = (w: WarView): number => Number(me !== null && [w.attacker, w.defender, w.helper, w.supporter].includes(me));
  const all = [...wars].sort((x, y) => mine(y) - mine(x)).map((w) => markerOf(w, me, nameOf, shown));
  return apart(all, shown.w / Math.max(1, shown.screen)).reverse();
}

/** Draws everything on top of the countries again, except the armies. */
export function drawOver(layer: SVGGElement, wars: readonly WarView[], selected: string, shown: Shown): void {
  const pixel = shown.w / Math.max(1, shown.screen);
  const close = shown.w <= closeWidth;
  drawWaves(layer, close ? wars : [], selected, pixel);
  const signs = close ? [] : wars.map((w) => {
    const { meet } = wavesOf(w.defender, w.attacker);
    return warSign(meet[0], meet[1], 22 * pixel, `${w.attacker}|${w.defender}`);
  });
  const parts: SVGElement[] = [];
  if (close) {
    const fighting = new Set(wars.flatMap((w) => [w.attacker, w.defender]));
    for (const [id, c] of Object.entries(capitals)) {
      if (ownerOf(id) !== id) continue; // conquered
      const named = fighting.has(id) || id === selected;
      parts.push(make('circle', { cx: c.x, cy: c.y, r: (named ? 4 : 2.5) * pixel, fill: '#fff', stroke: '#191919', 'stroke-width': 1.5 * pixel, 'data-capital': id }));
      if (!named) continue;
      const t = make('text', { x: c.x + 7 * pixel, y: c.y + 4 * pixel, 'font-size': 12 * pixel, 'font-weight': 600, fill: '#191919', stroke: '#fff', 'stroke-width': 3 * pixel, 'paint-order': 'stroke', 'stroke-linejoin': 'round' });
      t.textContent = c.name;
      parts.push(t);
    }
  }
  group(layer, 'capitals').replaceChildren(...parts, ...signs);
}
