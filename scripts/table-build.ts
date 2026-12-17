// Phase 1, step 5: builds the per-country table of the 178 real countries, in real units (year 2024).
//   node scripts/table-build.ts
// Reads the files that scripts/sources-fetch.ts downloads into data/raw/ (see data/sources.json), plus the
// uranium table and the Kosovo figures of section 4.2 (farmland, coal, forest) (docs/master-concept.md).
// Writes src/data/countries-raw.ts (the table) and docs/countries-raw.md (the owner's review page).
// A value that a source should have but does not is null and is listed for the owner; nothing is guessed.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
// @ts-ignore: no types
import { topology } from 'topojson-server';
import { countryCodes } from '../src/data/country-codes.ts';

const RAW = 'data/raw';
const YEAR = '2024';
const unzip = (file: string, member?: string) =>
  execFileSync('unzip', ['-p', `${RAW}/${file}`, ...(member ? [member] : [])], { maxBuffer: 1 << 29 }).toString('utf8');

type Val = number | null;
interface Row {
  iso3: string; name: string; mapId: string;
  population: Val; landKm2: Val; farmlandHa: Val; waterKm3: Val; fishT: Val; forestKm2: Val;
  oilKbd: Val; gasBcm: Val; coalKt: Val;
  ironOreKt: Val; copperKt: Val; bauxiteKt: Val; rareEarthsT: Val; lithiumT: Val; uraniumTu: Val;
  coastal: boolean; coastlineKm: number; centreLat: number; centreLon: number;
}
type Field = Exclude<keyof Row, 'iso3' | 'name' | 'mapId' | 'coastal' | 'coastlineKm' | 'centreLat' | 'centreLon'>;

const missing: { name: string; field: string; source: string; hint: string }[] = [];
const notes: string[] = [];
// Section 4.2: Vatican City and Western Sahara contribute nothing.
const NOTHING = new Set(['VAT', 'ESH']);

// ---------- CSV ----------
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

// ---------- World Bank ----------
interface WbSeries { header: string[]; byCode: Map<string, string[]> }
function wbSeries(code: string): WbSeries {
  const list = execFileSync('unzip', ['-Z1', `${RAW}/wb_${code}.zip`]).toString().split('\n');
  const member = list.find((n) => n.startsWith('API_'));
  if (!member) throw new Error(`No data file in wb_${code}.zip`);
  const rows = parseCsv(unzip(`wb_${code}.zip`, member).replace(/^\uFEFF/, ''));
  const hi = rows.findIndex((r) => r[0] === 'Country Name');
  const byCode = new Map<string, string[]>();
  for (const r of rows.slice(hi + 1)) if (r[1]) byCode.set(r[1], r);
  return { header: rows[hi], byCode };
}
function latest(s: WbSeries, code: string, upTo: string): { year: string; value: number } | null {
  const r = s.byCode.get(code);
  if (!r) return null;
  for (let i = s.header.indexOf(upTo); i >= 4; i--) {
    if (r[i] !== undefined && r[i] !== '') return { year: s.header[i], value: Number(r[i]) };
  }
  return null;
}

