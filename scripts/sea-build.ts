// Phase 1, step 7: sea neighbours of the 140 countries (sections 2 and 44).
//   node scripts/sea-build.ts --from data/raw/ne_10m_admin_0_countries.geojson
// Data: Natural Earth 1:10m admin-0 countries, v5.1.1 (public domain), the same file as step 2 (data/sources.json).
// Rule (owner, 17 December 2026): two coastal countries that are not land neighbours are sea neighbours when
// their nearest coast points are within 800 km. Coast = border lines that belong to one country only.
// Owner's manual links are in ADD; pairs the owner rejects go in DROP. France and the Netherlands count only
// their European coasts (owner, 17 December 2026), as their overseas land links were dropped in step 2.
// Writes src/maps/sea140.ts (the sea neighbours) and docs/sea140.md (the owner's review page).
import { readFileSync, writeFileSync } from 'node:fs';
// @ts-ignore: no types
import { topology } from 'topojson-server';
import { map140 } from '../src/maps/map140.ts';
import { countries140 } from '../src/data/countries140.ts';

const LIMIT_KM = 800;
// Owner's decisions ('a – b', ids sorted).
const ADD: string[] = ['australia – new-zealand'];
// Dropped: land lies between the two coasts, so they are not direct neighbours (owner, 17 December 2026).
const DROP: string[] = [
  'georgia – iran', 'georgia – kazakhstan', 'jordan – turkey', 'kazakhstan – turkey', 'greece – russia',
];
// Countries measured on their European land only: pieces outside lon -25..45, lat 35..72 are left out.
const EUROPE_ONLY = new Set(['france', 'netherlands']);
const inEurope = (ring: number[][]) => ring.every(([lon, lat]) => lon > -25 && lon < 45 && lat > 35 && lat < 72);

// Same name matching as scripts/map-build.ts (step 2).
const ALIASES: Record<string, string> = {
  'United States of America': 'United States', 'Republic of Serbia': 'Serbia', 'Ivory Coast': "Côte d'Ivoire",
  'Democratic Republic of the Congo': 'DR Congo', 'United Republic of Tanzania': 'Tanzania', eSwatini: 'Eswatini',
  'East Timor': 'Timor-Leste', 'The Bahamas': 'Bahamas', Vatican: 'Vatican City',
  'São Tomé and Principe': 'São Tomé and Príncipe',
};
const EXTRA: Record<string, string> = {
  Somaliland: 'somalia', Aland: 'finland', 'Faroe Islands': 'denmark', 'Hong Kong S.A.R.': 'china',
  'Macao S.A.R': 'china', 'Siachen Glacier': 'india', 'Baykonur Cosmodrome': 'kazakhstan',
  'US Naval Base Guantanamo Bay': 'caribbean', 'Puerto Rico': 'caribbean', 'Trinidad and Tobago': 'caribbean',
  Gibraltar: 'spain', 'Isle of Man': 'uk', Jersey: 'uk', Guernsey: 'uk',
};

const i = process.argv.indexOf('--from');
const from = i < 0 ? undefined : process.argv[i + 1];
if (!from) throw new Error('Usage: node scripts/sea-build.ts --from <ne_10m_admin_0_countries.geojson>');
const source = JSON.parse(readFileSync(from, 'utf8'));

const key = (a: string, b: string) => [a, b].sort().join(' – ');
const countryOf = new Map<string, string>();
for (const m of map140) for (const name of m.members) countryOf.set(name, m.id);
const coastal = new Set(countries140.filter((c) => c.coastal).map((c) => c.id));
const land = new Set<string>();
for (const m of map140) for (const n of m.landNeighbours) land.add(key(m.id, n));

// Every polygon is one piece; one topology so shared borders become shared arcs.
const pieceCountry: string[] = [];
const polygons: any[] = [];
for (const f of source.features) {
  const admin: string = f.properties.ADMIN;
  const country = EXTRA[admin] ?? countryOf.get(ALIASES[admin] ?? admin);
  if (!country) continue;
  const polys: number[][][][] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const p of polys) {
    if (EUROPE_ONLY.has(country) && !inEurope(p[0])) continue;
    pieceCountry.push(country);
    polygons.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: p } });
  }
}
const topo = topology({ pieces: { type: 'FeatureCollection', features: polygons } }, 1e5);
const geoms: any[] = topo.objects.pieces.geometries;

