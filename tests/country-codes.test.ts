// Checks the generated code table of the 178 real countries (Phase 1, step 3). Needs no downloaded data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countryCodes } from '../src/data/country-codes.ts';
import { map140 } from '../src/maps/map140.ts';

test('178 rows, one per real country of the map, with the right map country', () => {
  assert.equal(countryCodes.length, 178);
  const mapIdOf = new Map(map140.flatMap((c) => c.members.map((m) => [m, c.id] as const)));
  assert.deepEqual(new Set(countryCodes.map((c) => c.name)), new Set(mapIdOf.keys()));
  for (const c of countryCodes) assert.equal(c.mapId, mapIdOf.get(c.name), c.name);
});

test('ISO codes are three capital letters and unique', () => {
  for (const c of countryCodes) assert.match(c.iso3, /^[A-Z]{3}$/, c.name);
  assert.equal(new Set(countryCodes.map((c) => c.iso3)).size, 178);
});

test('World Bank codes: only Vatican City and Western Sahara have none', () => {
  const none = countryCodes.filter((c) => c.worldBank === null).map((c) => c.name).sort();
  assert.deepEqual(none, ['Vatican City', 'Western Sahara']);
  for (const c of countryCodes) if (c.worldBank !== null) assert.match(c.worldBank, /^[A-Z]{3}$/, c.name);
});

test('owner decisions and known special cases', () => {
  const byName = (n: string) => countryCodes.find((c) => c.name === n)!;
  assert.equal(byName('Kosovo').iso3, 'XKX');
  assert.equal(byName('Kosovo').worldBank, 'XKX');
  assert.equal(byName('France').iso3, 'FRA');
  assert.equal(byName('Norway').iso3, 'NOR');
  assert.equal(byName('Palestine').worldBank, 'PSE');
});

test('Natural Earth names are unique', () => {
  assert.equal(new Set(countryCodes.map((c) => c.naturalEarth)).size, 178);
});
