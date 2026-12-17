// Phase 1, step 2: builds the map of 140 countries and their land neighbours from shared borders.
//   node scripts/map-build.ts --from data/raw/ne_10m_admin_0_countries.geojson [--kaj <KAJ src/maps/map100.ts>]
// Data: Natural Earth 1:10m admin-0 countries, v5.1.1 (public domain), kept outside the repo (data/raw/):
//   https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_10m_admin_0_countries.geojson
// --kaj: the KAJ 100-turn map file (read only), to compare our land links with KAJ's walking links.
// Writes src/maps/map140.ts (the map) and docs/map140.md (the owner's review page).
// The 140 countries follow docs/master-concept.md, section 4.2.
import { readFileSync, writeFileSync } from 'node:fs';
// @ts-ignore: no types
import { topology } from 'topojson-server';
// @ts-ignore: no types
import { neighbors } from 'topojson-client';

interface Def { id: string; name: string; continent: string; members: string[] }
const d = (id: string, name: string, continent: string, members: string[]): Def => ({ id, name, continent, members });
const EU = 'Europe';
const AS = 'Asia';
const AF = 'Africa';
const NA = 'North America';
const SA = 'South America';
const OC = 'Oceania';

// The 140 countries (section 4.2): KAJ's 126 areas with the six big countries joined and the listed splits.
const COUNTRIES: Def[] = [
  d('spain', 'Spain', EU, ['Spain', 'Andorra']),
  d('portugal', 'Portugal', EU, ['Portugal']),
  d('france', 'France', EU, ['France', 'Monaco']),
  d('uk', 'United Kingdom', EU, ['United Kingdom']),
  d('ireland', 'Ireland', EU, ['Ireland']),
  d('germany', 'Germany', EU, ['Germany']),
  d('netherlands', 'Netherlands', EU, ['Netherlands']),
  d('belgium-luxembourg', 'Belgium & Luxembourg', EU, ['Belgium', 'Luxembourg']),
  d('switzerland', 'Switzerland & Liechtenstein', EU, ['Switzerland', 'Liechtenstein']),
  d('austria', 'Austria', EU, ['Austria']),
  d('italy', 'Italy', EU, ['Italy', 'San Marino', 'Vatican City', 'Malta']),
  d('norway', 'Norway', EU, ['Norway']),
  d('sweden', 'Sweden', EU, ['Sweden']),
  d('denmark', 'Denmark & Greenland', EU, ['Denmark', 'Greenland']),
  d('finland', 'Finland', EU, ['Finland']),
  d('iceland', 'Iceland', EU, ['Iceland']),
  d('poland', 'Poland', EU, ['Poland']),
  d('czechia', 'Czechia', EU, ['Czechia']),
  d('slovakia', 'Slovakia', EU, ['Slovakia']),
  d('hungary', 'Hungary', EU, ['Hungary']),
  d('estonia', 'Estonia', EU, ['Estonia']),
  d('latvia', 'Latvia', EU, ['Latvia']),
  d('lithuania', 'Lithuania', EU, ['Lithuania']),
  d('belarus', 'Belarus', EU, ['Belarus']),
  d('ukraine', 'Ukraine', EU, ['Ukraine']),
  d('moldova', 'Moldova', EU, ['Moldova']),
  d('slovenia', 'Slovenia', EU, ['Slovenia']),
  d('croatia', 'Croatia', EU, ['Croatia']),
  d('bosnia', 'Bosnia and Herzegovina', EU, ['Bosnia and Herzegovina']),
  d('central-balkans', 'Central Balkans', EU, ['Serbia', 'Kosovo', 'North Macedonia', 'Montenegro']),
  d('albania', 'Albania', EU, ['Albania']),
  d('romania', 'Romania', EU, ['Romania']),
  d('bulgaria', 'Bulgaria', EU, ['Bulgaria']),
  d('greece', 'Greece', EU, ['Greece']),
  d('russia', 'Russia', EU, ['Russia']),
  d('turkey', 'Turkey', AS, ['Turkey']),
  d('georgia', 'Georgia', AS, ['Georgia']),
  d('armenia', 'Armenia', AS, ['Armenia']),
  d('azerbaijan', 'Azerbaijan', AS, ['Azerbaijan']),
  d('levant', 'Levant', AS, ['Israel', 'Palestine', 'Lebanon', 'Syria']),
  d('jordan', 'Jordan', AS, ['Jordan']),
  d('iraq', 'Iraq', AS, ['Iraq']),
  d('saudi-arabia', 'Saudi Arabia', AS, ['Saudi Arabia']),
  d('yemen', 'Yemen', AS, ['Yemen']),
  d('gulf-states', 'Gulf States', AS, ['United Arab Emirates', 'Qatar', 'Bahrain', 'Kuwait']),
  d('oman', 'Oman', AS, ['Oman']),
  d('iran', 'Iran', AS, ['Iran']),
  d('kazakhstan', 'Kazakhstan', AS, ['Kazakhstan']),
  d('uzbekistan', 'Uzbekistan', AS, ['Uzbekistan']),
  d('turkmenistan', 'Turkmenistan', AS, ['Turkmenistan']),
  d('kyrgyzstan', 'Kyrgyzstan', AS, ['Kyrgyzstan']),
  d('tajikistan', 'Tajikistan', AS, ['Tajikistan']),
  d('pakistan', 'Pakistan', AS, ['Pakistan']),
  d('afghanistan', 'Afghanistan', AS, ['Afghanistan']),
  d('india', 'India', AS, ['India']),
  d('sri-lanka', 'Sri Lanka & Maldives', AS, ['Sri Lanka', 'Maldives']),
  d('himalaya', 'Himalaya', AS, ['Nepal', 'Bhutan']),
  d('bangladesh', 'Bangladesh', AS, ['Bangladesh']),
  d('china', 'China', AS, ['China']),
  d('mongolia', 'Mongolia', AS, ['Mongolia']),
  d('korea', 'Korea', AS, ['South Korea', 'North Korea']),
  d('japan', 'Japan', AS, ['Japan']),
  d('myanmar', 'Myanmar', AS, ['Myanmar']),
  d('thailand', 'Thailand', AS, ['Thailand']),
  d('cambodia', 'Cambodia', AS, ['Cambodia']),
  d('laos', 'Laos', AS, ['Laos']),
  d('vietnam', 'Vietnam', AS, ['Vietnam']),
  d('malaysia-singapore-brunei', 'Malaysia, Singapore & Brunei', AS, ['Malaysia', 'Singapore', 'Brunei']),
  d('indonesia', 'Indonesia & Timor-Leste', AS, ['Indonesia', 'Timor-Leste']),
  d('papua-new-guinea', 'Papua New Guinea', AS, ['Papua New Guinea']),
  d('philippines', 'Philippines', AS, ['Philippines']),
  d('morocco', 'Morocco & Western Sahara', AF, ['Morocco', 'Western Sahara']),
  d('algeria', 'Algeria', AF, ['Algeria']),
  d('tunisia', 'Tunisia', AF, ['Tunisia']),
  d('libya', 'Libya', AF, ['Libya']),
  d('egypt', 'Egypt', AF, ['Egypt']),
  d('mauritania', 'Mauritania', AF, ['Mauritania']),
  d('mali', 'Mali', AF, ['Mali']),
  d('burkina-faso', 'Burkina Faso', AF, ['Burkina Faso']),
  d('niger', 'Niger', AF, ['Niger']),
  d('chad', 'Chad', AF, ['Chad']),
  d('senegal', 'Senegal, Gambia & Cabo Verde', AF, ['Senegal', 'Gambia', 'Cabo Verde']),
  d('guinea', 'Guinea', AF, ['Guinea']),
  d('guinea-bissau', 'Guinea-Bissau', AF, ['Guinea-Bissau']),
  d('sierra-leone', 'Sierra Leone', AF, ['Sierra Leone']),
  d('liberia', 'Liberia', AF, ['Liberia']),
  d('cote-divoire', "Côte d'Ivoire", AF, ["Côte d'Ivoire"]),
  d('ghana', 'Ghana', AF, ['Ghana']),
  d('togo', 'Togo', AF, ['Togo']),
  d('benin', 'Benin', AF, ['Benin']),
  d('nigeria', 'Nigeria', AF, ['Nigeria']),
  d('sudan', 'Sudan', AF, ['Sudan']),
  d('south-sudan', 'South Sudan', AF, ['South Sudan']),
  d('ethiopia', 'Ethiopia', AF, ['Ethiopia']),
  d('eritrea-djibouti', 'Eritrea & Djibouti', AF, ['Eritrea', 'Djibouti']),
  d('somalia', 'Somalia', AF, ['Somalia']),
  d('cameroon', 'Cameroon', AF, ['Cameroon']),
  d('central-african-republic', 'Central African Republic', AF, ['Central African Republic']),
  d('gabon', 'Gabon & São Tomé', AF, ['Gabon', 'São Tomé and Príncipe']),
  d('equatorial-guinea', 'Equatorial Guinea', AF, ['Equatorial Guinea']),
  d('congo', 'Republic of the Congo', AF, ['Republic of the Congo']),
  d('dr-congo', 'DR Congo', AF, ['DR Congo']),
  d('kenya', 'Kenya', AF, ['Kenya']),
  d('uganda', 'Uganda', AF, ['Uganda']),
  d('rwanda', 'Rwanda', AF, ['Rwanda']),
  d('burundi', 'Burundi', AF, ['Burundi']),
  d('tanzania', 'Tanzania', AF, ['Tanzania']),
  d('madagascar', 'Madagascar & Islands', AF, ['Madagascar', 'Seychelles', 'Comoros', 'Mauritius']),
  d('angola', 'Angola', AF, ['Angola']),
  d('namibia', 'Namibia', AF, ['Namibia']),
  d('zambia', 'Zambia', AF, ['Zambia']),
  d('malawi', 'Malawi', AF, ['Malawi']),
  d('zimbabwe', 'Zimbabwe', AF, ['Zimbabwe']),
  d('mozambique', 'Mozambique', AF, ['Mozambique']),
  d('south-africa', 'South Africa', AF, ['South Africa', 'Lesotho', 'Eswatini']),
  d('botswana', 'Botswana', AF, ['Botswana']),
  d('canada', 'Canada', NA, ['Canada']),
  d('usa', 'United States', NA, ['United States']),
  d('mexico', 'Mexico', NA, ['Mexico']),
  d('guatemala-belize', 'Guatemala & Belize', NA, ['Guatemala', 'Belize']),
  d('honduras', 'Honduras', NA, ['Honduras']),
  d('el-salvador', 'El Salvador', NA, ['El Salvador']),
  d('nicaragua', 'Nicaragua', NA, ['Nicaragua']),
  d('costa-rica', 'Costa Rica', NA, ['Costa Rica']),
  d('panama', 'Panama', NA, ['Panama']),
  d('caribbean', 'Caribbean', NA, ['Cuba', 'Jamaica', 'Haiti', 'Dominican Republic', 'Bahamas']),
  d('colombia', 'Colombia', SA, ['Colombia']),
  d('venezuela', 'Venezuela', SA, ['Venezuela']),
  d('guyana', 'Guyana', SA, ['Guyana']),
  d('suriname', 'Suriname', SA, ['Suriname']),
  d('ecuador', 'Ecuador', SA, ['Ecuador']),
  d('peru', 'Peru', SA, ['Peru']),
  d('bolivia', 'Bolivia', SA, ['Bolivia']),
  d('chile', 'Chile', SA, ['Chile']),
  d('brazil', 'Brazil', SA, ['Brazil']),
  d('argentina', 'Argentina', SA, ['Argentina']),
  d('uruguay', 'Uruguay', SA, ['Uruguay']),
  d('paraguay', 'Paraguay', SA, ['Paraguay']),
  d('australia', 'Australia', OC, ['Australia']),
  d('new-zealand', 'New Zealand', OC, ['New Zealand']),
];

