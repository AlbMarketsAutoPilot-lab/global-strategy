// The four waves of a country on the map (Phase 12 step 5, section 48; owner, 23 December 2026). It only draws what the game has
// calculated, so it is no game rule and may use rounded map distances.
// - The fourth wave is the 20% of the area nearest to the capital: a circle around it.
// - The rest is cut into three equal areas by the distance to the enemy's nearest land, so across the sea they start at the nearest coast.
import { capitals } from './capitals.ts';
import { shapes } from './shapes.ts';

/** Part of the area that is always the fourth wave. */
const capitalArea = 0.2;
/** Points inside a country at which the distances are measured. */
const samples = 2500;
/** Width of the map at the Bering Strait: Russia and the United States meet over its edge. */
export const edgeWidth = 2832;

type Point = readonly [number, number];

export interface Waves {
  /** Radius of the fourth wave, around the capital. */
  radius: number;
  /** Distance from the enemy's land at which this share (0 to 1) of the first three waves lies. */
  reach(share: number): number;
  /** The place nearest to the enemy, on the way between the two capitals. */
  meet: Point;
  /** The place on the front line when this share (0 to 1) of the country is lost, on the way from `meet` to the capital: there stand the armies. */
  front(lost: number): Point;
}

const rings = new Map<string, Point[][]>();
/** The outlines of a country as points. */
export function ringsOf(id: string): Point[][] {
  let out = rings.get(id);
  if (out) return out;
  out = [];
  for (const part of shapes[id].split('z')) {
    if (part === '') continue;
    const [start, steps] = part.slice(1).split('l');
    let [x, y] = start.split(',').map(Number);
    const ring: Point[] = [[x, y]];
    for (const step of steps.split(' ')) {
      const [dx, dy] = step.split(',').map(Number);
      x += dx;
      y += dy;
      ring.push([x, y]);
    }
    out.push(ring);
  }
  rings.set(id, out);
  return out;
}

/** Points spread evenly over the land of a country, `step` apart. */
function pointsIn(id: string): { step: number; land: Point[] } {
  const outline = ringsOf(id);
  let twice = 0;
  let [top, bottom] = [Infinity, -Infinity];
  for (const ring of outline) for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
    twice += a[0] * b[1] - b[0] * a[1];
    top = Math.min(top, a[1]);
    bottom = Math.max(bottom, a[1]);
  }
  const step = Math.sqrt(Math.abs(twice) / 2 / samples);
  const out: Point[] = [];
  for (let y = top + step / 2; y < bottom; y += step) {
    const cuts: number[] = [];
    for (const ring of outline) for (let i = 0; i < ring.length; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
      if (a[1] > y !== b[1] > y) cuts.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = Math.ceil(cuts[i] / step) * step; x < cuts[i + 1]; x += step) out.push([x, y]);
  }
  return { step, land: out };
}

function toLine(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = dx * dx + dy * dy;
  const t = long === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / long));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** How far the enemy's land is moved sideways to be drawn or measured: once, or also over the edge of the map. */
export const shifts = (a: string, b: string): number[] => ((a === 'russia' && b === 'usa') || (a === 'usa' && b === 'russia') ? [0, edgeWidth, -edgeWidth] : [0]);

const known = new Map<string, Waves>();
/** The waves of `id` against an attack from `enemy`. */
export function wavesOf(id: string, enemy: string): Waves {
  const key = `${id}|${enemy}`;
  const before = known.get(key);
  if (before) return before;
  const capital = capitals[id];
  const enemyLines: [Point, Point][] = [];
  for (const dx of shifts(id, enemy)) for (const ring of ringsOf(enemy)) for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
    enemyLines.push([[a[0] + dx, a[1]], [b[0] + dx, b[1]]]);
  }
  const { step, land } = pointsIn(id);
  const points = land.map((p) => {
    let far = Infinity;
    for (const [a, b] of enemyLines) {
      // A line whose box is farther away than the nearest one so far cannot be nearer.
      if (Math.min(a[0], b[0]) - p[0] > far || p[0] - Math.max(a[0], b[0]) > far || Math.min(a[1], b[1]) - p[1] > far || p[1] - Math.max(a[1], b[1]) > far) continue;
      far = Math.min(far, toLine(p, a, b));
    }
    return { p, far, home: Math.hypot(p[0] - capital.x, p[1] - capital.y) };
  }).sort((a, b) => a.home - b.home);
  const inner = Math.round(points.length * capitalArea);
  const radius = points[inner].home;
  const rest = points.slice(inner).sort((a, b) => a.far - b.far);
  const nearest = points.reduce((n, x) => Math.min(n, x.far), Infinity);
  let meet = points[0].p;
  let best = Infinity;
  const other = capitals[enemy];
  for (const x of points) {
    if (x.far > nearest + step * 1.5) continue;
    const off = toLine(x.p, [capital.x, capital.y], [other.x, other.y]);
    if (off < best) [best, meet] = [off, x.p];
  }
  const front = (lost: number): Point => {
    if (lost <= 0) return meet;
    const [dx, dy] = [meet[0] - capital.x, meet[1] - capital.y];
    // Inside the fourth wave the front is a circle around the capital.
    const r = Math.min(1, (radius * Math.sqrt(Math.max(0, Math.min(1, 4 - 4 * lost)))) / (Math.hypot(dx, dy) || 1));
    const edge: Point = [capital.x + dx * r, capital.y + dy * r];
    if (lost >= 0.75) return edge;
    const at = out.reach((lost * 4) / 3);
    // Once the front has reached the fourth wave the armies wait at its edge, instead of going on behind the capital.
    let toEdge = Infinity;
    let there = 0;
    for (const x of points) {
      const off = Math.hypot(x.p[0] - edge[0], x.p[1] - edge[1]);
      if (off < toEdge) [toEdge, there] = [off, x.far];
    }
    if (there <= at) return edge;
    let place = meet;
    let least = Infinity;
    for (const x of rest) {
      if (Math.abs(x.far - at) > step) continue;
      const off = toLine(x.p, meet, [capital.x, capital.y]);
      if (off < least) [least, place] = [off, x.p];
    }
    return place;
  };
  const out: Waves = { radius, meet, front, reach: (share) => (share <= 0 ? 0 : rest[Math.min(rest.length - 1, Math.round(share * rest.length))].far) };
  known.set(key, out);
  return out;
}
