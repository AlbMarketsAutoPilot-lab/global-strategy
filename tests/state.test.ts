import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/state.ts';
import { resourceKeys } from '../src/game/world-turn1.ts';

const game = newGame(12345);

test('a new game records its seed, starts on turn 1 with 140 countries', () => {
  assert.equal(game.seed, 12345);
  assert.equal(game.turn, 1);
  assert.equal(game.countries.length, 140);
});

test('every country starts with no money, debt or stocks', () => {
  for (const c of game.countries) {
    assert.equal(c.money, 0, c.data.id);
    assert.equal(c.debt, 0, c.data.id);
    for (const k of resourceKeys) assert.equal(c.stocks[k], 0, `${c.data.id} ${k}`);
  }
});

test('the seed must be a whole number, 0 or more', () => {
  for (const bad of [-1, 1.5, Number.NaN]) assert.throws(() => newGame(bad));
});

test('the state saves as JSON and loads back unchanged', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(game)), game);
});

test('the same seed gives the same new game', () => {
  assert.deepEqual(newGame(12345), game);
});