// Natural Earth names that differ from our country names.
const ALIASES: Record<string, string> = {
  'United States of America': 'United States', 'Republic of Serbia': 'Serbia', 'Ivory Coast': "Côte d'Ivoire",
  'Democratic Republic of the Congo': 'DR Congo', 'United Republic of Tanzania': 'Tanzania', eSwatini: 'Eswatini',
  'East Timor': 'Timor-Leste', 'The Bahamas': 'Bahamas', Vatican: 'Vatican City',
  'São Tomé and Principe': 'São Tomé and Príncipe',
};
// Land drawn with a country although it is not one of the 178 (as KAJ's 100-turn map, scripts/map-shapes.ts).
const EXTRA: Record<string, string> = {
  Somaliland: 'somalia', Aland: 'finland', 'Faroe Islands': 'denmark', 'Hong Kong S.A.R.': 'china',
  'Macao S.A.R': 'china', 'Siachen Glacier': 'india', 'Baykonur Cosmodrome': 'kazakhstan',
  'US Naval Base Guantanamo Bay': 'caribbean', 'Puerto Rico': 'caribbean', 'Trinidad and Tobago': 'caribbean',
  Gibraltar: 'spain', 'Isle of Man': 'uk', Jersey: 'uk', Guernsey: 'uk',
};
// Owner's decisions on the review lists ('a – b', ids sorted). Empty until the owner decides.
const DROP: string[] = ['brazil – france', 'france – suriname'];
const ADD: string[] = ['denmark – sweden', 'france – uk'];

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
};
const from = arg('--from');
if (!from) throw new Error('Usage: node scripts/map-build.ts --from <ne_10m_admin_0_countries.geojson> [--kaj <map100.ts>]');
const source = JSON.parse(readFileSync(from, 'utf8'));

