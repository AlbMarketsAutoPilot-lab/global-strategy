// Phase 1, step 3: builds the code table of the 178 real countries.
//   node scripts/codes-build.ts --ne data/raw/ne_10m_admin_0_countries.geojson --wb data/raw/wb_countries.json
// Data, kept outside the repo (data/raw/):
//   Natural Earth 1:10m admin-0 countries, v5.1.1 (public domain), same file as step 2:
//     https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_10m_admin_0_countries.geojson
//   World Bank country list (CC BY 4.0): https://api.worldbank.org/v2/country?format=json&per_page=400
// Writes src/data/country-codes.ts (the table) and docs/country-codes.md (the owner's review page).
// Prints a short report: counts and every country where a code needed a fallback or the sources disagree.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { map140 } from '../src/maps/map140.ts';

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
};
const nePath = arg('--ne');
const wbPath = arg('--wb');
if (!nePath || !wbPath) throw new Error('Usage: node scripts/codes-build.ts --ne <ne_10m_admin_0_countries.geojson> --wb <wb_countries.json>');

// Natural Earth names that differ from ours (same list as scripts/map-build.ts).
const ALIASES: Record<string, string> = {
  'United States of America': 'United States', 'Republic of Serbia': 'Serbia', 'Ivory Coast': "Côte d'Ivoire",
  'Democratic Republic of the Congo': 'DR Congo', 'United Republic of Tanzania': 'Tanzania', eSwatini: 'Eswatini',
  'East Timor': 'Timor-Leste', 'The Bahamas': 'Bahamas', Vatican: 'Vatican City',
  'São Tomé and Principe': 'São Tomé and Príncipe',
};
// Owner's decisions (17 December 2026): Kosovo has no ISO code; use the World Bank's XKX.
const ISO_DECIDED: Record<string, string> = { Kosovo: 'XKX' };
// Not in the World Bank list; they contribute nothing (section 4.2).
const NO_WORLD_BANK = ['Vatican City', 'Western Sahara'];

const code = (v: unknown) => (typeof v === 'string' && /^[A-Z]{3}$/.test(v) ? v : null);

const mapIdOf = new Map<string, string>();
for (const c of map140) for (const m of c.members) mapIdOf.set(m, c.id);

const ne = new Map<string, any>();
for (const f of JSON.parse(readFileSync(nePath, 'utf8')).features) {
  const real = ALIASES[f.properties.ADMIN] ?? f.properties.ADMIN;
  if (mapIdOf.has(real)) ne.set(real, f.properties);
}

const wbList = JSON.parse(readFileSync(wbPath, 'utf8'))[1].filter((c: any) => c.region.value.trim() !== 'Aggregates');
const wbName = new Map<string, string>(wbList.map((c: any) => [c.id, c.name]));

