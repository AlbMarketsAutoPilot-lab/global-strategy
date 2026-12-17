import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/state.ts';
import { resourceKeys } from '../src/game/world-turn1.ts';
import { settings } from '../src/game/settings.ts';

const game = newGame(12345);

test('a new game records its seed, starts on turn 1 with 140 countries and no alliances', () => {
  assert.equal(game.seed, 12345);
  assert.equal(game.turn, 1);
  assert.equal(game.countries.length, 140);
  assert.deepEqual(game.alliances, []);
});

test('every country starts with no money, debt, stocks or alliance', () => {
  for (const c of game.countries) {
    assert.equal(c.money, 0, c.data.id);
    assert.equal(c.debt, 0, c.data.id);
    for (const k of resourceKeys) assert.equal(c.stocks[k], 0, `${c.data.id} ${k}`);
    assert.equal(c.allianceId, null, c.data.id);
  }
});

test('alliance contributions are the agreed 25% and 50%', () => {
  assert.deepEqual(settings.allianceContribution, { voluntary: 0.25, forced: 0.5 });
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
