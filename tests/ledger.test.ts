import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, noParts } from '../src/game/state.ts';
import { idleStart } from './idle-start.ts';
import { settings } from '../src/game/settings.ts';
import { balance, checkLedger, move, roundDown, snapshot, splitAmount, totalsByKind, unitOf, type Accounts } from '../src/game/ledger.ts';

function game(): Accounts {
  const g = newGame(7, idleStart);
  g.alliances.push({ id: 'a1', name: 'Test alliance', leaderId: 'spain', members: [{ countryId: 'spain', type: 'voluntary' }], budget: 0, shares: noParts(), split: noParts(), diplomacyShares: {}, scienceShares: {}, topUp: {}, independence: {}, growth: {} });
  return g;
}

test('the rounding unit is 1 for money and resources (owner, 17 December 2026); workers are whole people', () => {
  assert.deepEqual(settings.roundingUnit, { money: 1, resources: 1 });
  const g = game();
  assert.equal(unitOf(g, 'money'), 1);
  assert.equal(unitOf(g, 'debt'), 1);
  assert.equal(unitOf(g, 'coalKt'), 1);
  assert.equal(unitOf(g, 'workers'), 1);
});

test('a move changes both accounts and is recorded with a number, turn and reason', () => {
  const g = game();
  const m = move(g, { from: 'outside.economy.money', to: 'spain.money', amount: 500, reason: 'production' });
  assert.deepEqual(m, { id: 1, turn: 1, kind: 'money', from: 'outside.economy.money', to: 'spain.money', amount: 500, reason: 'production' });
  move(g, { from: 'spain.money', to: 'alliance.a1.budget', amount: 125, reason: 'contribution' });
  assert.equal(balance(g, 'spain.money'), 375);
  assert.equal(balance(g, 'alliance.a1.budget'), 125);
  assert.equal(balance(g, 'outside.economy.money'), -500);
  assert.deepEqual(g.ledger.moves.map((x) => x.id), [1, 2]);
  assert.equal(g.ledger.nextId, 3);
});

test('stocks, debt and workers move the same way; workforce follows the workers', () => {
  const g = game();
  move(g, { from: 'outside.nature.coalKt', to: 'uk.stocks.coalKt', amount: 106, reason: 'extraction' });
  assert.equal(balance(g, 'uk.stocks.coalKt'), 106);
  move(g, { from: 'outside.credit.debt', to: 'uk.debt', amount: 1000, reason: 'loan' });
  assert.equal(balance(g, 'uk.debt'), 1000);
  const uk = g.countries.find((c) => c.data.id === 'uk')!;
  const before = { ...uk.workers, workforce: uk.workforce };
  move(g, { from: 'uk.workers.unskilled.unassigned', to: 'uk.workers.skilled.unassigned', amount: 10, reason: 'education' });
  assert.equal(uk.workers.unskilled, before.unskilled - 10);
  assert.equal(uk.workers.skilled, before.skilled + 10);
  assert.equal(uk.workforce, before.workforce);
  move(g, { from: 'uk.workers.expert.unassigned', to: 'outside.population.workers', amount: 5, reason: 'retirement' });
  assert.equal(uk.workforce, before.workforce - 5);
});

test('refused moves change nothing', () => {
  const g = game();
  move(g, { from: 'outside.economy.money', to: 'spain.money', amount: 100, reason: 'production' });
  const snapshot = JSON.stringify(g);
  const bad = [
    { from: 'spain.money', to: 'france.money', amount: 101, reason: 'too much' }, //       below 0
    { from: 'spain.money', to: 'france.money', amount: 0, reason: 'zero' },
    { from: 'spain.money', to: 'france.money', amount: -5, reason: 'negative' },
    { from: 'spain.money', to: 'france.money', amount: 1.5, reason: 'not a whole unit' },
    { from: 'spain.money', to: 'france.money', amount: 10, reason: '  ' }, //             no reason
    { from: 'spain.money', to: 'spain.money', amount: 10, reason: 'same account' },
    { from: 'spain.money', to: 'spain.stocks.coalKt', amount: 10, reason: 'money into coal' },
    { from: 'spain.money', to: 'spain.debt', amount: 10, reason: 'money into debt' },
    { from: 'spain.money', to: 'atlantis.money', amount: 10, reason: 'unknown country' },
    { from: 'spain.money', to: 'alliance.zz.budget', amount: 10, reason: 'unknown alliance' },
    { from: 'outside.bank.money', to: 'spain.money', amount: 10, reason: 'unknown outside account' },
    { from: 'spain.stocks.goldT', to: 'outside.nature.goldT', amount: 1, reason: 'unknown resource' },
    { from: 'spain.workers.genius', to: 'outside.population.workers', amount: 1, reason: 'unknown skill' },
  ];
  for (const m of bad) {
    assert.throws(() => move(g, m), Error, m.reason);
    assert.equal(JSON.stringify(g), snapshot, m.reason);
  }
});

