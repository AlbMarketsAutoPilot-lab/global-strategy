// Checks the generated map of 140 countries (Phase 1, step 2). Needs no downloaded data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { map140 } from '../src/maps/map140.ts';

const ids = new Set(map140.map((c) => c.id));

test('140 countries with unique ids', () => {
  assert.equal(map140.length, 140);
  assert.equal(ids.size, 140);
});

test('each of the 178 real countries is used exactly once', () => {
  const members = map140.flatMap((c) => c.members);
  assert.equal(members.length, 178);
  assert.equal(new Set(members).size, 178);
});

test('section 4.2 groups', () => {
  const membersOf = (id: string) => map140.find((c) => c.id === id)?.members;
  assert.deepEqual(membersOf('central-balkans'), ['Serbia', 'Kosovo', 'North Macedonia', 'Montenegro']);
  assert.deepEqual(membersOf('bosnia'), ['Bosnia and Herzegovina']);
  assert.deepEqual(membersOf('himalaya'), ['Nepal', 'Bhutan']);
  assert.deepEqual(membersOf('bangladesh'), ['Bangladesh']);
  assert.deepEqual(membersOf('italy'), ['Italy', 'San Marino', 'Vatican City', 'Malta']);
  assert.deepEqual(membersOf('morocco'), ['Morocco', 'Western Sahara']);
  for (const big of ['United States', 'Canada', 'Russia', 'China', 'Brazil', 'Australia']) {
    assert.equal(map140.filter((c) => c.members.includes(big)).length, 1, big);
  }
});

test('land neighbours exist, are two-way, sorted and never the country itself', () => {
  for (const c of map140) {
    assert.deepEqual(c.landNeighbours, [...c.landNeighbours].sort(), c.id);
    assert.equal(new Set(c.landNeighbours).size, c.landNeighbours.length, c.id);
    for (const n of c.landNeighbours) {
      assert.ok(ids.has(n), `${c.id}: unknown ${n}`);
      assert.notEqual(n, c.id);
      assert.ok(map140.find((o) => o.id === n)!.landNeighbours.includes(c.id), `${c.id} – ${n} one-way`);
    }
  }
});

test('continents', () => {
  const allowed = new Set(['Europe', 'Asia', 'Africa', 'North America', 'South America', 'Oceania']);
  for (const c of map140) assert.ok(allowed.has(c.continent), c.id);
});