// ---------- EIA ----------
const EIA_SERIES: Record<string, { field: Field; unit: string }> = {
  '57-1': { field: 'oilKbd', unit: 'TBPD' }, // Crude oil including lease condensate production
  '26-1': { field: 'gasBcm', unit: 'BCM' }, // Dry natural gas production
  '7-1': { field: 'coalKt', unit: 'MT' }, // Coal production, 1000 metric tons
};
const EIA_GEO: Record<string, string> = { XKX: 'XKS' };
const eia = new Map<string, [string, unknown][]>(); // "57-1:USA" -> data
for (const line of unzip('eia_INTL.zip').split('\n')) {
  const m = /^\{"series_id":"INTL\.(57-1|26-1|7-1)-([A-Z0-9]+)-(TBPD|BCM|MT)\.A"/.exec(line);
  if (!m || EIA_SERIES[m[1]].unit !== m[3]) continue;
  eia.set(`${m[1]}:${m[2]}`, JSON.parse(line).data ?? []);
}
let eiaDashes = 0;

// ---------- USGS ----------
const USGS: Record<string, { field: Field; detail: string; unit: string }> = {
  'IRON ORE': { field: 'ironOreKt', detail: 'Mine production: Usable ore', unit: 'thousand metric tons' },
  COPPER: { field: 'copperKt', detail: 'Mine production', unit: 'thousand metric tons' },
  'BAUXITE AND ALUMINA': { field: 'bauxiteKt', detail: 'Bauxite, mine production', unit: 'thousand metric dry tons' },
  'RARE EARTHS': { field: 'rareEarthsT', detail: 'Mine production', unit: 'metric tons' },
  LITHIUM: { field: 'lithiumT', detail: 'Mine production', unit: 'metric tons' },
};
const USGS_NAMES: Record<string, string> = {
  Burma: 'Myanmar', 'Congo (Kinshasa)': 'DR Congo', 'Korea, Republic of': 'South Korea',
};
const usgs = new Map<string, string>(); // "ironOreKt:Brazil" -> raw value
for (const r of parseCsv(readFileSync(`${RAW}/MCS2026_Commodities_Data.csv`, 'latin1'))) {
  const s = USGS[r[0]];
  if (!s || r[5] !== s.detail || !r[1].includes('World') || r[7] !== YEAR) continue;
  if (r[6] !== s.unit) throw new Error(`USGS ${r[0]}: unit ${r[6]}`);
  if (r[3] === 'Other countries' || r[3] === 'World total') continue;
  const name = USGS_NAMES[r[3]] ?? r[3];
  if (!countryCodes.some((c) => c.name === name)) throw new Error(`USGS country not in our list: ${r[3]}`);
  usgs.set(`${s.field}:${name}`, r[8]);
}
let usgsBlanks = 0;

// ---------- Uranium (section 4.2) ----------
const doc = readFileSync('docs/master-concept.md', 'utf8');
const uSection = doc.slice(doc.indexOf('Uranium limits (tU per year)'), doc.indexOf('Licences: closed by the owner'));
const uranium = new Map<string, number>();
for (const m of uSection.matchAll(/^\| ([^|]+?) \| ([\d,]+) \| ([\d,.]+) \|$/gm)) {
  const name = m[1];
  if (!countryCodes.some((c) => c.name === name)) throw new Error(`Uranium country not in our list: ${name}`);
  const limit = Number(m[2].replace(/,/g, '')) / 50;
  if (Math.abs(limit - Number(m[3].replace(/,/g, ''))) > 0.051) throw new Error(`Uranium ${name}: ÷ 50 differs from the doc`);
  uranium.set(name, Math.round(limit * 100) / 100);
}
if (uranium.size !== 33) throw new Error(`${uranium.size} uranium countries, not 33`);

// ---------- Natural Earth: coastline and centre ----------
const ne = JSON.parse(readFileSync(`${RAW}/ne_10m_admin_0_countries.geojson`, 'utf8'));
const feats: any[] = ne.features.filter((f: any) => f.geometry);
// All features in one topology, so borders with territories outside our list are not counted as coast.
const topo = topology({ c: { type: 'FeatureCollection', features: feats } }, 1e5);
const geoms: any[] = topo.objects.c.geometries;
const [sx, sy] = topo.transform.scale;
const [tx, ty] = topo.transform.translate;
const arcUsers = new Map<number, number>();
const arcsOf = (g: any): number[] => (g.type === 'Polygon' ? g.arcs.flat() : (g.arcs ?? []).flat(2));
for (const g of geoms) for (const a of arcsOf(g)) { const k = a < 0 ? ~a : a; arcUsers.set(k, (arcUsers.get(k) ?? 0) + 1); }
function arcKm(arc: number[][]): number {
  let x = 0; let y = 0; let km = 0; let prev: number[] | null = null;
  for (const [dx, dy] of arc) {
    x += dx; y += dy;
    const p = [x * sx + tx, y * sy + ty];
    // Skip the cut along the 180° line (Russia, Fiji): it is not coast.
    if (prev && !(Math.abs(p[0]) > 179.999 && Math.abs(prev[0]) > 179.999)) {
      const r = Math.PI / 180;
      const h = Math.sin(((p[1] - prev[1]) * r) / 2) ** 2
        + Math.cos(prev[1] * r) * Math.cos(p[1] * r) * Math.sin(((p[0] - prev[0]) * r) / 2) ** 2;
      km += 2 * 6371 * Math.asin(Math.sqrt(h));
    }
    prev = p;
  }
  return km;
}
const coastKm = new Map<string, number>();
feats.forEach((f, i) => {
  let km = 0;
  for (const a of new Set(arcsOf(geoms[i]).map((a) => (a < 0 ? ~a : a)))) if (arcUsers.get(a) === 1) km += arcKm(topo.arcs[a]);
  coastKm.set(f.properties.ADMIN, km);
});
// Centre: area centre of the country's largest piece (sinusoidal equal-area projection), so overseas
// pieces (Alaska, French Guiana) do not pull it into the sea.
function polyStats(poly: number[][][]): { area: number; lat: number; lon: number } {
  const lon0 = poly[0][0][0];
  let A = 0; let X = 0; let Y = 0;
  poly.forEach((ring, ri) => {
    const pts = ring.map(([lon, lat]) => {
      let d = lon - lon0; if (d > 180) d -= 360; if (d < -180) d += 360;
      return [d * Math.cos((lat * Math.PI) / 180), lat];
    });
    let a = 0; let cx = 0; let cy = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const cr = pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
      a += cr; cx += (pts[i][0] + pts[i + 1][0]) * cr; cy += (pts[i][1] + pts[i + 1][1]) * cr;
    }
    a /= 2;
    const w = ri === 0 ? Math.abs(a) : -Math.abs(a);
    if (a !== 0) { A += w; X += (cx / (6 * a)) * w; Y += (cy / (6 * a)) * w; }
  });
  const lat = Y / A;
  let lon = lon0 + X / A / Math.cos((lat * Math.PI) / 180);
  if (lon > 180) lon -= 360; if (lon < -180) lon += 360;
  return { area: A * 111.32 * 110.57, lat, lon };
}
const centre = new Map<string, { lat: number; lon: number; mainShare: number }>();
for (const f of feats) {
  const polys: number[][][][] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const st = polys.map(polyStats);
  const total = st.reduce((s, p) => s + p.area, 0);
  const main = st.reduce((b, p) => (p.area > b.area ? p : b));
  centre.set(f.properties.ADMIN, { lat: main.lat, lon: main.lon, mainShare: main.area / total });
}