test('a rounding unit larger than 1 is respected', () => {
  const g = game();
  g.settings = { ...g.settings, roundingUnit: { money: 10, resources: 1 } } as unknown as typeof g.settings;
  assert.throws(() => move(g, { from: 'outside.economy.money', to: 'spain.money', amount: 15, reason: 'x' }));
  move(g, { from: 'outside.economy.money', to: 'spain.money', amount: 20, reason: 'x' });
  assert.equal(balance(g, 'spain.money'), 20);
});

test('roundDown keeps whole units and does not lose a unit to floating-point error', () => {
  assert.equal(roundDown(1234.9, 1), 1234);
  assert.equal(roundDown(100 * 0.29, 1), 29);
  assert.equal(roundDown(1999, 10), 1990);
  assert.equal(roundDown(0, 1), 0);
  assert.throws(() => roundDown(-1, 1));
});

test('splitAmount gives whole units that add up exactly', () => {
  assert.deepEqual(splitAmount(100, [1 / 3, 1 / 3, 1 / 3], 1), [34, 33, 33]);
  assert.deepEqual(splitAmount(1000, [0.25, 0.75], 10), [250, 750]);
  assert.deepEqual(splitAmount(7, [0.5, 0.5], 1), [4, 3]);
  for (let total = 0; total < 300; total += 7) {
    const parts = splitAmount(total, [0.89, 0.1, 0.01], 1);
    assert.equal(parts.reduce((a, b) => a + b, 0), total);
  }
  assert.throws(() => splitAmount(10, [0.5, 0.4], 1));
  assert.throws(() => splitAmount(15, [1], 10));
});

test('a new game starts with an empty ledger, and its totals are the starting workforce and zero for the rest', () => {
  const g = newGame(7, idleStart);
  assert.deepEqual(g.ledger, { nextId: 1, moves: [], outside: {} });
  const t = totalsByKind(snapshot(g));
  let workforce = 0;
  for (const c of g.countries) workforce += c.workforce;
  assert.equal(t.workers, workforce);
  for (const k of Object.keys(t)) if (k !== 'workers') assert.equal(t[k], 0, k);
});

test('after many recorded moves the accounts balance and the totals are unchanged', () => {
  const g = game();
  const before = snapshot(g);
  for (const c of g.countries) {
    const id = c.data.id;
    move(g, { from: 'outside.economy.money', to: `${id}.money`, amount: 1000, reason: 'production' });
    move(g, { from: `${id}.money`, to: 'alliance.a1.budget', amount: 250, reason: 'contribution' });
    move(g, { from: 'outside.nature.fishT', to: `${id}.stocks.fishT`, amount: 3, reason: 'fishing' });
    move(g, { from: 'outside.credit.debt', to: `${id}.debt`, amount: 40, reason: 'loan' });
    move(g, { from: `${id}.workers.unskilled.unassigned`, to: `${id}.workers.skilled.unassigned`, amount: 2, reason: 'education' });
    move(g, { from: `${id}.workers.expert.unassigned`, to: 'outside.population.workers', amount: 1, reason: 'retirement' });
  }
  assert.deepEqual(checkLedger(before, g), []);
  assert.deepEqual(totalsByKind(snapshot(g)), totalsByKind(before));
});

test('a change made without a move is caught', () => {
  const g = game();
  const before = snapshot(g);
  move(g, { from: 'outside.economy.money', to: 'spain.money', amount: 100, reason: 'production' });
  g.countries[0].money += 5;
  const problems = checkLedger(before, g);
  assert.ok(problems.some((p) => p.includes('recorded moves give')), problems.join('\n'));
  assert.ok(problems.some((p) => p.startsWith('Total money changed')), problems.join('\n'));
});

test('a missing or repeated move is caught', () => {
  const g = game();
  const before = snapshot(g);
  move(g, { from: 'outside.economy.money', to: 'spain.money', amount: 100, reason: 'a' });
  move(g, { from: 'outside.economy.money', to: 'spain.money', amount: 100, reason: 'b' });
  const removed = g.ledger.moves.pop()!;
  assert.ok(checkLedger(before, g).length > 0);
  g.ledger.moves.push(removed, removed);
  assert.ok(checkLedger(before, g).length > 0);
});

test('a workforce that does not match its workers is caught', () => {
  const g = game();
  const before = snapshot(g);
  g.countries[0].workforce += 1;
  assert.ok(checkLedger(before, g).some((p) => p.includes('workforce')));
});

test('the game state with its ledger saves as JSON and loads back unchanged', () => {
  const g = game();
  move(g, { from: 'outside.nature.coalKt', to: 'uk.stocks.coalKt', amount: 106, reason: 'extraction' });
  assert.deepEqual(JSON.parse(JSON.stringify(g)), g);
});
