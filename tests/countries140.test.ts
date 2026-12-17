// Checks the generated table of the 140 map countries (Phase 1, step 6). Needs no downloaded data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countries140 } from '../src/data/countries140.ts';
import { countriesRaw } from '../src/data/countries-raw.ts';
import { map140 } from '../src/maps/map140.ts';

const SUMMED = [
  'population', 'landKm2', 'farmlandHa', 'waterKm3', 'fishT', 'forestKm2', 'oilKbd', 'gasBcm', 'coalKt',
  'ironOreKt', 'copperKt', 'bauxiteKt', 'rareEarthsT', 'lithiumT', 'uraniumTu', 'coastlineKm',
] as const;
const NOTHING = new Set(['Vatican City', 'Western Sahara']);
const raw = (name: string) => countriesRaw.find((c) => c.name === name)!;
const by = (id: string) => countries140.find((c) => c.id === id)!;

test('140 rows, same ids, order and members as map140', () => {
  assert.equal(countries140.length, 140);
  map140.forEach((m, i) => {
    assert.equal(countries140[i].id, m.id);
    assert.deepEqual(countries140[i].members, m.members, m.id);
  });
});

test('each value is the sum of its members (Vatican City and Western Sahara left out)', () => {
  for (const c of countries140) {
    for (const k of SUMMED) {
      let s = 0;
      for (const n of c.members) if (!NOTHING.has(n)) s += raw(n)[k] ?? 0;
      assert.ok(Math.abs(c[k] - s) < 0.01, `${c.id} ${k}`);
    }
  }
});

test('world totals match the 178-country table', () => {
  for (const k of SUMMED) {
    let a = 0, b = 0;
    for (const c of countries140) a += c[k];
    for (const r of countriesRaw) if (!NOTHING.has(r.name)) b += r[k] ?? 0;
    assert.ok(Math.abs(a - b) < 0.5, k);
  }
});

test('coastal if any member is (Western Sahara left out)', () => {
  for (const c of countries140) {
    const any = c.members.some((n) => !NOTHING.has(n) && raw(n).coastal);
    assert.equal(c.coastal, any, c.id);
  }
  assert.equal(by('morocco').coastlineKm, raw('Morocco').coastlineKm);
});

test('centre lies between the members\u2019 centres; single members keep theirs', () => {
  for (const c of countries140) {
    const ms = c.members.filter((n) => !NOTHING.has(n)).map(raw);
    const lats = ms.map((r) => r.centreLat), lons = ms.map((r) => r.centreLon);
    assert.ok(c.centreLat >= Math.min(...lats) - 0.001 && c.centreLat <= Math.max(...lats) + 0.001, c.id);
    assert.ok(c.centreLon >= Math.min(...lons) - 0.001 && c.centreLon <= Math.max(...lons) + 0.001, c.id);
    if (ms.length === 1) assert.deepEqual([c.centreLat, c.centreLon], [ms[0].centreLat, ms[0].centreLon], c.id);
  }
});

test('Denmark & Greenland centre sits near Denmark', () => {
  const d = by('denmark');
  assert.ok(Math.abs(d.centreLat - raw('Denmark').centreLat) < 1);
  assert.ok(Math.abs(d.centreLon - raw('Denmark').centreLon) < 2);
});