const notes: string[] = [];
const rows: { name: string; mapId: string; iso3: string; worldBank: string | null; naturalEarth: string; wbName: string }[] = [];
for (const [name, mapId] of mapIdOf) {
  const p = ne.get(name);
  if (!p) { notes.push(`${name}: not found in Natural Earth`); continue; }
  let iso3: string | null = ISO_DECIDED[name] ?? code(p.ISO_A3);
  if (ISO_DECIDED[name]) notes.push(`${name}: ISO code set by the owner (${iso3}); Natural Earth ISO_A3 ${p.ISO_A3}, ADM0_A3 ${p.ADM0_A3}`);
  else if (!iso3) {
    iso3 = code(p.ISO_A3_EH);
    notes.push(`${name}: Natural Earth ISO_A3 is ${p.ISO_A3}; used ISO_A3_EH ${iso3}`);
  }
  if (!iso3) { notes.push(`${name}: no ISO code found`); continue; }
  if (code(p.ADM0_A3) && p.ADM0_A3 !== iso3) notes.push(`${name}: ISO ${iso3} but Natural Earth ADM0_A3 ${p.ADM0_A3} (not used)`);

  let worldBank: string | null = null;
  const neWb = code(p.WB_A3);
  if (neWb && wbName.has(neWb)) worldBank = neWb;
  else if (wbName.has(iso3)) worldBank = iso3;
  if (worldBank && worldBank !== iso3) notes.push(`${name}: World Bank code ${worldBank} differs from ISO ${iso3}`);
  if (neWb && worldBank !== neWb) notes.push(`${name}: Natural Earth WB_A3 ${neWb} is not in the World Bank list`);
  if (!worldBank) notes.push(`${name}: not in the World Bank list${NO_WORLD_BANK.includes(name) ? ' (expected, contributes nothing)' : ' — NOT EXPECTED'}`);
  else if (wbName.get(worldBank) !== name) notes.push(`${name}: World Bank name "${wbName.get(worldBank)}" (${worldBank})`);

  rows.push({ name, mapId, iso3, worldBank, naturalEarth: p.ADMIN, wbName: worldBank ? wbName.get(worldBank)! : '—' });
}
const isoCount = new Map<string, number>();
for (const r of rows) isoCount.set(r.iso3, (isoCount.get(r.iso3) ?? 0) + 1);
for (const [iso, n] of isoCount) if (n > 1) notes.push(`ISO ${iso} used ${n} times`);

// src/data/country-codes.ts
mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/country-codes.ts', import.meta.url), [
  '// Made by scripts/codes-build.ts from Natural Earth admin-0 v5.1.1 (public domain) and the World Bank',
  '// country list (CC BY 4.0). Do not edit by hand. The 178 real countries of section 4.2 (review: docs/country-codes.md).',
  '',
  'export interface CountryCode {',
  '  /** Name as in src/maps/map140.ts members. */',
  '  name: string;',
  '  /** The map country (of 140) it belongs to. */',
  '  mapId: string;',
  '  /** ISO 3166-1 alpha-3; Kosovo XKX (owner\'s decision). The key for all data steps. */',
  '  iso3: string;',
  '  /** World Bank WDI code; null when the World Bank has no data for it. */',
  '  worldBank: string | null;',
  '  /** ADMIN name in the Natural Earth admin-0 file. */',
  '  naturalEarth: string;',
  '}',
  '',
  'export const countryCodes: readonly CountryCode[] = [',
  ...rows.map((r) => `  { name: ${JSON.stringify(r.name)}, mapId: ${JSON.stringify(r.mapId)}, iso3: ${JSON.stringify(r.iso3)}, worldBank: ${JSON.stringify(r.worldBank)}, naturalEarth: ${JSON.stringify(r.naturalEarth)} },`),
  '];',
  '',
].join('\n'));

// docs/country-codes.md
writeFileSync(new URL('../docs/country-codes.md', import.meta.url), [
  '# Country codes of the 178 real countries (Phase 1, step 3)',
  '',
  'Made by `node scripts/codes-build.ts --ne data/raw/ne_10m_admin_0_countries.geojson --wb data/raw/wb_countries.json`',
  'from Natural Earth admin-0 v5.1.1 (public domain) and the World Bank country list (CC BY 4.0). Do not edit by hand.',
  '',
  '## Notes for the owner',
  '',
  ...notes.map((n) => `- ${n}`),
  '',
  '## Table',
  '',
  '| Country | Map country | ISO3 | World Bank | World Bank name | Natural Earth name |',
  '| --- | --- | --- | --- | --- | --- |',
  ...rows.map((r) => `| ${r.name} | ${r.mapId} | ${r.iso3} | ${r.worldBank ?? '—'} | ${r.wbName} | ${r.naturalEarth} |`),
  '',
].join('\n'));

console.log(`Countries: ${rows.length} of ${mapIdOf.size}; World Bank codes: ${rows.filter((r) => r.worldBank).length}; unique ISO: ${isoCount.size}`);
for (const n of notes) console.log(`- ${n}`);
