// Phase 8b, step 3: the shapes of the 140 countries for the test page, from the same data as map-build.ts.
//   node scripts/shapes-build.ts --from data/raw/ne_10m_admin_0_countries.geojson
// Members are joined, borders simplified (neighbours keep the same border line), drawn in the Equal Earth projection, which
// keeps areas true, and written to src/page/shapes.ts as SVG paths.
import { readFileSync, writeFileSync } from 'node:fs';
// @ts-ignore: no types
import { topology } from 'topojson-server';
// @ts-ignore: no types
import { merge } from 'topojson-client';
// @ts-ignore: no types
import { presimplify, simplify } from 'topojson-simplify';
import { map140 } from '../src/maps/map140.ts';
import { ALIASES, EXTRA } from './map-names.ts';

const SMALLEST = 0.01; // bends smaller than this (square degrees) are left out
const WIDTH = 4000;

const at = process.argv.indexOf('--from');
if (at < 0 || !process.argv[at + 1]) throw new Error('Usage: node scripts/shapes-build.ts --from <ne_10m_admin_0_countries.geojson>');
const source = JSON.parse(readFileSync(process.argv[at + 1], 'utf8'));
const countryOf = new Map(map140.flatMap((c) => c.members.map((m): [string, string] => [m, c.id])));

const features: unknown[] = [];
for (const f of source.features) {
  const admin: string = f.properties.ADMIN;
  const country = EXTRA[admin] ?? countryOf.get(ALIASES[admin] ?? admin);
  if (country) features.push({ type: 'Feature', properties: { country }, geometry: f.geometry });
}
const topo = simplify(presimplify(topology({ land: { type: 'FeatureCollection', features } }, 1e5)), SMALLEST);

/** Equal Earth projection (Šavrič, Patterson, Jenny 2018); longitude 180 is at x = 2.7066, the poles at y = ±1.3173. */
function project(lon: number, lat: number): [number, number] {
  const t = Math.asin((Math.sqrt(3) / 2) * Math.sin((lat * Math.PI) / 180));
  const t2 = t * t;
  const t6 = t2 * t2 * t2;
  const x = (2 * Math.sqrt(3) * ((lon * Math.PI) / 180) * Math.cos(t)) / (3 * (9 * 0.003796 * t6 * t2 + 7 * 0.000893 * t6 - 3 * 0.081106 * t2 + 1.340264));
  const y = t * (0.003796 * t6 * t2 + 0.000893 * t6 - 0.081106 * t2 + 1.340264);
  const scale = WIDTH / 2 / 2.7066;
  return [Math.round(x * scale + WIDTH / 2), Math.round((1.3173 - y) * scale)];
}

/** One ring as a path; '' if it shrinks to a line or a point. */
function ringPath(ring: number[][]): string {
  const points: [number, number][] = [];
  for (const [lon, lat] of ring) {
    const p = project(lon, lat);
    const last = points[points.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) points.push(p);
  }
  if (points.length < 4) return '';
  points.pop(); // the last point is the first one again
  let path = `M${points[0][0]},${points[0][1]}l`;
  for (let i = 1; i < points.length; i++) path += `${i > 1 ? ' ' : ''}${points[i][0] - points[i - 1][0]},${points[i][1] - points[i - 1][1]}`;
  return `${path}z`;
}

const lines: string[] = [];
let [top, bottom] = [Infinity, 0];
for (const c of map140) {
  const land = merge(topo, topo.objects.land.geometries.filter((g: { properties: { country: string } }) => g.properties.country === c.id));
  const rings: number[][][] = land.coordinates.flat();
  const path = rings.map(ringPath).join('');
  if (path === '') throw new Error(`${c.id} is too small to draw`);
  for (const ring of rings) for (const [lon, lat] of ring) {
    const y = project(lon, lat)[1];
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  lines.push(`  ${JSON.stringify(c.id)}: ${JSON.stringify(path)},`);
}
const text = [
  '// Made by scripts/shapes-build.ts from Natural Earth admin-0 v5.1.1 (public domain). Do not edit by hand.',
  '// The shapes of the 140 countries as SVG paths, Equal Earth projection.',
  '',
  '/** Left, top, width and height of the land. */',
  `export const mapBox: readonly [number, number, number, number] = [0, ${top - 20}, ${WIDTH}, ${bottom - top + 40}];`,
  '',
  'export const shapes: Readonly<Record<string, string>> = {',
  ...lines,
  '};',
  '',
].join('\n');
writeFileSync(new URL('../src/page/shapes.ts', import.meta.url), text);
console.log(`${lines.length} countries, ${Math.round(text.length / 1024)} KB`);
