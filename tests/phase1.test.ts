// Final checks across all Phase 1 data (step 8): the map, the country table, the sea links and the review docs
// agree with each other. Part XIII acceptance test: every area has correct data; no economy or military imported.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countries140 } from '../src/data/countries140.ts';
import { map140 } from '../src/maps/map140.ts';
import { sea140 } from '../src/maps/sea140.ts';

const FIELDS = [
  'id', 'name', 'continent', 'members', 'population', 'landKm2', 'farmlandHa', 'waterKm3', 'fishT', 'forestKm2',
  'oilKbd', 'gasBcm', 'coalKt', 'ironOreKt', 'copperKt', 'bauxiteKt', 'rareEarthsT', 'lithiumT', 'uraniumTu',
  'coastal', 'coastlineKm', 'centreLat', 'centreLon',
];
const NUMBERS = FIELDS.slice(4).filter((k) => k !== 'coastal');
const doc = (f: string) => readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8');

test('only real-world data fields: nothing more (no economy, military, relations), nothing less', () => {
  for (const c of countries140) assert.deepEqual(Object.keys(c).sort(), [...FIELDS].sort(), c.id);
});

test('every number is finite and not negative; centres are valid coordinates; population and land above 0', () => {
  for (const c of countries140) {
    const r = c as unknown as Record<string, number>;
    for (const k of NUMBERS) {
      assert.ok(Number.isFinite(r[k]), `${c.id} ${k}`);
      if (!k.startsWith('centre')) assert.ok(r[k] >= 0, `${c.id} ${k}`);
    }
    assert.ok(Math.abs(c.centreLat) <= 90 && Math.abs(c.centreLon) <= 180, c.id);
    assert.ok(c.population > 0 && c.landKm2 > 0, c.id);
    assert.equal(c.coastal, c.coastlineKm > 0, `${c.id} coastal vs coastline`);
  }
});

test('map, country table and sea links name the same 140 countries the same way', () => {
  assert.equal(new Set(countries140.map((c) => c.id)).size, 140);
  map140.forEach((m, i) => {
    const c = countries140[i];
    assert.deepEqual([c.id, c.name, c.continent], [m.id, m.name, m.continent], m.id);
    assert.equal(sea140[i].id, m.id);
  });
});

test('every country can reach every other through land and sea links', () => {
  const links = new Map(map140.map((m, i) => [m.id, [...m.landNeighbours, ...sea140[i].seaNeighbours]]));
  const seen = new Set(['spain']);
  const queue = ['spain'];
  while (queue.length) for (const n of links.get(queue.shift()!)!) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  assert.equal(seen.size, 140, `cut off: ${map140.map((m) => m.id).filter((id) => !seen.has(id)).join(', ')}`);
});

test('the Totals lines in docs/map140.md and docs/sea140.md match the data', () => {
  let land = 0, lonely = 0, sea = 0;
  for (const m of map140) { land += m.landNeighbours.length; if (!m.landNeighbours.length) lonely++; }
  for (const s of sea140) sea += s.seaNeighbours.length;
  const coastal = countries140.filter((c) => c.coastal).length;
  const real = map140.reduce((n, m) => n + m.members.length, 0);
  assert.match(doc('map140.md'), new RegExp(`140 countries · ${real} real countries · ${land / 2} land links · ${lonely} countries`));
  const t = doc('sea140.md').match(/(\d+) coastal countries · (\d+) sea links from the rule[^·]* · (\d+) new added by the owner/)!;
  assert.equal(Number(t[1]), coastal);
  assert.equal(Number(t[2]) + Number(t[3]), sea / 2);
});

test('the Totals line in docs/countries140.md matches the data', () => {
  const multi = countries140.filter((c) => c.members.length > 1).length;
  const coastal = countries140.filter((c) => c.coastal).length;
  const people = countries140.reduce((n, c) => n + c.population, 0).toLocaleString('en-GB');
  assert.ok(doc('countries140.md').includes(
    `**Totals:** 140 countries · ${multi} combined · ${140 - multi} single-member · ${coastal} coastal · world population ${people}`));
});
