import { test } from 'node:test';
import assert from 'node:assert/strict';
import { map140 } from '../../src/maps/map140.ts';
import { sea140 } from '../../src/maps/sea140.ts';
import { capitals } from '../../src/page/capitals.ts';
import { ringsOf, shifts, wavesOf } from '../../src/page/waves.ts';

const distance = (x: number, y: number, a: readonly number[], b: readonly number[]): number => {
  const long = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  const t = long > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / long)) : 0;
  return Math.sqrt((x - a[0] - t * (b[0] - a[0])) ** 2 + (y - a[1] - t * (b[1] - a[1])) ** 2);
};
const inside = (id: string, x: number, y: number): boolean => {
  let odd = false;
  for (const ring of ringsOf(id)) ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) odd = !odd;
  });
  return odd;
};
const toBorder = (id: string, x: number, y: number, moved: number[] = [0]): number => {
  let out = Infinity;
  for (const dx of moved) for (const ring of ringsOf(id)) ring.forEach((a, i) => { out = Math.min(out, distance(x - dx, y, a, ring[(i + 1) % ring.length])); });
  return out;
};

test('every country has one capital, inside its shape or at most a few km off its simplified coast', () => {
  assert.deepEqual(Object.keys(capitals), map140.map((c) => c.id));
  for (const [id, c] of Object.entries(capitals)) assert.ok(inside(id, c.x, c.y) || toBorder(id, c.x, c.y) < 1.5, `${id}: ${c.name}, ${toBorder(id, c.x, c.y)}`);
  const names = ['south-africa', 'bolivia', 'myanmar'].map((id) => capitals[id].name);
  assert.deepEqual(names, ['Pretoria', 'Sucre', 'Naypyidaw']);
});

test('the fourth wave is a fifth of the area around the capital, the others are equal parts of the rest', () => {
  for (const [id, enemy] of [['france', 'germany'], ['brazil', 'argentina'], ['russia', 'usa'], ['indonesia', 'australia'], ['egypt', 'libya']]) {
    const w = wavesOf(id, enemy);
    const points = ringsOf(id).flat();
    const [left, right] = [Math.min(...points.map((p) => p[0])), Math.max(...points.map((p) => p[0]))];
    const [top, bottom] = [Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))];
    const count = [0, 0, 0, 0];
    // Points by a fixed rule of their own, not the grid of waves.ts.
    for (let i = 1, n = 0; n < 1500; i++) {
      const [x, y] = [left + ((i * 0.7548776662466927) % 1) * (right - left), top + ((i * 0.5698402909980532) % 1) * (bottom - top)];
      if (!inside(id, x, y)) continue;
      n++;
      const far = toBorder(enemy, x, y, shifts(id, enemy));
      count[Math.hypot(x - capitals[id].x, y - capitals[id].y) < w.radius ? 3 : far < w.reach(1 / 3) ? 0 : far < w.reach(2 / 3) ? 1 : 2]++;
    }
    [0.8 / 3, 0.8 / 3, 0.8 / 3, 0.2].forEach((share, k) => assert.ok(Math.abs(count[k] / 1500 - share) < 0.03, `${id}, wave ${k + 1}: ${count[k] / 1500}`));
  }
});

test('waves can be drawn between neighbours, by land and by sea', () => {
  const pairs = map140.flatMap((c, i) => [...c.landNeighbours, ...(sea140[i] as unknown as { seaNeighbours: string[] }).seaNeighbours].map((n) => [c.id, n]));
  for (const [id, enemy] of pairs.filter((_, i) => process.env.ALL_PAIRS || i % 12 === 0)) {
    const w = wavesOf(id, enemy);
    const reach = [0, 1 / 3, 2 / 3, 1].map(w.reach);
    assert.ok(w.radius > 0 && reach.every((r, i) => Number.isFinite(r) && (i === 0 || r > reach[i - 1])), `${id} against ${enemy}: ${reach}`);
    assert.ok(inside(id, w.meet[0], w.meet[1]), `${id} against ${enemy}: meeting place`);
  }
});
