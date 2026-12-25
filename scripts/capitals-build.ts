// Phase 12, step 5: the capitals of the 140 countries for the test page.
//   node scripts/capitals-build.ts --from data/raw/ne_10m_populated_places_simple.geojson
// Natural Earth's class "Admin-0 capital"; a country of several real countries has the capital of the one with most people.
// Written to src/page/capitals.ts with the place on the same map as shapes.ts, and to src/maps/capitals140.ts with latitude and longitude for the rules
// (who attacks first, Phase 12 step 9b).
import { readFileSync, writeFileSync } from 'node:fs';
import { countriesRaw } from '../src/data/countries-raw.ts';
import { map140 } from '../src/maps/map140.ts';
import { ALIASES } from './map-names.ts';
import { project } from './projection.ts';

/** Countries with several capitals in the source (owner, 23 December 2026). */
const CHOSEN: Record<string, string> = { 'South Africa': 'Pretoria', Bolivia: 'Sucre', Myanmar: 'Naypyidaw', "Côte d'Ivoire": 'Yamoussoukro' };
/** Names that only this file writes differently. */
const NAMES: Record<string, string> = { 'Guinea Bissau': 'Guinea-Bissau', 'Congo (Brazzaville)': 'Republic of the Congo', 'Congo (Kinshasa)': 'DR Congo' };

const at = process.argv.indexOf('--from');
if (at < 0 || !process.argv[at + 1]) throw new Error('Usage: node scripts/capitals-build.ts --from <ne_10m_populated_places_simple.geojson>');
const places = JSON.parse(readFileSync(process.argv[at + 1], 'utf8')).features.filter((f: any) => f.properties.featurecla === 'Admin-0 capital');

const problems: string[] = [];
const lines: string[] = [];
const places140: string[] = [];
for (const c of map140) {
  const members = countriesRaw.filter((r) => c.members.includes(r.name)).sort((a, b) => (b.population ?? 0) - (a.population ?? 0));
  if (members.length !== c.members.length) problems.push(`${c.id}: members ${c.members.join(', ')}`);
  const member = members[0]?.name ?? c.name;
  const found = places.filter((f: any) => {
    const admin: string = f.properties.adm0name;
    return (NAMES[admin] ?? ALIASES[admin] ?? admin) === member && (CHOSEN[member] ?? f.properties.name) === f.properties.name;
  });
  if (found.length !== 1) { problems.push(`${c.id} (${member}): ${found.map((f: any) => f.properties.name).join(', ') || 'none'}`); continue; }
  const [lon, lat] = found[0].geometry.coordinates;
  places140.push(`  ${JSON.stringify(c.id)}: [${Math.round(lat * 1000) / 1000}, ${Math.round(lon * 1000) / 1000}],`);
  const [x, y] = project(lon, lat).map((n) => Math.round(n * 10) / 10);
  lines.push(`  ${JSON.stringify(c.id)}: { name: ${JSON.stringify(found[0].properties.name)}, x: ${x}, y: ${y} },`);
}
if (problems.length > 0) throw new Error(`Not exactly one capital:\n${problems.join('\n')}`);
writeFileSync(new URL('../src/page/capitals.ts', import.meta.url), [
  '// Made by scripts/capitals-build.ts from Natural Earth populated places v5.1.1 (public domain). Do not edit by hand.',
  '// The capitals of the 140 countries, on the same map as shapes.ts.',
  '',
  'export interface Capital { name: string; x: number; y: number }',
  '',
  'export const capitals: Readonly<Record<string, Capital>> = {',
  ...lines,
  '};',
  '',
].join('\n'));
writeFileSync(new URL('../src/maps/capitals140.ts', import.meta.url), [
  '// Made by scripts/capitals-build.ts from Natural Earth populated places v5.1.1 (public domain). Do not edit by hand.',
  '// Latitude and longitude of the capitals of the 140 countries, in degrees.',
  '',
  'export const capitals140: Readonly<Record<string, readonly [lat: number, lon: number]>> = {',
  ...places140,
  '};',
  '',
].join('\n'));
console.log(`${lines.length} capitals`);
