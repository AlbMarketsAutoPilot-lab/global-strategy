// Checks data/sources.json, the record of the downloaded source files (Phase 1, step 4). Needs no downloaded data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sources = JSON.parse(readFileSync(new URL('../data/sources.json', import.meta.url), 'utf8'));
const all = [...sources.files, ...sources.ownerSupplied];

// The data items of the table in section 4.2 (the 13 resources plus population, land area, coastline, centres).
const ITEMS_4_2 = [
  'Population', 'Land area', 'Coastline', 'Area-centre coordinates', 'Farmland', 'Fresh water', 'Fish', 'Timber',
  'Oil', 'Natural gas', 'Coal', 'Iron ore', 'Copper', 'Bauxite', 'Rare earths', 'Lithium', 'Uranium',
];

test('every data item of section 4.2 has a source', () => {
  const items: string[] = all.flatMap((s) => s.items);
  for (const want of ITEMS_4_2) assert.ok(items.some((i) => i === want || i.startsWith(`${want} (`)), want);
});

test('the owner-supplied Kosovo figures are recorded', () => {
  const ids = sources.ownerSupplied.map((s: any) => s.id);
  for (const id of ['uranium', 'kosovo-farmland', 'kosovo-coal', 'kosovo-forest']) assert.ok(ids.includes(id), id);
});

test('ids are unique', () => {
  assert.equal(new Set(all.map((s) => s.id)).size, all.length);
});

test('every downloaded file has a path in data/raw/, an https URL, a size, a SHA-256 and a date', () => {
  for (const f of sources.files) {
    assert.match(f.file, /^data\/raw\/[^/]+$/, f.id);
    assert.match(f.url, /^https:\/\//, f.id);
    assert.ok(Number.isInteger(f.bytes) && f.bytes > 0, f.id);
    assert.match(f.sha256, /^[0-9a-f]{64}$/, f.id);
    assert.match(f.downloaded, /^\d{4}-\d{2}-\d{2}$/, f.id);
  }
});

test('licences are the agreed ones', () => {
  const ok = ['CC BY 4.0', 'Public domain', 'Accepted by the owner'];
  for (const s of all) assert.ok(ok.includes(s.licence), `${s.id}: ${s.licence}`);
});