// ---------- Build the rows ----------
const wb = {
  population: wbSeries('SP.POP.TOTL'), landKm2: wbSeries('AG.LND.TOTL.K2'), farmlandHa: wbSeries('AG.LND.ARBL.HA'),
  waterKm3: wbSeries('ER.H2O.INTR.K3'), fishT: wbSeries('ER.FSH.CAPT.MT'), forestKm2: wbSeries('AG.LND.FRST.K2'),
};
const wbCode: Record<string, string> = {
  population: 'SP.POP.TOTL', landKm2: 'AG.LND.TOTL.K2', farmlandHa: 'AG.LND.ARBL.HA',
  waterKm3: 'ER.H2O.INTR.K3', fishT: 'ER.FSH.CAPT.MT', forestKm2: 'AG.LND.FRST.K2',
};
const waterYears = new Map<string, number>();
const landlockedFish: string[] = [];
const rows: Row[] = [];

for (const c of countryCodes) {
  const ne = c.naturalEarth;
  if (!coastKm.has(ne)) throw new Error(`Natural Earth: ${ne} not found`);
  const km = Math.round(coastKm.get(ne)!);
  const ce = centre.get(ne)!;
  if (ce.mainShare < 0.8) notes.push(`${c.name}: centre from its largest piece (${Math.round(ce.mainShare * 100)}% of its land).`);
  const row: any = { iso3: c.iso3, name: c.name, mapId: c.mapId };
  const set = (field: Field, v: Val, source: string, hint = '') => {
    row[field] = v;
    if (v === null) missing.push({ name: c.name, field, source, hint });
  };

  // World Bank items
  for (const field of Object.keys(wb) as (keyof typeof wb)[]) {
    if (NOTHING.has(c.iso3)) { row[field] = 0; continue; }
    const s = wb[field];
    const v = latest(s, c.worldBank!, YEAR);
    if (field === 'waterKm3') {
      if (v) waterYears.set(v.year, (waterYears.get(v.year) ?? 0) + 1);
      set(field, v ? v.value : null, `World Bank ${wbCode[field]}`, v ? '' : 'no value in any year');
    } else if (v && v.year === YEAR) set(field, v.value, '');
    else set(field, null, `World Bank ${wbCode[field]}`, v ? `latest: ${v.value.toLocaleString('en')} (${v.year})` : 'no value in any year');
  }
  // Owner-supplied Kosovo farmland (section 4.2)
  if (c.iso3 === 'XKX') {
    const i = missing.findIndex((m) => m.name === c.name && m.field === 'farmlandHa');
    if (i >= 0) missing.splice(i, 1);
    row.farmlandHa = 189131;
  }
  // Fish: landlocked countries 0 (section 4.2)
  if (km === 0 && row.fishT !== 0) {
    if (row.fishT !== null) landlockedFish.push(`${c.name} (${Math.round(row.fishT).toLocaleString('en')} t)`);
    const i = missing.findIndex((m) => m.name === c.name && m.field === 'fishT');
    if (i >= 0) missing.splice(i, 1);
    row.fishT = 0;
  }

  // EIA items
  for (const [sid, s] of Object.entries(EIA_SERIES)) {
    if (NOTHING.has(c.iso3)) { row[s.field] = 0; continue; }
    const data = eia.get(`${sid}:${EIA_GEO[c.iso3] ?? c.iso3}`);
    if (!data) { row[s.field] = 0; continue; } // not named by the source
    const d = data.find((x) => x[0] === YEAR);
    if (d && typeof d[1] === 'number') row[s.field] = d[1];
    else if (d && d[1] === '--') { row[s.field] = 0; eiaDashes++; }
    else {
      const prev = data.find((x) => typeof x[1] === 'number' && x[0] < YEAR);
      set(s.field, null, `EIA ${sid} (${d ? String(d[1]) : 'no 2024'})`, prev ? `latest: ${prev[1]} (${prev[0]})` : '');
    }
  }
  // Owner-supplied Kosovo coal: 8.07 million tonnes (section 4.2)
  if (c.iso3 === 'XKX') {
    if (typeof row.coalKt === 'number') notes.push(`Kosovo coal: EIA gives ${Math.round(row.coalKt).toLocaleString('en')} thousand t for 2024; the owner's 8,070 is used.`);
    const i = missing.findIndex((m) => m.name === c.name && m.field === 'coalKt');
    if (i >= 0) missing.splice(i, 1);
    row.coalKt = 8070;
  }

  // USGS items
  for (const s of Object.values(USGS)) {
    const raw = usgs.get(`${s.field}:${c.name}`);
    if (raw === undefined || NOTHING.has(c.iso3)) row[s.field] = 0; // not named: 0
    else if (raw === '' || /^[^\x00-\x7F]$/.test(raw)) { row[s.field] = 0; usgsBlanks++; } // a dash (none)
    else if (/^[\d,.]+$/.test(raw)) row[s.field] = Number(raw.replace(/,/g, ''));
    else set(s.field, null, `USGS MCS 2026 (value "${raw}")`, raw === 'W' ? 'withheld by USGS' : '');
  }

  row.uraniumTu = uranium.get(c.name) ?? 0;
  row.coastal = km > 0;
  row.coastlineKm = km;
  row.centreLat = Math.round(ce.lat * 1000) / 1000;
  row.centreLon = Math.round(ce.lon * 1000) / 1000;
  rows.push(row as Row);
}

