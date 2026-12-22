import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/state.ts';
import { settings } from '../src/game/settings.ts';
import { snapshot, totalsByKind } from '../src/game/ledger.ts';
import { calcSnapshot, calculate } from '../src/game/calclog.ts';
import { nextTurn, stageNames, stages, checkStageOrder, type StageName, type Stage } from '../src/game/turn.ts';

test('default stage order is the order of section 41 and is valid', () => {
  assert.deepEqual([...settings.turnStageOrder], [...stageNames]);
  assert.deepEqual(checkStageOrder(settings.turnStageOrder), []);
});

test('stages run in the set order', () => {
  const calls: string[] = [];
  const spy = {} as Record<StageName, Stage>;
  for (const n of stageNames) spy[n] = () => { calls.push(n); };
  const order = [...stageNames].reverse();
  const g = newGame(1);
  assert.deepEqual(nextTurn(g, { order, stages: spy }), order);
  assert.deepEqual(calls, order);
});

test('a bad stage order is refused and the turn does not advance', () => {
  const g = newGame(1);
  const missing = stageNames.slice(1);
  const twice = [...stageNames.slice(0, 8), 'nationalReport'];
  const unknown = [...stageNames.slice(0, 8), 'war'];
  for (const order of [missing, twice, unknown]) assert.throws(() => nextTurn(g, { order }), /Bad stage order/);
  assert.equal(g.turn, 1);
  assert.match(checkStageOrder(twice).join(), /listed twice: nationalReport/);
  assert.match(checkStageOrder(unknown).join(), /Unknown stage: war/);
});

test('with empty stages a turn changes nothing but the turn number', () => {
  const g = newGame(3);
  const before = JSON.parse(JSON.stringify(g));
  const empty = Object.fromEntries(stageNames.map((n) => [n, () => {}])) as unknown as Record<StageName, Stage>;
  nextTurn(g, { stages: empty });
  assert.equal(g.turn, 2);
  before.turn = 2;
  assert.deepEqual(JSON.parse(JSON.stringify(g)), before);
});

test('20 turns in a row pass their checks', () => {
  const g = newGame(5);
  for (let i = 0; i < 20; i++) nextTurn(g);
  assert.equal(g.turn, 21);
  // Stage 4 changes people and workers (Phase 3 steps 1 and 2) and extracts farmland and water, which need no
  // capacity (Phase 4 step 2); stage 2 adds taxes (Phase 5 step 6); debt and other stocks are untouched, and the total of each kind is unchanged.
  const now = snapshot(g).balances;
  const start = snapshot(newGame(5)).balances;
  for (const a of Object.keys(start)) if (!/\.workers\.|\.(farmlandHa|waterKm3|money)$/.test(a)) assert.equal(now[a] ?? 0, start[a], a);
  assert.deepEqual(totalsByKind(snapshot(g)), totalsByKind(snapshot(newGame(5))));
  assert.notDeepEqual(calcSnapshot(g).values, calcSnapshot(newGame(5)).values);
});

test('moves logged in a stage carry the turn number; an unlogged change fails the turn', () => {
  const g = newGame(7);
  const run = { ...stages, nationalDevelopment: (s: typeof g) => {
    calculate(s, { rule: 'test production', section: '7', subject: 'spain', inputs: {}, result: { output: 5 },
      moves: [{ from: 'outside.economy.money', to: 'spain.money', amount: 5 }] });
  } };
  nextTurn(g, { stages: run });
  assert.equal(g.ledger.moves[0].turn, 1);
  assert.equal(g.calcLog.entries[0].turn, 1);
  const bad = { ...stages, workforce: (s: typeof g) => { s.countries[0].money += 1; } };
  assert.throws(() => nextTurn(g, { stages: bad }), /Turn 2 failed its checks/);
  assert.equal(g.turn, 2);
});
