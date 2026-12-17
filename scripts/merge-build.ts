// Phase 1, step 6: combines the 178 real countries into the 140 map countries (section 4.2).
//   node scripts/merge-build.ts
// Reads src/data/countries-raw.ts and src/maps/map140.ts; needs no downloaded data.
// Writes src/data/countries140.ts (the table) and docs/countries140.md (the owner's review page).
// Rules: values are added up; coastal if any member is; centre = members' centres averaged with population as
// the weight. Vatican City and Western Sahara contribute nothing, coastline included (owner, 17 December 2026).
import { writeFileSync } from 'node:fs';
import { countriesRaw, type CountryRaw } from '../src/data/countries-raw.ts';
import { map140 } from '../src/maps/map140.ts';

const SUMMED = [
  'population', 'landKm2', 'farmlandHa', 'waterKm3', 'fishT', 'forestKm2', 'oilKbd', 'gasBcm', 'coalKt',
  'ironOreKt', 'copperKt', 'bauxiteKt', 'rareEarthsT', 'lithiumT', 'uraniumTu', 'coastlineKm',
] as const;
type Summed = (typeof SUMMED)[number];
const NOTHING = new Set(['VAT', 'ESH']);
const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

interface Row {
  id: string; name: string; continent: string; members: string[];
  sums: Record<Summed, number>; coastal: boolean; centreLat: number; centreLon: number;
}

const rows: Row[] = [];
for (const m of map140) {
  const members: CountryRaw[] = [];
  for (const name of m.members) {
    const r = countriesRaw.find((c) => c.name === name);
    if (!r) throw new Error(`${m.id}: member ${name} not in countries-raw.ts`);
    if (r.mapId !== m.id) throw new Error(`${name}: mapId ${r.mapId}, expected ${m.id}`);
    if (!NOTHING.has(r.iso3)) members.push(r);
  }
  const sums = {} as Record<Summed, number>;
  for (const k of SUMMED) {
    let s = 0;
    for (const r of members) {
      const v = r[k];
      if (v === null) throw new Error(`${r.name} ${k} is missing`);
      s += v;
    }
    sums[k] = round(s, 3);
  }
  let coastal = false;
  let w = 0, lat = 0, lon = 0;
  for (const r of members) {
    if (r.coastal) coastal = true;
    const p = r.population ?? 0;
    w += p; lat += r.centreLat * p; lon += r.centreLon * p;
  }
  if (w <= 0) throw new Error(`${m.id}: no population to weight the centre`);
  rows.push({
    id: m.id, name: m.name, continent: m.continent, members: m.members,
    sums, coastal, centreLat: round(lat / w, 3), centreLon: round(lon / w, 3),
  });
}

// ---------- src/data/countries140.ts ----------
const q = (s: string) => JSON.stringify(s);
const lines = rows.map((r) =>
  `  { id: ${q(r.id)}, name: ${q(r.name)}, continent: ${q(r.continent)}, members: [${r.members.map(q).join(',')}], ` +
  SUMMED.filter((k) => k !== 'coastlineKm').map((k) => `${k}: ${r.sums[k]}`).join(', ') +
  `, coastal: ${r.coastal}, coastlineKm: ${r.sums.coastlineKm}, centreLat: ${r.centreLat}, centreLon: ${r.centreLon} },`);

writeFileSync('src/data/countries140.ts', `// Made by scripts/merge-build.ts from src/data/countries-raw.ts and src/maps/map140.ts. Do not edit by hand.
// The 140 map countries in real units, year 2024 (review: docs/countries140.md). Section 4.2: values added up,
// coastal if any member is, centre weighted by population; Vatican City and Western Sahara contribute nothing.

export interface Country140 {
  id: string;
  name: string;
  continent: string;
  /** The real countries it is made of. */
  members: string[];
  /** people */
  population: number;
  /** land area, km² */
  landKm2: number;
  /** arable land, ha */
  farmlandHa: number;
  /** renewable internal fresh water, km³ per year */
  waterKm3: number;
  /** capture fisheries, tonnes */
  fishT: number;
  /** forest area, km² (timber = forest km² × the timber factor in src/game/settings.ts) */
  forestKm2: number;
  /** crude oil incl. lease condensate, thousand barrels per day */
  oilKbd: number;
  /** dry natural gas, billion m³ */
  gasBcm: number;
  /** coal, thousand tonnes */
  coalKt: number;
  /** iron ore (usable ore), thousand tonnes */
  ironOreKt: number;
  /** copper mine production, thousand tonnes */
  copperKt: number;
  /** bauxite, thousand dry tonnes */
  bauxiteKt: number;
  /** rare earths mine production, tonnes */
  rareEarthsT: number;
  /** lithium mine production, tonnes */
  lithiumT: number;
  /** uranium limit, tU per year (cumulative ÷ 50) */
  uraniumTu: number;
  /** has coast (any member) */
  coastal: boolean;
  /** coastline, km (Natural Earth 1:10m) */
  coastlineKm: number;
  /** centre latitude, population-weighted */
  centreLat: number;
  /** centre longitude, population-weighted */
  centreLon: number;
}

export const countries140: readonly Country140[] = [
${lines.join('\n')}
];
`);

// ---------- docs/countries140.md ----------
const fmt = (v: number) => v.toLocaleString('en-GB', { maximumFractionDigits: 3 });
const multi = rows.filter((r) => r.members.length > 1);
const single = rows.filter((r) => r.members.length === 1);
const head = '| Country | Members | Population | Land km² | Coastal | Coast km | Centre |\n| --- | --- | --- | --- | --- | --- | --- |';
const line = (r: Row) =>
  `| ${r.name} | ${r.members.join(', ')} | ${fmt(r.sums.population)} | ${fmt(r.sums.landKm2)} | ${r.coastal ? 'yes' : 'no'} | ${fmt(r.sums.coastlineKm)} | ${r.centreLat}, ${r.centreLon} |`;

writeFileSync('docs/countries140.md', `# The 140 map countries, real units (Phase 1, step 6)

Made by \`node scripts/merge-build.ts\` from \`src/data/countries-raw.ts\` and \`src/maps/map140.ts\`. Full values: \`src/data/countries140.ts\`.

**Totals:** ${rows.length} countries · ${multi.length} combined · ${single.length} single-member · ${rows.filter((r) => r.coastal).length} coastal · world population ${fmt(rows.reduce((n, r) => n + r.sums.population, 0))}

## Method (section 4.2)

- Added up: population, land area, coastline and the 13 resource values (forest in km²; timber = forest × the timber factor in src/game/settings.ts).
- Coastal: yes if any member country is coastal.
- Centre: members' centres averaged with population as the weight (no combined country crosses the 180° line).
- Vatican City and Western Sahara contribute nothing; Western Sahara's 75 km of coastline is left out too (owner, 17 December 2026).

## Combined countries (${multi.length})

${head}
${multi.map(line).join('\n')}

## Single-member countries (${single.length}), values as in the 178-country table

${head}
${single.map(line).join('\n')}
`);

console.log(`countries140: ${rows.length} rows (${multi.length} combined). World population ${fmt(rows.reduce((s, r) => s + r.sums.population, 0))}.`);
