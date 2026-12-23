// Capitals, waves and war signs on the map (Phase 12 step 5; owner, 23 December 2026). The whole world shows only a sign for each war;
// from `closeWidth` on, the map shows the capitals and, for both countries of a war, the four waves: green = held, red = lost, light red =
// taken inside a wave that has not fallen. The dark line is the front; the armies of step 5b stand on it, at `meet` in waves.ts.
import { capitals } from './capitals.ts';
import type { WarView } from './messages.ts';
import { mapBox, shapes } from './shapes.ts';
import { shifts, wavesOf } from './waves.ts';

/** The map is "close" when it shows at most this width of the world. */
export const closeWidth = 1600;
export const waveColours = { held: '#8ccf9b', taken: '#f3aaa2', lost: '#c62f26', front: '#191919' };

const make = <K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, String(v));
  return e;
};

/** One country's waves. `lost` = the share of it that is lost, `pixel` = the size of a screen pixel on the map. */
function wavesLayer(id: string, enemy: string, lost: number, pixel: number): SVGGElement {
  const w = wavesOf(id, enemy);
  const g = make('g', { 'clip-path': `url(#land-${id})`, 'data-waves': id });
  const clip = make('clipPath', { id: `land-${id}` });
  clip.append(make('path', { d: shapes[id], 'clip-rule': 'evenodd' }));
  const full = Math.floor(4 * lost + 1e-9);
  const { held, taken, lost: red, front } = waveColours;
  // Shares of the first three waves, from the enemy's land inwards.
  const taking = (lost * 4) / 3;
  const colourAt = (share: number): string => (share > taking ? held : Math.floor(share * 3) < full ? red : taken);
  const limits = [1 / 3, 2 / 3].filter((x) => Math.abs(x - taking) > 1e-9).map((share) => ({ share, line: '#fff', width: 1.5 }));
  if (taking > 0 && taking < 1) limits.push({ share: taking, line: front, width: 3 });
  limits.sort((x, y) => y.share - x.share);
  g.append(clip, make('rect', { x: mapBox[0], y: mapBox[1], width: mapBox[2], height: mapBox[3], fill: colourAt((limits[0].share + 1) / 2) }));
  // From the farthest limit to the nearest: each is a wide line around the enemy's land, so the nearer ones cover the farther ones.
  limits.forEach((l, i) => {
    const reach = w.reach(l.share);
    const inside = colourAt((l.share + (limits[i + 1]?.share ?? 0)) / 2);
    for (const [stroke, width] of [[l.line, reach * 2 + l.width * 2 * pixel], [inside, reach * 2]] as const) {
      for (const dx of shifts(id, enemy)) g.append(make('path', { d: shapes[enemy], transform: `translate(${dx} 0)`, fill: 'none', 'stroke-linejoin': 'round', stroke, 'stroke-width': width }));
    }
  });
  const c = capitals[id];
  const inCapital = Math.max(0, Math.min(1, lost * 4 - 3));
  g.append(make('circle', { cx: c.x, cy: c.y, r: w.radius, fill: inCapital >= 1 ? red : inCapital > 0 ? taken : held, stroke: lost >= 0.75 && inCapital === 0 ? front : '#fff', 'stroke-width': (lost >= 0.75 && inCapital === 0 ? 3 : 1.5) * pixel }));
  if (inCapital > 0 && inCapital < 1) g.append(make('circle', { cx: c.x, cy: c.y, r: w.radius * Math.sqrt(1 - inCapital), fill: held, stroke: front, 'stroke-width': 3 * pixel }));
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

/** Draws everything on top of the countries again. `width` = the width of the world shown, `screen` = its width in pixels. */
export function drawOver(layer: SVGGElement, wars: readonly WarView[], selected: string, width: number, screen: number): void {
  const pixel = width / Math.max(1, screen);
  const parts: SVGElement[] = [];
  const close = width <= closeWidth;
  if (!close) {
    for (const w of wars) {
      const { meet } = wavesOf(w.defender, w.attacker);
      parts.push(warSign(meet[0], meet[1], 22 * pixel, `${w.attacker}|${w.defender}`));
    }
  } else {
    const fighting = new Set<string>();
    for (const w of wars) {
      parts.push(wavesLayer(w.defender, w.attacker, Math.max(0, w.front), pixel), wavesLayer(w.attacker, w.defender, Math.max(0, -w.front), pixel));
      for (const id of [w.attacker, w.defender]) {
        fighting.add(id);
        parts.push(make('path', { d: shapes[id], fill: 'none', stroke: '#191919', 'stroke-width': (id === selected ? 3 : 1.5) * pixel, 'stroke-linejoin': 'round' }));
      }
    }
    for (const [id, c] of Object.entries(capitals)) {
      const named = fighting.has(id) || id === selected;
      parts.push(make('circle', { cx: c.x, cy: c.y, r: (named ? 4 : 2.5) * pixel, fill: '#fff', stroke: '#191919', 'stroke-width': 1.5 * pixel, 'data-capital': id }));
      if (!named) continue;
      const t = make('text', { x: c.x + 7 * pixel, y: c.y + 4 * pixel, 'font-size': 12 * pixel, 'font-weight': 600, fill: '#191919', stroke: '#fff', 'stroke-width': 3 * pixel, 'paint-order': 'stroke', 'stroke-linejoin': 'round' });
      t.textContent = c.name;
      parts.push(t);
    }
  }
  layer.replaceChildren(...parts);
}
