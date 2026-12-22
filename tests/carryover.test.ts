import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calculate, calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, move, snapshot } from '../src/game/ledger.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { carryOverStage } from '../src/game/carryover.ts';
import { useResources } from '../src/game/use.ts';
import { nextTurn, stages } from '../src/game/turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const withYears = (y: Partial<Record<ResourceKey, number | null>>): Settings =>
  ({ ...settings, stockCarryOver: { ...settings.stockCarryOver, ...y } }) as unknown as Settings;
function give(g: GameState, id: string, r: ResourceKey, amount: number): void {
  move(g, { from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'test' });
}
function sell(g: GameState, from: string, to: string, r: ResourceKey, amount: number): void {
  calculate(g, { rule: 'testSale', section: '17', subject: to, inputs: {}, result: { amount },
    moves: [{ from: `${from}.stocks.${r}`, to: `${to}.stocks.${r}`, amount, reason: 'test sale' }] });
}
/** Runs the rule, then checks that the accounts and the log agree. */
function run(g: GameState): void {
  const l = snapshot(g);
  const v = calcSnapshot(g);
  carryOverStage(g);
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
}

test('unused surplus goes back to nature and is logged with its reason', () => {
  const g = newGame(1);
  give(g, 'chile', 'copperKt', 500);
  run(g);
  assert.equal(get(g, 'chile').stocks.copperKt, 0);
  assert.equal(g.ledger.outside['outside.nature.copperKt'], 0);
  const m = g.ledger.moves[g.ledger.moves.length - 1];
  assert.equal(m.to, 'outside.nature.copperKt');
  assert.equal(m.reason, 'surplus not stored');
  const e = JSON.stringify(g.calcLog);
  for (const s of ['stockCarryOver', '"copperKtLost":500', '"copperKtKept":0']) assert.ok(e.includes(s), s);
});

test('nothing is logged for a country with nothing to lose', () => {
  const g = newGame(1);
  const before = g.ledger.moves.length;
  run(g);
  assert.equal(g.ledger.moves.length, before);
});

test('bought goods last until the end of the next turn, even with no yearly limit of their own', () => {
  const g = newGame(1);
  assert.equal(yearlyLimit(get(g, 'japan'), 'bauxiteKt'), 0);
  give(g, 'australia', 'bauxiteKt', 1000);
  sell(g, 'australia', 'japan', 'bauxiteKt', 300);
  run(g);
  assert.equal(get(g, 'japan').stocks.bauxiteKt, 300);
  assert.equal(get(g, 'australia').stocks.bauxiteKt, 0);
  g.turn += 1;
  useResources(g, 'japan', { bauxiteKt: 200 }, 'test');
  give(g, 'australia', 'bauxiteKt', 50);
  sell(g, 'australia', 'japan', 'bauxiteKt', 50);
  run(g);
  assert.equal(get(g, 'japan').stocks.bauxiteKt, 50); // the 100 left from last turn are lost
});

test('a cap is years of the yearly limit, rounded down; bought goods come on top; null has no cap', () => {
  const g = newGame(1, withYears({ copperKt: 1 / 3, oilKbd: null }));
  const limit = yearlyLimit(get(g, 'chile'), 'copperKt');
  give(g, 'chile', 'copperKt', limit);
  give(g, 'chile', 'oilKbd', 123456789);
  give(g, 'peru', 'copperKt', 7);
  sell(g, 'peru', 'chile', 'copperKt', 7);
  run(g);
  assert.equal(get(g, 'chile').stocks.copperKt, Math.floor(limit / 3) + 7);
  assert.equal(get(g, 'chile').stocks.oilKbd, 123456789);
});

test('a wrong setting stops with an error', () => {
  for (const y of [-1, NaN, Infinity]) assert.throws(() => carryOverStage(newGame(1, withYears({ oilKbd: y }))), /stockCarryOver/);
});

test('20 turns: use sees this turn\'s extraction, no stock is left, farmland and water do not pile up', () => {
  const g = newGame(1);
  const run2 = { ...stages, nationalDevelopment: (s: GameState) => {
    stages.nationalDevelopment(s);
    const need = get(s, 'albania').stocks.farmlandHa; // what farming left (Phase 5 step 4)
    assert.ok(need > 0 && need < yearlyLimit(get(s, 'albania'), 'farmlandHa'));
    assert.equal(useResources(s, 'albania', { farmlandHa: need }, 'test').share, 1);
  } };
  for (let i = 0; i < 20; i++) {
    nextTurn(g, { stages: run2 });
    for (const c of g.countries) for (const r of resourceKeys) assert.equal(c.stocks[r], 0, `${c.data.id} ${r}`);
  }
});
