import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState, ResourceKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { move } from '../src/game/ledger.ts';
import { basePrices, demandAndSupply, priceRatio, priceStage, worldLimits } from '../src/game/prices.ts';
import { useResources } from '../src/game/use.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { fullMinesStage } from './full-mines.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
/** Records an extraction as stage 4 does. */
function extracted(g: GameState, id: string, r: ResourceKey, amount: number): void {
  calculate(g, { rule: 'extraction', section: '53', subject: id, inputs: {}, result: { [r]: amount },
    moves: [{ from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount }] });
}

test('turn 1 has base prices: the median resource costs 0.1 × A, rarer costs more, farmland and water have none', () => {
  const g = newGame(1);
  assert.equal(g.prices.bauxiteKt, 100);
  assert.equal(g.prices.ironOreKt, 41);
  assert.equal(g.prices.uraniumTu, 3297);
  assert.equal(g.prices.food, 250); // section 6: the output that gives one food unit
  assert.equal(Object.keys(g.prices).length, 12);
  assert.equal(g.prices.farmlandHa, undefined);
  assert.equal(g.prices.waterKm3, undefined);
  const lim = worldLimits(g);
  const base = basePrices(g);
  near((base.oilKbd as number) * lim.oilKbd, (base.uraniumTu as number) * lim.uraniumTu); // one K for all
});

test('typicalPrice scales every price', () => {
  const g = newGame(1, { ...settings, typicalPrice: 0.5 } as unknown as Settings);
  assert.equal(g.prices.bauxiteKt, 500);
});

test('the ratio follows the section 53 oil example and its limits', () => {
  assert.equal(priceRatio(100, 100, settings), 1);
  assert.equal(priceRatio(120, 100, settings), 1.2);
  assert.equal(priceRatio(60, 100, settings), 0.6);
  assert.equal(priceRatio(400, 100, settings), 3);
  assert.equal(priceRatio(10, 100, settings), 0.5);
  assert.equal(priceRatio(0, 0, settings), 1);
  assert.equal(priceRatio(5, 0, settings), 3);
  assert.equal(priceRatio(0, 5, settings), 0.5);
});

test('demand counts shortfalls, not refused orders or purchases', () => {
  const g = newGame(1);
  extracted(g, 'chile', 'copperKt', 100);
  useResources(g, 'chile', { copperKt: 60 }, 'test');
  useResources(g, 'france', { copperKt: 90 }, 'test'); // has none
  useResources(g, 'france', { copperKt: 1000 }, ''); // refused
  calculate(g, { rule: 'testSale', section: '17', subject: 'france', inputs: {}, result: {},
    moves: [{ from: 'chile.stocks.copperKt', to: 'france.stocks.copperKt', amount: 40 }] });
  const { demand, supply } = demandAndSupply(g);
  assert.equal(demand.copperKt, 150);
  assert.equal(supply.copperKt, 100);
  const before = calcSnapshot(g);
  priceStage(g);
  assert.deepEqual(checkCalcLog(before, g), []);
  assert.equal(g.prices.copperKt, Math.round((basePrices(g).copperKt as number) * 1.5));
  const e = g.calcLog.entries[g.calcLog.entries.length - 1];
  assert.equal(e.rule, 'resourcePrices');
  assert.equal(e.subject, 'world');
  assert.equal(e.inputs.copperKtDemand, 150);
  assert.equal(e.result.copperKtRatio, 1.5);
});

test('burned fuel counts for the fuel burned, the rest is split by world limits in fuel units', () => {
  const g = newGame(1);
  move(g, { from: 'outside.nature.uraniumTu', to: 'france.stocks.uraniumTu', amount: 10, reason: 'test' });
  useResources(g, 'france', { fuel: 300 }, 'test'); // 10 uranium = 100 fuel, 200 not burned
  const { demand } = demandAndSupply(g);
  assert.equal(demand.lithiumT, 0);
  near(demand.coalKt + demand.gasBcm + demand.oilKbd + demand.uraniumTu / 0.1, 300);
  const lim = worldLimits(g);
  near(demand.coalKt / demand.gasBcm, lim.coalKt / lim.gasBcm);
  near((demand.uraniumTu - 10) / demand.oilKbd, lim.uraniumTu / lim.oilKbd);
});

test('lithium takes a part of unburned fuel only with Renewable energy', () => {
  const g = newGame(1);
  useResources(g, 'france', { fuel: 300 }, 'test', { renewableEnergy: true });
  const { demand } = demandAndSupply(g);
  assert.ok(demand.lithiumT > 0);
  near(demand.coalKt + demand.gasBcm + demand.oilKbd + demand.uraniumTu / 0.1 + demand.lithiumT / 0.2, 300);
});

test('a higher level of Renewable energy: burned and missing lithium count with its own amount per unit of fuel', () => {
  const g = newGame(1);
  const c = g.countries.find((x) => x.data.id === 'france') as (typeof g.countries)[number];
  c.research.level = { renewableEnergy: 10 }; // 0.1 per unit of fuel
  move(g, { from: 'outside.nature.lithiumT', to: 'france.stocks.lithiumT', amount: 10, reason: 'test' });
  useResources(g, 'france', { fuel: 300 }, 'test'); // 10 lithium = 100 fuel, 200 not burned
  const { demand } = demandAndSupply(g);
  assert.ok(demand.lithiumT > 10);
  near(demand.coalKt + demand.gasBcm + demand.oilKbd + demand.uraniumTu / 0.1 + demand.lithiumT / 0.1, 300);
});

test('nextTurn sets next turn\'s prices from this turn only; supply counts before the returns to nature', () => {
  const g = newGame(1);
  get(g, 'chile').extractionCapacity.copperKt = 1000;
  const base = basePrices(g).copperKt as number;
  nextTurn(g, { stages: { ...stages, nationalDevelopment: (st) => {
    fullMinesStage(st);
    useResources(st, 'chile', { copperKt: 800 }, 'test');
  } } });
  assert.equal(g.prices.copperKt, Math.round(base * 0.8)); // the 200 left over still count as supply
  nextTurn(g, { stages: { ...stages, nationalDevelopment: (st) => { fullMinesStage(st); } } }); // extracted but not needed
  assert.equal(g.prices.copperKt, Math.round(base * 0.5));
  assert.equal(g.prices.uraniumTu, 3297); // neither needed nor extracted
});

test('a price changed outside the log is found, and an unpriced resource has no address', () => {
  const g = newGame(1);
  const before = calcSnapshot(g);
  g.prices.oilKbd = 1;
  assert.equal(checkCalcLog(before, g).length, 1);
  assert.throws(() => calculate(g, { rule: 'x', section: '53', subject: 'world', inputs: {}, result: {},
    sets: [{ address: 'world.prices.waterKm3', value: 1 }] }));
});