const byId = new Map<string, Def>();
const countryOf = new Map<string, string>();
for (const c of COUNTRIES) {
  if (byId.has(c.id)) throw new Error(`Duplicate id ${c.id}`);
  byId.set(c.id, c);
  for (const m of c.members) {
    if (countryOf.has(m)) throw new Error(`${m} is in two countries`);
    countryOf.set(m, c.id);
  }
}
if (COUNTRIES.length !== 140) throw new Error(`${COUNTRIES.length} countries, not 140`);
if (countryOf.size !== 178) throw new Error(`${countryOf.size} real countries, not 178`);
const key = (a: string, b: string) => [a, b].sort().join(' – ');
const nameOf = (id: string) => byId.get(id)!.name;

// Rough area of a ring in km² (planar, scaled by latitude); only used to find each feature's main piece.
function ringArea(ring: number[][]): number {
  let s = 0;
  let lat = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    s += x1 * y2 - x2 * y1;
    lat += y1;
  }
  return Math.abs(s / 2) * Math.cos((lat / ring.length) * Math.PI / 180) * 111.32 * 110.57;
}

// Every polygon of every feature is one piece, so each link can be traced to the land it comes from.
interface Piece { country: string; feature: string; main: boolean; extra: boolean; where: string }
const pieces: Piece[] = [];
const polygons: any[] = [];
const leftOut: string[] = [];
const found = new Set<string>();
for (const f of source.features) {
  const admin: string = f.properties.ADMIN;
  const real = ALIASES[admin] ?? admin;
  const country = EXTRA[admin] ?? countryOf.get(real);
  if (!country) { leftOut.push(admin); continue; }
  if (!EXTRA[admin]) found.add(real);
  const polys: number[][][][] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const areas = polys.map((p) => ringArea(p[0]));
  const biggest = areas.indexOf(Math.max(...areas));
  polys.forEach((p, i) => {
    const xs = p[0].map((q) => q[0]);
    const ys = p[0].map((q) => q[1]);
    const lon = ((Math.min(...xs) + Math.max(...xs)) / 2).toFixed(1);
    const lat = ((Math.min(...ys) + Math.max(...ys)) / 2).toFixed(1);
    pieces.push({ country, feature: real, main: i === biggest, extra: !!EXTRA[admin], where: `${lat}, ${lon}` });
    polygons.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: p } });
  });
}
const notFound = [...countryOf.keys()].filter((c) => !found.has(c)).sort();
if (notFound.length) throw new Error(`Not in the data: ${notFound.join(', ')}`);

