import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { balance } from '../src/game/ledger.ts';
import { calculate, valueAt } from '../src/game/calclog.ts';

function game(): GameState {
  const g = newGame(7);
  g.alliances.push({ id: 'a1', name: 'Test alliance', leaderId: 'spain', members: [{ countryId: 'spain', type: 'voluntary' }], budget: 0 });
  return g;
}

function production(g: GameState) {
  return calculate(g, {
    rule: 'production',
    section: '7',
    subject: 'spain',
    inputs: { effectiveWorkers: 3, constantA: 1000 },
    result: { output: 3000 },
    moves: [{ from: 'outside.economy.money', to: 'spain.money', amount: 3000 }],
    sets: [{ address: 'spain.gdp', value: 3000 }],
  });
}

test('a new game starts with an empty calculation log', () => {
  assert.deepEqual(newGame(1).calcLog, { nextId: 1, entries: [] });
});

test('a calculation records rule, inputs and result, and makes its moves and sets', () => {
  const g = game();
  const e = production(g);
  assert.deepEqual(e, {
    id: 1, turn: 1, rule: 'production', section: '7', subject: 'spain',
    inputs: { effectiveWorkers: 3, constantA: 1000 }, result: { output: 3000 },
    moveIds: [1], changes: [{ address: 'spain.gdp', before: 0, after: 3000 }],
  });
  assert.equal(balance(g, 'spain.money'), 3000);
  assert.equal(valueAt(g, 'spain.gdp'), 3000);
  assert.equal(g.ledger.moves[0].reason, 'production'); // a move without a reason gets the rule
  assert.equal(production(g).id, 2);
  assert.deepEqual(g.calcLog.entries[1].changes, [{ address: 'spain.gdp', before: 3000, after: 3000 }]);
});

test('every value address can be set; alliance and world subjects are accepted', () => {
  const g = game();
  const sets = [
    'gdp', 'industry', 'infrastructure', 'science', 'military', 'culture', 'diplomaticInfluence', 'timberM3',
    'people.children', 'people.workingAge', 'people.elderly', 'extractionCapacity.coalKt',
  ].map((k, i) => ({ address: `france.${k}`, value: i + 1 }));
  calculate(g, { rule: 'test', section: '41', subject: 'world', inputs: {}, result: {}, sets });
  for (const s of sets) assert.equal(valueAt(g, s.address), s.value);
  calculate(g, { rule: 'test', section: '24', subject: 'alliance.a1', inputs: {}, result: {} });
  assert.equal(g.calcLog.entries.length, 2);
});

test('refused calculations change nothing', () => {
  const bad: Record<string, unknown>[] = [
    { rule: '' },
    { section: ' ' },
    { subject: 'atlantis' },
    { subject: 'alliance.none' },
    { inputs: { x: NaN } },
    { result: { y: Infinity } },
    { sets: [{ address: 'spain.money', value: 5 }] }, // ledger account: moves only
    { sets: [{ address: 'spain.stocks.coalKt', value: 5 }] },
    { sets: [{ address: 'spain.workforce', value: 5 }] },
    { sets: [{ address: 'spain.happiness', value: 5 }] },
    { sets: [{ address: 'spain.gdp', value: -1 }] },
    // the second move fails after the first was made: the first is undone
    { moves: [{ from: 'outside.economy.money', to: 'spain.money', amount: 10 }, { from: 'spain.money', to: 'france.money', amount: 11 }] },
    // a set fails after valid moves: no move is made
    { moves: [{ from: 'outside.population.workers', to: 'spain.workers.skilled', amount: 5 }], sets: [{ address: 'spain.gdp', value: NaN }] },
  ];
  for (const b of bad) {
    const g = game();
    const before = structuredClone(g);
    assert.throws(() => calculate(g, { rule: 'r', section: '7', subject: 'spain', inputs: {}, result: {}, ...b } as never));
    assert.deepEqual(g, before, JSON.stringify(b));
  }
});

test('the same calculations on the same seed give the same log', () => {
  const a = game();
  const b = game();
  for (const g of [a, b]) {
    production(g);
    calculate(g, { rule: 'contribution', section: '25', subject: 'spain', inputs: { budget: 3000, share: 0.25 }, result: { paid: 750 },
      moves: [{ from: 'spain.money', to: 'alliance.a1.budget', amount: 750, reason: 'alliance contribution' }] });
  }
  assert.deepEqual(a, b);
  assert.deepEqual(JSON.parse(JSON.stringify(a.calcLog)), a.calcLog);
});