// Coast arcs: outer-ring arcs used by one piece only.
const users = new Map<number, Set<number>>();
geoms.forEach((g, gi) => {
  for (const ring of g.arcs ?? []) for (const a of ring) {
    const k = a < 0 ? ~a : a;
    if (!users.has(k)) users.set(k, new Set());
    users.get(k)!.add(gi);
  }
});
const R = 6371.0088;
const rad = Math.PI / 180;
type P = [number, number, number]; // unit vector
const vec = (lon: number, lat: number): P =>
  [Math.cos(lat * rad) * Math.cos(lon * rad), Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad)];
const chord = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const km = (c: number) => 2 * R * Math.asin(Math.min(1, c / 2));
const toLatLon = (p: P) => [Math.asin(p[2]) / rad, Math.atan2(p[1], p[0]) / rad];

const [sx, sy] = topo.transform.scale;
const [tx, ty] = topo.transform.translate;
const STEP = 5 / R; // keep a point about every 5 km along the coast (chord on the unit sphere)
const coast = new Map<string, P[]>();
geoms.forEach((g, gi) => {
  const id = pieceCountry[gi];
  if (!coastal.has(id) || !g.arcs) return;
  for (const a of g.arcs[0]) {
    const k = a < 0 ? ~a : a;
    if (users.get(k)!.size !== 1) continue;
    let x = 0;
    let y = 0;
    let last: P | null = null;
    const pts = coast.get(id) ?? coast.set(id, []).get(id)!;
    for (const [dx, dy] of topo.arcs[k]) {
      x += dx;
      y += dy;
      const p = vec(x * sx + tx, y * sy + ty);
      if (!last || chord(p, last) >= STEP) { pts.push(p); last = p; }
    }
  }
});

// Chunks of points with a bounding sphere, so far-apart chunks are skipped.
interface Chunk { c: P; r: number; pts: P[] }
function chunks(pts: P[]): Chunk[] {
  const out: Chunk[] = [];
  for (let s = 0; s < pts.length; s += 64) {
    const part = pts.slice(s, s + 64);
    const c: P = [0, 0, 0];
    for (const p of part) { c[0] += p[0] / part.length; c[1] += p[1] / part.length; c[2] += p[2] / part.length; }
    let r = 0;
    for (const p of part) r = Math.max(r, chord(p, c));
    out.push({ c, r, pts: part });
  }
  return out;
}
const chunked = new Map([...coast].map(([id, pts]) => [id, chunks(pts)]));
const ids = [...chunked.keys()].sort();
const noCoast = [...coastal].filter((id) => !coast.has(id)).sort();

interface Link { a: string; b: string; km: number; pa: P; pb: P }
const found: Link[] = [];
const lim = 2 * Math.sin(LIMIT_KM / R / 2); // 800 km as a chord
for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
  const a = ids[x];
  const b = ids[y];
  if (land.has(key(a, b))) continue;
  let best = lim;
  let pa: P | null = null;
  let pb: P | null = null;
  for (const ca of chunked.get(a)!) for (const cb of chunked.get(b)!) {
    if (chord(ca.c, cb.c) - ca.r - cb.r > best) continue;
    for (const p of ca.pts) for (const q of cb.pts) {
      const d = chord(p, q);
      if (d <= best) { best = d; pa = p; pb = q; }
    }
  }
  if (pa && pb) found.push({ a, b, km: km(best), pa, pb });
}

const dropped = new Set(DROP);
const links = found.filter((l) => !dropped.has(key(l.a, l.b)));
const added = ADD.map((k) => k.split(' – ') as [string, string]);
for (const [a, b] of added) {
  if (!map140.some((m) => m.id === a) || !map140.some((m) => m.id === b)) throw new Error(`ADD: unknown id in ${a} – ${b}`);
}
const nb = new Map<string, Set<string>>(map140.map((m) => [m.id, new Set()]));
for (const l of links) { nb.get(l.a)!.add(l.b); nb.get(l.b)!.add(l.a); }
for (const [a, b] of added) { nb.get(a)!.add(b); nb.get(b)!.add(a); }