// One topology for all land (same quantization as KAJ), so neighbours share exactly the same border lines.
const topo = topology({ pieces: { type: 'FeatureCollection', features: polygons } }, 1e5);
const geoms: any[] = topo.objects.pieces.geometries;
const nb: number[][] = neighbors(geoms);

// Border length: arcs used by two pieces of different countries, measured in km.
const [sx, sy] = topo.transform.scale;
const [tx, ty] = topo.transform.translate;
function arcKm(arc: number[][]): number {
  let x = 0;
  let y = 0;
  let km = 0;
  let prev: number[] | null = null;
  for (const [dx, dy] of arc) {
    x += dx;
    y += dy;
    const p = [x * sx + tx, y * sy + ty];
    if (prev) {
      const r = Math.PI / 180;
      const a = Math.sin(((p[1] - prev[1]) * r) / 2) ** 2
        + Math.cos(prev[1] * r) * Math.cos(p[1] * r) * Math.sin(((p[0] - prev[0]) * r) / 2) ** 2;
      km += 2 * 6371 * Math.asin(Math.sqrt(a));
    }
    prev = p;
  }
  return km;
}
const arcUsers = new Map<number, Set<number>>();
geoms.forEach((g, i) => {
  for (const ring of g.arcs ?? []) for (const a of ring) {
    const k = a < 0 ? ~a : a;
    if (!arcUsers.has(k)) arcUsers.set(k, new Set());
    arcUsers.get(k)!.add(i);
  }
});
const pairKm = new Map<string, number>();
for (const [k, users] of arcUsers) {
  const list = [...users];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const pk = `${Math.min(list[i], list[j])}:${Math.max(list[i], list[j])}`;
    pairKm.set(pk, (pairKm.get(pk) ?? 0) + arcKm(topo.arcs[k]));
  }
}

