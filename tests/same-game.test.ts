// The same seed and the same orders give the same game, checked once for the whole game (owner, 24 December 2026; before, each phase had its
// own second game). Two games of 20 turns are played side by side, one with the whole log and one with two turns of it, with random orders for every tool: systems, taxes, borders, defence, forces,
// satellites of both kinds, atomic bombs, sharing, wars, peace, sanctions, science, diplomacy, spying, alliances, vassals, agreements, deals, loans and uprisings. After every
// turn the whole state and both logs must be equal. The second test makes sure that nothing is left out: every rule in src/game that writes to
// the log must have run in this game, so a new rule needs orders here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { playedGame, testSeed, type PlayedGame } from '../src/dev/planned-turn.ts';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { quick, randomOrders } from './random-orders.ts';

const TURNS = 20;

/** Turns of the log kept, null = all: the page keeps only two, so no rule may read older entries. */
const start = (keep: number | null): PlayedGame => playedGame(testSeed, true, keep, randomOrders(), { settings: quick() });
const seen = new Set<string>();

test('20 turns with random orders for every tool: the same seed gives the same game after every turn, also when only two turns of the log are kept', () => {
  const [a, b] = [start(null), start(2)];
  const [empty, calcs] = [snapshot(a.state), calcSnapshot(a.state)];
  for (let turn = 1; turn <= TURNS; turn++) {
    a.play();
    b.play();
    const [g, h] = [a.state, b.state];
    assert.ok(JSON.stringify({ ...h, ledger: { ...h.ledger, moves: 0 }, calcLog: { ...h.calcLog, entries: 0 } }) === JSON.stringify({ ...g, ledger: { ...g.ledger, moves: 0 }, calcLog: { ...g.calcLog, entries: 0 } }), `the state differs after turn ${turn}`);
    const [moves, again] = [g, h].map((x) => x.ledger.moves.filter((m) => m.turn === turn));
    assert.ok(moves.length > 0 && JSON.stringify(again) === JSON.stringify(moves), `the moves of turn ${turn} differ`);
    const [entries, copies] = [g, h].map((x) => x.calcLog.entries.filter((e) => e.turn === turn));
    assert.equal(copies.length, entries.length);
    for (const [i, e] of entries.entries()) {
      if (JSON.stringify(copies[i]) !== JSON.stringify(e)) assert.fail(`calculation ${i} of turn ${turn} differs`);
      seen.add(e.rule);
    }
  }
  assert.deepEqual(checkLedger(empty, a.state), []);
  assert.deepEqual(checkCalcLog(calcs, a.state), []);
});

test('nothing is left out: every rule that src/game can log ran in this game', () => {
  const dir = new URL('../src/game/', import.meta.url);
  const rules = new Set<string>();
  for (const f of readdirSync(dir)) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/(?:\brule: |Rule = )'([A-Za-z]+)'/g)) rules.add(m[1]);
  assert.ok(rules.size > 90, `${rules.size}`);
  // sharing.ts only names the beginning of its rules.
  for (const kind of ['sharing', 'civilSharing']) {
    assert.ok(rules.delete(kind));
    for (const what of ['Offer', 'Answer', 'End', 'Payment']) rules.add(kind + what);
  }
  // The plan gives no orders for students; tests/education.test.ts plays those twice.
  assert.deepEqual([...rules].filter((r) => !seen.has(r)).sort(), ['enrolment']);
});