// ---------- Owner's decisions on the missing values (17 December 2026) ----------
// A number, or 'latest' = the latest earlier year the source has.
const DECISIONS: { name: string; field: Field; value: number | 'latest'; why: string }[] = [
  ...['Monaco', 'Liechtenstein', 'San Marino', 'Greenland', 'Kosovo', 'Montenegro', 'Seychelles'].map((name) => ({
    name, field: 'waterKm3' as Field, value: 0, why: 'no source value; 0',
  })),
  { name: 'Monaco', field: 'farmlandHa', value: 0, why: 'no source value; 0' },
  { name: 'Monaco', field: 'forestKm2', value: 0, why: 'no source value; 0' },
  { name: 'Greenland', field: 'farmlandHa', value: 0, why: 'no source value; 0' },
  { name: 'Kosovo', field: 'landKm2', value: 10887, why: 'official land area' },
  { name: 'Kosovo', field: 'forestKm2', value: 4810, why: 'owner-supplied: 4,810 km² of forest' },
  { name: 'Kosovo', field: 'oilKbd', value: 0, why: 'EIA has no oil figures for Kosovo' },
  { name: 'Afghanistan', field: 'gasBcm', value: 'latest', why: 'latest year' },
  { name: 'United States', field: 'bauxiteKt', value: 0, why: 'withheld by USGS; 0' },
  { name: 'United States', field: 'lithiumT', value: 0, why: 'withheld by USGS; 0' },
  { name: 'Nicaragua', field: 'landKm2', value: 'latest', why: 'latest year' },
  { name: 'Nicaragua', field: 'farmlandHa', value: 'latest', why: 'latest year' },
  { name: 'Nicaragua', field: 'forestKm2', value: 'latest', why: 'latest year' },
];
const decided: { name: string; field: string; value: number; why: string }[] = [];
for (const d of DECISIONS) {
  const i = missing.findIndex((m) => m.name === d.name && m.field === d.field);
  if (i < 0) throw new Error(`Decision for ${d.name} ${d.field}, but it is not missing`);
  const m = missing.splice(i, 1)[0];
  let value: number;
  let why = d.why;
  if (d.value === 'latest') {
    const h = /latest: ([\d,.]+) \((\d{4})\)/.exec(m.hint);
    if (!h) throw new Error(`No latest value for ${d.name} ${d.field}`);
    value = Number(h[1].replace(/,/g, ''));
    why = `latest year (${h[2]})`;
  } else value = d.value;
  (rows.find((r) => r.name === d.name) as any)[d.field] = value;
  decided.push({ name: d.name, field: d.field, value, why });
}