// Land links between countries, with the pieces they come from.
interface Link { km: number; viaMain: boolean; viaCountry: boolean; via: Set<string> }
const links = new Map<string, Link>();
nb.forEach((list, i) => list.forEach((j) => {
  if (j < i) return;
  const a = pieces[i];
  const b = pieces[j];
  if (a.country === b.country) return;
  const k = key(a.country, b.country);
  if (!links.has(k)) links.set(k, { km: 0, viaMain: false, viaCountry: false, via: new Set() });
  const l = links.get(k)!;
  l.km += pairKm.get(`${i}:${j}`) ?? 0;
  if (a.main && b.main) l.viaMain = true;
  if (!a.extra && !b.extra) l.viaCountry = true;
  for (const p of [a, b]) if (!p.main || p.extra) l.via.add(p.extra ? `${p.feature} (not a listed country)` : `${p.feature} piece near ${p.where}`);
}));
for (const k of DROP) if (!links.delete(k)) throw new Error(`DROP ${k}: no such link`);
const added = new Set(ADD);

const neighbours = new Map<string, string[]>(COUNTRIES.map((c) => [c.id, []]));
for (const k of [...links.keys(), ...ADD]) {
  const [a, b] = k.split(' – ');
  if (!byId.has(a) || !byId.has(b)) throw new Error(`Unknown id in ${k}`);
  neighbours.get(a)!.push(b);
  neighbours.get(b)!.push(a);
}
for (const list of neighbours.values()) list.sort();

