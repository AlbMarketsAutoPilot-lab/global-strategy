import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sea140 } from '../src/maps/sea140.ts';
import { map140 } from '../src/maps/map140.ts';
import { countries140 } from '../src/data/countries140.ts';

const sea = new Map(sea140.map((s) => [s.id, s.seaNeighbours]));
const land = new Map(map140.map((m) => [m.id, m.landNeighbours]));
const coastal = new Set(countries140.filter((c) => c.coastal).map((c) => c.id));

test('same 140 countries in the same order as the map', () => {
  assert.deepEqual(sea140.map((s) => s.id), map140.map((m) => m.id));
});

test('sea links go both ways, join coastal countries only, and are not land links', () => {
  for (const [id, list] of sea) {
    assert.equal(new Set(list).size, list.length, `${id} has a repeated neighbour`);
    for (const n of list) {
      assert.ok(sea.get(n)?.includes(id), `${id} – ${n} is one-way`);
      assert.ok(coastal.has(id) && coastal.has(n), `${id} – ${n}: not both coastal`);
      assert.ok(!land.get(id)!.includes(n), `${id} – ${n} is already a land link`);
    }
  }
});

test('every country has at least one land or sea neighbour', () => {
  for (const m of map140) assert.ok(m.landNeighbours.length + sea.get(m.id)!.length > 0, m.id);
});

test('owner decisions: New Zealand–Australia added; no overseas links for France and the Netherlands', () => {
  assert.ok(sea.get('new-zealand')!.includes('australia'));
  for (const n of ['madagascar', 'venezuela', 'brazil', 'caribbean']) assert.ok(!sea.get('france')!.includes(n), n);
  for (const n of ['venezuela', 'caribbean', 'colombia']) assert.ok(!sea.get('netherlands')!.includes(n), n);
});

test('the Americas reach the other continents', () => {
  assert.ok(sea.get('usa')!.includes('russia'));
  assert.ok(sea.get('canada')!.includes('denmark'));
});

test('owner decisions: pairs with land between the coasts are dropped', () => {
  for (const [a, b] of [['georgia', 'iran'], ['georgia', 'kazakhstan'], ['jordan', 'turkey'], ['kazakhstan', 'turkey'], ['greece', 'russia']]) {
    assert.ok(!sea.get(a)!.includes(b), `${a} – ${b}`);
  }
});