// ---------- Write ----------
const FIELDS: [keyof Row, string][] = [
  ['population', 'people'], ['landKm2', 'land area, km²'], ['farmlandHa', 'arable land, ha'],
  ['waterKm3', 'renewable internal fresh water, km³ per year (latest year)'], ['fishT', 'capture fisheries, tonnes'],
  ['forestKm2', 'forest area, km² (timber = forest km² × the timber factor in src/game/settings.ts)'], ['oilKbd', 'crude oil incl. lease condensate, thousand barrels per day'],
  ['gasBcm', 'dry natural gas, billion m³'], ['coalKt', 'coal, thousand tonnes'], ['ironOreKt', 'iron ore (usable ore), thousand tonnes'],
  ['copperKt', 'copper mine production, thousand tonnes'], ['bauxiteKt', 'bauxite, thousand dry tonnes'],
  ['rareEarthsT', 'rare earths mine production, tonnes'], ['lithiumT', 'lithium mine production, tonnes'],
  ['uraniumTu', 'uranium limit, tU per year (cumulative ÷ 50)'], ['coastal', 'has coast'],
  ['coastlineKm', 'coastline, km (Natural Earth 1:10m)'], ['centreLat', 'centre latitude'], ['centreLon', 'centre longitude'],
];
const num = (v: unknown) => (typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : String(v));
let ts = `// Made by scripts/table-build.ts from the files in data/sources.json. Do not edit by hand.
// The 178 real countries in real units, year ${YEAR} (review: docs/countries-raw.md). null = missing, listed for the owner.

export interface CountryRaw {
  iso3: string;
  name: string;
  /** The map country (of 140) it belongs to. */
  mapId: string;
${FIELDS.map(([k, d]) => `  /** ${d} */\n  ${k}: ${k === 'coastal' ? 'boolean' : ['coastlineKm', 'centreLat', 'centreLon'].includes(k) ? 'number' : 'number | null'};`).join('\n')}
}

export const countriesRaw: readonly CountryRaw[] = [
`;
for (const r of rows) {
  ts += `  { iso3: "${r.iso3}", name: ${JSON.stringify(r.name)}, mapId: "${r.mapId}", ${FIELDS.map(([k]) => `${k}: ${num(r[k])}`).join(', ')} },\n`;
}
ts += `];

/** Values the sources should have but do not; the owner decides each one. */
export const missingValues: readonly { name: string; field: string; source: string; hint: string }[] = ${JSON.stringify(missing, null, 2)};
`;
writeFileSync('src/data/countries-raw.ts', ts);

