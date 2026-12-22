import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fingerprint, position } from '../src/dev/fingerprint.ts';
import { playedGame, testSeed, turnsToKeep } from '../src/dev/planned-turn.ts';
import type { GameState } from '../src/game/state.ts';

/** World GDP and reserve in billions, population in millions. */
function world(g: GameState): number[] {
  let [gdp, reserve, people] = [0, 0, 0];
  for (const c of g.countries) {
    gdp += c.gdp;
    reserve += c.money;
    for (const n of Object.values(c.people)) people += n;
  }
  return [gdp / 1e9, reserve / 1e9, people / 1e6].map(Math.round);
}

for (const [name, withPlan, known] of [['with the test plan', true, [8916, 313, 8897]], ['without orders', false, [5975, 899, 8790]]] as const) {
  test(`20 turns ${name}: a short log gives the same game as the full log, with the known values`, () => {
    const full = playedGame(testSeed, withPlan, null);
    const short = playedGame(testSeed, withPlan);
    for (let turn = 1; turn <= 20; turn++) {
      full.play();
      short.play();
      assert.ok(position(full.state) === position(short.state), `turn ${turn} differs`);
    }
    assert.deepEqual(world(short.state), known);
    assert.equal(full.state.calcLog.entries[0].turn, 1);
    assert.equal(short.state.calcLog.entries[0].turn, 21 - turnsToKeep);
    assert.equal(short.state.ledger.moves[0].turn, 21 - turnsToKeep);
  });
}

test('the game rules never use the test plan', () => {
  const dir = new URL('../src/game/', import.meta.url);
  for (const f of readdirSync(dir)) assert.ok(!/from '\.\.\/dev\//.test(readFileSync(new URL(f, dir), 'utf8')), f);
});

test('the fingerprint is the same for the same position and changes with the smallest change', () => {
  const [a, b] = [playedGame(testSeed, false).state, playedGame(testSeed, false).state];
  assert.match(fingerprint(a), /^[0-9a-f]{16}$/);
  assert.equal(fingerprint(a), fingerprint(b));
  b.countries[139].money += 1;
  assert.notEqual(fingerprint(a), fingerprint(b));
  b.countries[139].money -= 1;
  b.countries[0].happiness += 1e-12;
  assert.notEqual(fingerprint(a), fingerprint(b));
});
