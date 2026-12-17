import { test } from 'node:test';
import assert from 'node:assert/strict';
import { greatCircleKm, distanceKm } from '../src/maps/distance.ts';
import { countries140 } from '../src/data/countries140.ts';

test('quarter of the equator is about 10,008 km', () => {
  assert.ok(Math.abs(greatCircleKm(0, 0, 0, 90) - 10007.5) < 1);
});

test('one degree of latitude is about 111 km', () => {
  assert.ok(Math.abs(greatCircleKm(10, 20, 11, 20) - 111.2) < 0.2);
});

test('distances are symmetric, zero to itself, and never more than half the Earth', () => {
  for (const a of countries140) {
    assert.equal(distanceKm(a.id, a.id), 0);
    for (const b of countries140) {
      const d = distanceKm(a.id, b.id);
      assert.ok(Math.abs(d - distanceKm(b.id, a.id)) < 1e-6);
      assert.ok(d <= 20016);
    }
  }
});

test('known pairs are in a plausible range', () => {
  const spainPortugal = distanceKm('spain', 'portugal');
  assert.ok(spainPortugal > 300 && spainPortugal < 600, `${spainPortugal}`);
  const spainAustralia = distanceKm('spain', 'australia');
  assert.ok(spainAustralia > 15000 && spainAustralia < 16500, `${spainAustralia}`);
});

test('unknown id throws', () => {
  assert.throws(() => distanceKm('spain', 'atlantis'));
});