const short: [keyof Row, string][] = [
  ['population', 'Population'], ['landKm2', 'Land km²'], ['farmlandHa', 'Farmland ha'], ['waterKm3', 'Water km³'],
  ['fishT', 'Fish t'], ['forestKm2', 'Forest km²'], ['oilKbd', 'Oil kb/d'], ['gasBcm', 'Gas bcm'], ['coalKt', 'Coal kt'],
  ['ironOreKt', 'Iron ore kt'], ['copperKt', 'Copper kt'], ['bauxiteKt', 'Bauxite kt'], ['rareEarthsT', 'Rare earths t'],
  ['lithiumT', 'Lithium t'], ['uraniumTu', 'Uranium tU'], ['coastlineKm', 'Coast km'], ['centreLat', 'Lat'], ['centreLon', 'Lon'],
];
const fmt = (v: unknown) => (v === null ? '**missing**' : typeof v === 'number' ? (Math.round(v * 10) / 10).toLocaleString('en') : String(v));
const md = [
  '# Per-country table, real units (Phase 1, step 5)',
  '',
  'Made by `node scripts/table-build.ts` from the files recorded in `data/sources.json` and the owner-supplied figures of section 4.2.',
  `Year ${YEAR}; fresh water is the latest year (counts: ${[...waterYears].sort().map(([y, n]) => `${y}: ${n}`).join(', ')}).`,
  '',
  '## Method',
  '',
  '- Units: see the column names and `src/data/countries-raw.ts`.',
  '- Countries not named by EIA or USGS get 0. EIA "--" counts as 0 ' + `(${eiaDashes} values); a dash or blank in USGS production counts as 0 (${usgsBlanks} values).`,
  '- Vatican City and Western Sahara contribute nothing (all 0). Kosovo: population from the World Bank, farmland 189,131 ha, coal 8,070 thousand t and forest 4,810 km² from the owner.',
  '- Coast: edges of the Natural Earth shapes not shared with any other shape (the 180° cut is skipped). Landlocked countries get fish 0.',
  '- Centre: area centre of the largest piece of each country (accepted by the owner).',
  '',
  `## Missing values for the owner (${missing.length})`,
  '',
  '| Country | Item | Source | Hint |',
  '| --- | --- | --- | --- |',
  ...missing.map((m) => `| ${m.name} | ${m.field} | ${m.source} | ${m.hint} |`),
  '',
  `## Owner's decisions, 17 December 2026 (${decided.length})`,
  '',
  '| Country | Item | Value | Why |',
  '| --- | --- | ---: | --- |',
  ...decided.map((d) => `| ${d.name} | ${d.field} | ${d.value.toLocaleString('en')} | ${d.why} |`),
  '',
  '## Notes',
  '',
  '- The Caspian shore counts as coast (Kazakhstan, Turkmenistan, Azerbaijan are coastal), accepted by the owner.',
  `- Landlocked, World Bank fish set to 0 (${landlockedFish.length}): ${landlockedFish.join(', ') || 'none'}.`,
  ...notes.map((n) => `- ${n}`),
  '',
  '## Table',
  '',
  `| Country | Map country | ${short.map(([, h]) => h).join(' | ')} |`,
  `| --- | --- | ${short.map(() => '---:').join(' | ')} |`,
  ...rows.map((r) => `| ${r.name} | ${r.mapId} | ${short.map(([k]) => fmt(r[k])).join(' | ')} |`),
  '',
].join('\n');
writeFileSync('docs/countries-raw.md', md);

console.log(`Wrote src/data/countries-raw.ts and docs/countries-raw.md: ${rows.length} countries, ${missing.length} missing values.`);
console.log(`Coastal: ${rows.filter((r) => r.coastal).length}, landlocked: ${rows.filter((r) => !r.coastal).length}. Landlocked fish set to 0: ${landlockedFish.length}.`);