/** Coast to coast; a link the owner added beyond the limit counts as the limit. */
const kmOf = new Map(links.map((l) => [key(l.a, l.b), Math.round(l.km)]));
const coastKm = (a: string, b: string): number => kmOf.get(key(a, b)) ?? LIMIT_KM;

writeFileSync(new URL('../src/maps/sea140.ts', import.meta.url), [
  '// Made by scripts/sea-build.ts from Natural Earth admin-0 v5.1.1 (public domain). Do not edit by hand.',
  '// Sea neighbours: coastal countries, not land neighbours, nearest coasts within 800 km, plus the owner\'s',
  '// added links (review: docs/sea140.md). Same order as src/maps/map140.ts.',
  '',
  'export interface SeaCountry {',
  '  id: string;',
  '  /** Coastal countries whose nearest coast is within 800 km across sea, plus the owner\'s added links. */',
  '  seaNeighbours: string[];',
  '  /** Nearest coast to nearest coast, whole km, in the same order (Phase 12 step 3b). */',
  '  coastKm: number[];',
  '}',
  '',
  'export const sea140: readonly SeaCountry[] = [',
  ...map140.map((m) => `  { id: ${JSON.stringify(m.id)}, seaNeighbours: ${JSON.stringify([...nb.get(m.id)!].sort())}, coastKm: ${JSON.stringify([...nb.get(m.id)!].sort().map((n) => coastKm(m.id, n)))} },`),
  '];',
  '',
].join('\n'));

const nameOf = (id: string) => map140.find((m) => m.id === id)!.name;
// Owner's added links that the rule had already found (counted once).
const already = added.filter(([a, b]) => links.some((l) => key(l.a, l.b) === key(a, b)));
const at = (p: P) => toLatLon(p).map((v) => v.toFixed(1)).join(', ');
const none = map140.filter((m) => m.landNeighbours.length === 0 && nb.get(m.id)!.size === 0).map((m) => m.name);
const lines = [
  '# Sea neighbours of the 140 countries (Phase 1, step 7)',
  '',
  'Made by `node scripts/sea-build.ts --from data/raw/ne_10m_admin_0_countries.geojson` from Natural Earth',
  '1:10m admin-0 v5.1.1 (public domain). Rule (owner, 17 December 2026): coastal countries that are not land',
  'neighbours are sea neighbours when their nearest coast points are within 800 km. Coast = border lines that',
  'belong to one country only (coast points kept about every 5 km). The check does not see whether the line',
  'between the two coasts crosses land, so please look for pairs on different seas.',
  '',
  `**Totals:** ${coastal.size} coastal countries · ${links.length} sea links from the rule` +
    `${already.length ? ` (${already.map(([a, b]) => `${nameOf(a)} – ${nameOf(b)}`).join(', ')} already among them)` : ''}` +
    ` · ${added.length - already.length} new added by the owner · ${DROP.length} dropped by the owner`,
  '',
  `Countries with no land or sea neighbour: ${none.join(', ') || 'none'}.`,
  `Coastal countries with no coast line found in the shapes: ${noCoast.map(nameOf).join(', ') || 'none'}.`,
  '',
  '## Owner\'s decisions',
  '',
  `- Added: ${ADD.join('; ') || 'none'}`,
  `- Measured on European coasts only: ${[...EUROPE_ONLY].map(nameOf).join(', ')} (overseas land left out)`,
  `- Dropped: ${DROP.join('; ') || 'none'}`,
  '',
  '## Sea links from the rule (nearest coasts, km; nearest points lat, lon)',
  '',
  '| # | Country | Country | Coast to coast | Nearest points |',
  '| --- | --- | --- | --- | --- |',
  ...links
    .sort((p, q) => nameOf(p.a).localeCompare(nameOf(q.a)) || nameOf(p.b).localeCompare(nameOf(q.b)))
    .map((l, n) => `| ${n + 1} | ${nameOf(l.a)} | ${nameOf(l.b)} | ${Math.round(l.km)} km | ${at(l.pa)} → ${at(l.pb)} |`),
  '',
];
writeFileSync(new URL('../docs/sea140.md', import.meta.url), lines.join('\n'));
console.log(`coastal ${coastal.size}, sea links ${links.length}, added ${added.length}, ` +
  `no neighbour: ${none.join(', ') || 'none'}, no coast line: ${noCoast.join(', ') || 'none'}`);