// Compare with KAJ's walking links (read only), by real country.
let kajNew: string[] = [];
let kajSplit: string[] = [];
let kajMissing: string[] = [];
const kajFile = arg('--kaj');
if (kajFile) {
  const text = readFileSync(kajFile, 'utf8');
  const re = /\{ id: "([^"]+)",.*?neighbours: \[([^\]]*)\], countries: \[([^\]]*)\]/g;
  const kajOf = new Map<string, Set<string>>(); // our id -> KAJ area ids
  const kajToOurs = new Map<string, Set<string>>();
  const kajLinks = new Set<string>();
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const id = m[1];
    for (const c of m[3].split(',').map((s) => s.replace(/"/g, ''))) {
      const ours = countryOf.get(c);
      if (!ours) throw new Error(`KAJ country ${c} not in our list`);
      if (!kajOf.has(ours)) kajOf.set(ours, new Set());
      kajOf.get(ours)!.add(id);
      if (!kajToOurs.has(id)) kajToOurs.set(id, new Set());
      kajToOurs.get(id)!.add(ours);
    }
    for (const n of m[2].split(',').filter(Boolean)) kajLinks.add([id, n.replace(/"/g, '')].sort().join('|'));
  }
  const ours = [...links.keys(), ...ADD];
  for (const k of ours) {
    const [a, b] = k.split(' – ');
    const ka = [...kajOf.get(a)!];
    const kb = [...kajOf.get(b)!];
    if (ka.some((x) => kb.includes(x))) kajSplit.push(k);
    else if (!ka.some((x) => kb.some((y) => kajLinks.has([x, y].sort().join('|'))))) kajNew.push(k);
  }
  const ourSet = new Set(ours);
  for (const kl of kajLinks) {
    const [x, y] = kl.split('|');
    const pairs: string[] = [];
    for (const a of kajToOurs.get(x)!) for (const b of kajToOurs.get(y)!) if (a !== b) pairs.push(key(a, b));
    if (pairs.length && !pairs.some((p) => ourSet.has(p))) kajMissing.push(`${x} – ${y} (KAJ areas)`);
  }
  kajNew = kajNew.sort();
  kajSplit = kajSplit.sort();
  kajMissing = kajMissing.sort();
}

// Doubtful links: short, or only through a detached piece or land that is not a listed country.
const SHORT_KM = 20;
const doubtful = [...links].filter(([, l]) => l.km < SHORT_KM || !l.viaMain || !l.viaCountry).sort((x, y) => x[0].localeCompare(y[0]));
const reason = (l: Link) => [
  l.km < SHORT_KM ? `border under ${SHORT_KM} km` : '',
  !l.viaCountry ? 'only through land that is not a listed country' : !l.viaMain ? 'only through a detached piece' : '',
].filter(Boolean).join('; ');
const label = (k: string) => k.split(' – ').map(nameOf).join(' – ');
const km = (k: string) => (links.has(k) ? `${Math.round(links.get(k)!.km)} km` : 'added by the owner');

// src/maps/map140.ts
const rows = COUNTRIES.map((c) => `  { id: ${JSON.stringify(c.id)}, name: ${JSON.stringify(c.name)}, continent: ${JSON.stringify(c.continent)}, members: ${JSON.stringify(c.members)}, landNeighbours: ${JSON.stringify(neighbours.get(c.id))} },`);
writeFileSync(new URL('../src/maps/map140.ts', import.meta.url), [
  '// Made by scripts/map-build.ts from Natural Earth admin-0 v5.1.1 (public domain). Do not edit by hand.',
  '// The 140 countries of section 4.2 and their land neighbours from shared borders (review: docs/map140.md).',
  '',
  'export interface MapCountry {',
  '  id: string;',
  '  name: string;',
  '  continent: string;',
  '  /** The real countries it is made of (178 in all). */',
  '  members: string[];',
  '  /** Countries sharing a land border, plus the owner\'s added links. */',
  '  landNeighbours: string[];',
  '}',
  '',
  'export const map140: readonly MapCountry[] = [',
  ...rows,
  '];',
  '',
].join('\n'));

// docs/map140.md
const linkCount = links.size + ADD.length;
const lines = [
  '# Map of 140 countries (Phase 1, step 2)',
  '',
  'Made by `node scripts/map-build.ts --from data/raw/ne_10m_admin_0_countries.geojson --kaj <KAJ map100.ts>` from',
  'Natural Earth 1:10m admin-0 countries v5.1.1 (public domain). Do not edit by hand: change the lists in the script and run it again.',
  '',
  `**Totals:** ${COUNTRIES.length} countries · ${countryOf.size} real countries · ${linkCount} land links · `
    + `${COUNTRIES.filter((c) => !neighbours.get(c.id)!.length).length} countries with no land neighbour.`,
  '',
  '## For the owner to check',
  '',
  `### (a) Land links not in KAJ (${kajNew.length})`,
  '',
  ...(kajFile ? (kajNew.length ? kajNew.map((k) => `- ${label(k)} (${km(k)})`) : ['- none']) : ['- not compared (run with --kaj)']),
  '',
  `Links between countries that were one KAJ area (from the splits, for information): ${kajSplit.map(label).join('; ') || 'none'}.`,
  '',
  `### (b) Doubtful links (${doubtful.length})`,
  '',
  '| Link | Border | Why | Through |',
  '|---|---|---|---|',
  ...doubtful.map(([k, l]) => `| ${label(k)} | ${Math.round(l.km)} km | ${reason(l)} | ${[...l.via].sort().join('; ')} |`),
  '',
  `### (c) KAJ walking links that are not shared borders here (${kajMissing.length})`,
  '',
  ...(kajFile ? (kajMissing.length ? kajMissing.map((k) => `- ${k}`) : ['- none']) : ['- not compared (run with --kaj)']),
  '',
  '## Owner\'s decisions applied',
  '',
  `- Dropped: ${DROP.map(label).join('; ') || 'none yet'}`,
  `- Added: ${[...added].map(label).join('; ') || 'none yet'}`,
  '',
];
for (const continent of [EU, AS, AF, NA, SA, OC]) {
  const list = COUNTRIES.filter((c) => c.continent === continent);
  lines.push(`## ${continent} (${list.length})`, '', '| Country | Real countries | Land neighbours |', '|---|---|---|');
  for (const c of list) lines.push(`| ${c.name} | ${c.members.join(', ')} | ${neighbours.get(c.id)!.map(nameOf).join(', ') || '—'} |`);
  lines.push('');
}
lines.push(
  '## Drawn with a country, although not one of the 178',
  '',
  ...Object.entries(EXTRA).map(([place, id]) => `- ${place} → ${nameOf(id)}`),
  '',
  '## Left out (not one of the 178, not drawn)',
  '',
  `- ${[...new Set(leftOut)].sort().join(', ')}`,
  '',
);
writeFileSync(new URL('../docs/map140.md', import.meta.url), lines.join('\n'));

console.log(`map140: ${COUNTRIES.length} countries, ${countryOf.size} real countries, ${linkCount} land links`);
console.log(`(a) not in KAJ: ${kajNew.length} · splits: ${kajSplit.length} · (b) doubtful: ${doubtful.length} · (c) KAJ links missing: ${kajMissing.length}`);
console.log(`left out: ${new Set(leftOut).size} features · no land neighbour: ${COUNTRIES.filter((c) => !neighbours.get(c.id)!.length).length}`);
