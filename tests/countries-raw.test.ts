// Checks the generated per-country table in real units (Phase 1, step 5). Needs no downloaded data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countriesRaw, missingValues } from '../src/data/countries-raw.ts';
import { countryCodes } from '../src/data/country-codes.ts';

const by = (name: string) => countriesRaw.find((c) => c.name === name)!;
const RESOURCES = [
  'farmlandHa', 'waterKm3', 'fishT', 'forestKm2', 'oilKbd', 'gasBcm', 'coalKt',
  'ironOreKt', 'copperKt', 'bauxiteKt', 'rareEarthsT', 'lithiumT', 'uraniumTu',
] as const;

test('178 rows, same countries and map countries as the code table', () => {
  assert.equal(countriesRaw.length, 178);
  for (const c of countryCodes) {
    const r = countriesRaw.find((x) => x.iso3 === c.iso3);
    assert.ok(r, c.name);
    assert.equal(r.mapId, c.mapId, c.name);
  }
});

test('values are non-negative numbers; every null is in the missing list', () => {
  for (const r of countriesRaw) {
    for (const [k, v] of Object.entries(r)) {
      if (v === null) assert.ok(missingValues.some((m) => m.name === r.name && m.field === k), `${r.name} ${k}`);
      else if (typeof v === 'number' && k !== 'centreLat' && k !== 'centreLon') assert.ok(v >= 0, `${r.name} ${k}`);
    }
  }
});

test('Vatican City and Western Sahara contribute nothing', () => {
  for (const name of ['Vatican City', 'Western Sahara']) {
    const r = by(name);
    assert.equal(r.population, 0, name);
    for (const k of RESOURCES) assert.equal(r[k], 0, `${name} ${k}`);
  }
});

test('owner-supplied figures: Kosovo farmland and coal, uranium ÷ 50', () => {
  assert.equal(by('Kosovo').farmlandHa, 189131);
  assert.equal(by('Kosovo').coalKt, 8070);
  assert.equal(by('Kosovo').forestKm2, 4810);
  assert.ok((by('Kosovo').population ?? 0) > 1e6);
  assert.equal(by('Canada').uraniumTu, 11603.74);
  assert.equal(by('Finland').uraniumTu, 0.6);
  assert.equal(countriesRaw.filter((r) => (r.uraniumTu ?? 0) > 0).length, 33);
});

test('landlocked countries have no fish and no coastline', () => {
  for (const r of countriesRaw) {
    assert.equal(r.coastal, r.coastlineKm > 0, r.name);
    if (!r.coastal) assert.equal(r.fishT, 0, r.name);
  }
  for (const name of ['Austria', 'Bolivia', 'Mongolia', 'Kosovo']) assert.equal(by(name).coastal, false, name);
  for (const name of ['Norway', 'Chile', 'Montenegro', 'Bosnia and Herzegovina']) assert.equal(by(name).coastal, true, name);
});

test('centres are inside each country\'s rough box', () => {
  const box: Record<string, [number, number, number, number]> = {
    'United States': [25, 49, -125, -67], Russia: [41, 78, 27, 180], France: [42, 51, -5, 8], Australia: [-39, -11, 113, 154],
  };
  for (const [name, [s, n, w, e]] of Object.entries(box)) {
    const r = by(name);
    assert.ok(r.centreLat > s && r.centreLat < n && r.centreLon > w && r.centreLon < e, name);
  }
});

test('no missing values remain after the owner\'s decisions', () => {
  assert.equal(missingValues.length, 0);
  for (const r of countriesRaw) for (const [k, v] of Object.entries(r)) assert.notEqual(v, null, `${r.name} ${k}`);
});
