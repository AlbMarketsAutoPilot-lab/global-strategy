// A conqueror and its regions as one shape on the map (Phase 12 step 6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { map140 } from '../../src/maps/map140.ts';
import { landOf, ownerOf, partsOf, ringsIn, setOwners } from '../../src/page/lands.ts';
import { shapes } from '../../src/page/shapes.ts';
import { ringsOf, shifts, wavesOf } from '../../src/page/waves.ts';

const linesOf = (path: string): string[] => ringsIn(path).flatMap((ring) => ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; return `${a} ${b}`; })).filter((x) => { const [a, b] = x.split(' '); return a !== b; });
const area = (path: string): number => ringsIn(path).reduce((sum, ring) => sum + ring.reduce((n, a, i) => { const b = ring[(i + 1) % ring.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0), 0) / 2;

test('two neighbours become one shape without the border between them; nothing else changes', () => {
  let joined = 0;
  for (const m of map140) for (const n of m.landNeighbours) {
    if (m.id > n) continue;
    setOwners({ [n]: m.id });
    const now = linesOf(landOf(m.id));
    const both = [...linesOf(shapes[m.id]), ...linesOf(shapes[n])];
    const back = (x: string): string => x.split(' ').reverse().join(' ');
    const count = new Map<string, number>();
    for (const x of both) if (count.get(back(x))) count.set(back(x), (count.get(back(x)) as number) - 1); else count.set(x, (count.get(x) ?? 0) + 1);
    assert.deepEqual([...now].sort(), [...count].flatMap(([x, k]) => Array<string>(k).fill(x)).sort(), `${m.id} and ${n}`);
    assert.ok(Math.abs(area(landOf(m.id)) - area(shapes[m.id]) - area(shapes[n])) < 1e-6);
    if (now.length < both.length) joined++;
  }
  assert.ok(joined >= 270, `${joined} pairs lost a border`); // a few neighbours only meet across a tunnel or a bridge
  setOwners({});
  for (const id of Object.keys(shapes)) assert.equal(landOf(id), shapes[id]);
});

test('regions follow their owner, and the waves use the land of now', () => {
  setOwners({});
  const before = wavesOf('argentina', 'chile').radius;
  const outline = ringsOf('argentina').length;
  setOwners({ peru: 'chile', bolivia: 'chile', uruguay: 'argentina' });
  assert.deepEqual([ownerOf('peru'), ownerOf('chile'), partsOf('chile'), partsOf('peru')], ['chile', 'chile', ['chile', 'peru', 'bolivia'], ['peru']]);
  assert.notEqual(wavesOf('argentina', 'chile').radius, before, 'another land has another last wave');
  setOwners({ canada: 'usa' });
  assert.equal(shifts('russia', 'usa').length, 3);
  setOwners({ russia: 'finland' });
  assert.deepEqual([shifts('finland', 'usa').length, shifts('finland', 'sweden').length], [3, 1]);
  setOwners({});
  assert.deepEqual([wavesOf('argentina', 'chile').radius, ringsOf('argentina').length], [before, outline]);
});
