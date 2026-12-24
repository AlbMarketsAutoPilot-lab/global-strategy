// The land of each country on the map now (Phase 12 step 6; owner, 24 December 2026). A conqueror and its regions are one shape with one
// border: a line that two of its parts share is drawn by both, in opposite directions, so both are left out. It only draws; no game rule.
import { shapes } from './shapes.ts';

type Point = readonly [number, number];

let owners: Readonly<Record<string, string>> = {};
let regions = new Map<string, string[]>();
const paths = new Map<string, string>();

/** Tells who has the land of each conquered country now. */
export function setOwners(now: Readonly<Record<string, string>>): void {
  owners = now;
  regions = new Map();
  for (const [id, by] of Object.entries(now)) regions.set(by, [...(regions.get(by) ?? []), id]);
}
/** The country that has this land now. */
export const ownerOf = (id: string): string => owners[id] ?? id;
/** A country and all its regions. */
export const partsOf = (id: string): string[] => [id, ...(regions.get(id) ?? [])];
/** Different for every land a country has had, for what is remembered about it. */
export const landKey = (id: string): string => partsOf(id).join('+');

export function ringsIn(path: string): Point[][] {
  const out: Point[][] = [];
  for (const part of path.split('z')) {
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
  return out;
}

/** Several shapes as one, without the lines they share. */
function joinShapes(ids: readonly string[]): string {
  // The lines by their start, each as often as it is drawn; the same line backwards takes one away.
  const from = new Map<string, Point[]>();
  const at = (p: Point): string => `${p[0]},${p[1]}`;
  for (const id of ids) for (const ring of ringsIn(shapes[id])) ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    if (a[0] === b[0] && a[1] === b[1]) return;
    const back = from.get(at(b)) ?? [];
    const same = back.findIndex((p) => p[0] === a[0] && p[1] === a[1]);
    if (same >= 0) back.splice(same, 1);
    else from.set(at(a), [...(from.get(at(a)) ?? []), b]);
  });
  let out = '';
  for (const [start, ends] of from) while (ends.length > 0) {
    let here = start.split(',').map(Number) as unknown as Point;
    const steps: string[] = [];
    out += `M${start}`;
    for (let to = ends.pop(); to !== undefined; to = at(here) === start ? undefined : from.get(at(here))?.pop()) {
      steps.push(`${to[0] - here[0]},${to[1] - here[1]}`);
      here = to;
    }
    if (at(here) === start) steps.pop(); // z closes it
    out += `l${steps.join(' ')}z`;
  }
  return out;
}

/** The outline of a country with all its regions, as an SVG path. */
export function landOf(id: string): string {
  const parts = partsOf(id);
  if (parts.length === 1) return shapes[id];
  const key = landKey(id);
  let path = paths.get(key);
  if (path === undefined) paths.set(key, path = joinShapes(parts));
  return path;
}
