import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newRandomState, nextUint32, nextFloat, nextInt, pick, chance, streamNames, type RandomState, type StreamName,
} from '../src/game/random.ts';
import { newGame } from '../src/game/state.ts';
import { settings } from '../src/game/settings.ts';

const draw = (r: RandomState, name: StreamName, n: number) => Array.from({ length: n }, () => nextUint32(r, name));

test('the generator matches the published xoshiro128** reference values', () => {
  const r = newRandomState(0);
  r.aiChoice = [1, 2, 3, 4];
  assert.deepEqual(draw(r, 'aiChoice', 10),
    [11520, 0, 5927040, 70819200, 2031721883, 1637235492, 1287239034, 3734860849, 3729100597, 4258142804]);
});

test('fixed reference values for seed 12345 (any change to the seeding fails here)', () => {
  assert.deepEqual(draw(newRandomState(12345), 'worldEvents', 3), [1838433840, 637479730, 672358248]);
  assert.deepEqual(draw(newRandomState(12345), 'aiStart', 3), [3493220984, 4074688622, 1460497212]);
});

test('the same seed gives the same numbers on every stream', () => {
  const a = newRandomState(987654321);
  const b = newRandomState(987654321);
  for (const name of streamNames) assert.deepEqual(draw(a, name, 50), draw(b, name, 50), name);
});

test('different seeds give different numbers, including seeds above 2^32', () => {
  const seeds = [0, 1, 2, 2 ** 32, 2 ** 32 + 1, Number.MAX_SAFE_INTEGER];
  const firsts = seeds.map((s) => draw(newRandomState(s), 'aiChoice', 4).join(','));
  assert.equal(new Set(firsts).size, seeds.length);
});

test('streams are independent: drawing from one never changes another', () => {
  const a = newRandomState(42);
  const b = newRandomState(42);
  draw(a, 'aiChoice', 1000);
  for (const name of streamNames) if (name !== 'aiChoice') assert.deepEqual(draw(a, name, 20), draw(b, name, 20), name);
  const firsts = streamNames.map((n) => draw(newRandomState(42), n, 4).join(','));
  assert.equal(new Set(firsts).size, streamNames.length);
});

test('a saved and reloaded state continues identically', () => {
  const r = newRandomState(7);
  draw(r, 'greatPeople', 13);
  const reloaded = JSON.parse(JSON.stringify(r)) as RandomState;
  assert.deepEqual(draw(reloaded, 'greatPeople', 20), draw(r, 'greatPeople', 20));
});

test('values stay in range', () => {
  const r = newRandomState(3);
  for (let i = 0; i < 2000; i++) {
    const f = nextFloat(r, 'aiChoice');
    assert.ok(f >= 0 && f < 1);
    const n = nextInt(r, 'aiChoice', -3, 5);
    assert.ok(Number.isInteger(n) && n >= -3 && n <= 5);
  }
  assert.equal(nextInt(r, 'aiChoice', 4, 4), 4);
  const items = ['a', 'b', 'c'] as const;
  const seen = new Set(Array.from({ length: 100 }, () => pick(r, 'discoveries', items)));
  assert.deepEqual([...seen].sort(), ['a', 'b', 'c']);
  assert.equal(chance(r, 'allianceAccept', 0), false);
  assert.equal(chance(r, 'allianceAccept', 1), true);
});

test('bad input is refused', () => {
  const r = newRandomState(1);
  for (const bad of [-1, 1.5, Number.NaN]) assert.throws(() => newRandomState(bad));
  assert.throws(() => nextUint32(r, 'weather' as StreamName));
  assert.throws(() => nextInt(r, 'aiChoice', 5, 4));
  assert.throws(() => pick(r, 'aiChoice', []));
  assert.throws(() => chance(r, 'aiChoice', 1.5));
});

test('a new game stores every stream; the same seed gives the same game', () => {
  const a = newGame(555);
  assert.deepEqual(Object.keys(a.random).sort(), [...streamNames].sort());
  assert.deepEqual(a, newGame(555));
  assert.notDeepEqual(a.random, newGame(556).random);
});

test('how the start seed is chosen is an OPEN setting, not decided', () => {
  assert.equal(settings.startSeed, null);
});
