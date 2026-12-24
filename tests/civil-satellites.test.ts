// Civil satellites (Phase 12 step 5e-3, sections 47 and 48): science, price, upkeep, what they add, sharing and selling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { calculate } from '../src/game/calclog.ts';
import { civilSatelliteStage, helping } from '../src/game/civil-satellites.ts';
import { demandLimits } from '../src/game/demand.ts';
import { boostsOf, costPerKm, foodPerHectare } from '../src/game/effects.ts';
import { publicInvestmentStage } from '../src/game/investment.ts';
import { totalBoost } from '../src/game/formula.ts';
import { civilMaterialOrders, forcesClaim, materialOrders } from '../src/game/forces.ts';
import { relationsStage, relation } from '../src/game/relations.ts';
import { sanctionStage } from '../src/game/sanctions.ts';
import { sharingStage, type SharingOrder } from '../src/game/sharing.ts';
import { buildSatellites, economyMoney, satelliteStage, satelliteUpkeepStage } from '../src/game/satellites.ts';
import { tradeStage } from '../src/game/trade.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const million = 1_000_000;
const share = (g: GameState, orders: Record<string, SharingOrder>) => sharingStage(g, (id) => orders[id] ?? null, 'civil').map((r) => r.refusal);
const running = (g: GameState): string[] => Object.entries(g.civilShares).filter(([, x]) => x.status === 2).map(([k]) => k).sort();

test('an order needs Civil satellites 3 and Semiconductors 2 and never touches the military goal', () => {
  const g = newGame(1);
  const c = get(g, 'peru');
  const order = (n: number): string => satelliteStage(g, (id) => (id === 'peru' ? n : null), 'civil')[0].refusal;
  Object.assign(c.research.level, { space: 9, semiconductors: 2, satellites: 2 });
  assert.match(order(1), /Civil satellites level 3/);
  Object.assign(c.research.level, { semiconductors: 1, satellites: 3 });
  assert.match(order(1), /Semiconductors level 2/);
  c.research.level.semiconductors = 2;
  assert.match(order(1.5), /whole number/);
  assert.equal(order(2), '');
  assert.deepEqual([c.civilSatelliteGoal, c.milSatelliteGoal], [2, 0]);
});

test('the upkeep of civil satellites is 300 million each, after the military ones; what is not paid is lost', () => {
  const g = newGame(1);
  const c = get(g, 'peru');
  Object.assign(c, { milSatellites: 2, civilSatellites: 3, money: 1_300 * million });
  assert.throws(() => calculate(g, { rule: 'civilSatelliteUpkeep', section: '11', subject: 'peru', inputs: {}, result: {}, moves: [{ from: 'peru.money', to: 'outside.economy.money', amount: 5, reason: 'upkeep of the civil satellites' }] }), /must be one move/);
  satelliteUpkeepStage(g);
  assert.deepEqual([c.milSatellites, c.civilSatellites, c.money], [2, 2, 100 * million]);
});

test('each adds 1% food per hectare, 1% services, trade and finance with their limits, and lowers transport cost; 5 count', () => {
  const g = newGame(1);
  const c = get(g, 'peru');
  const s = g.settings;
  c.output.agriculture = 1_000_000;
  Object.assign(c.research.level, { biotechnology: 1, computing: 2, transport: 1, satellites: 1 });
  const all = () => { const l = demandLimits(g, c); return { food: foodPerHectare(c, s), cost: costPerKm(c, s), trade: l.trade, finance: l.finance, services: l.servicesCapital, tourism: l.tourism, boosts: (['agriculture', 'mining', 'energy', 'industry', 'manufacturing', 'services', 'tourism', 'trade', 'finance'] as const).map((k) => totalBoost(boostsOf(c, s, k), s)) }; };
  const before = all();
  c.civilSatellites = 3;
  near(all().food, before.food); // they help only once they are counted
  civilSatelliteStage(g);
  const after = all();
  assert.equal(c.civilBenefit, 3);
  near(after.food, before.food * 1.03);
  near(after.food, 10 * 1.1 * 1.03);
  near(after.cost, (0.00001 * 1) / (1 + 0.05 + 0.03 + 0.15));
  for (const k of ['trade', 'finance', 'services'] as const) near(after[k], before[k] * 1.03);
  assert.equal(after.tourism, before.tourism);
  after.boosts.forEach((b, i) => near(b, before.boosts[i] * ([5, 7, 8].includes(i) ? 1.03 : 1)));
  c.civilSatellites = 9;
  civilSatelliteStage(g);
  assert.equal(c.civilBenefit, 5);
});

/** Peru, or another country, may build civil satellites; its economy department has this much. */
function builder(money: number, goal: number, stock: number, id = 'peru'): { g: GameState; c: CountryState } {
  const g = newGame(1);
  const c = get(g, id);
  Object.assign(c.research.level, { satellites: 3, semiconductors: 2 });
  Object.assign(c, { civilSatelliteGoal: goal, money: money * 2, nationalIncome: money * 4, budgetEfficiency: 0.8 });
  c.budget.economy = money;
  for (const [r, n] of Object.entries({ rareEarthsT: 40_000, lithiumT: 20_000, bauxiteKt: 100_000, oilKbd: 100_000 })) c.stocks[r as 'lithiumT'] = n * stock;
  return { g, c };
}

test('the economy department builds: price ÷ efficiency, materials, and the money for next year\'s materials is kept', () => {
  const { g, c } = builder(6000 * million, 4, 1);
  buildSatellites(g, c, 'civil');
  assert.deepEqual([c.civilSatellites, c.milSatellites, c.stocks.lithiumT, c.stocks.oilKbd], [1, 0, 0, 0]);
  assert.equal(c.budget.economy, 3500 * million);
  assert.equal(c.money, 9500 * million);
  const e = g.calcLog.entries.find((x) => x.rule === 'civilSatellitesBuilt');
  assert.equal(e?.result.forNextYear, 2 + 1);
  const kept = c.budget.economy - economyMoney(g, c);
  assert.ok(kept > 0);
  const invest = (amount: number): string => publicInvestmentStage(g, (id) => (id === 'peru' ? [{ countryId: 'peru', sector: 'industry', amount }] : []))[0].reason;
  assert.match(invest(c.budget.economy - kept + 1), /not enough money/);
  assert.equal(invest(c.budget.economy - kept), '');
  // Trade: the three satellites' materials and a quarter more, paid by economy.
  assert.deepEqual(civilMaterialOrders(g).map((o) => [o.resource, o.amount]).sort(), [['bauxiteKt', 375_000], ['lithiumT', 75_000], ['oilKbd', 375_000], ['rareEarthsT', 150_000]]);
  get(g, 'chile').stocks.lithiumT = 1_000_000;
  const before = c.budget.economy;
  tradeStage(g);
  assert.equal(c.stocks.lithiumT, 75_000);
  assert.ok(c.budget.economy < before && c.budget.economy >= 0);
  assert.ok(g.ledger.moves.filter((m) => m.from === 'peru.money' && (m.reason ?? '').includes('lithiumT')).every((m) => m.department === 'economy'));
});

test('without materials or money nothing is built, and the log says why', () => {
  for (const [money, stock, why] of [[6000 * million, 0, /rareEarthsT/], [2000 * million, 9, /money/]] as const) {
    const { g, c } = builder(money, 1, stock);
    buildSatellites(g, c, 'civil');
    assert.equal(c.civilSatellites, 0);
    assert.match(g.calcLog.entries.find((x) => x.rule === 'civilSatellitesBuilt')?.note ?? '', why);
  }
});

/** Peru with civil satellites; the others have this much for economy. */
function giver(n: number, economy = 1000 * million): GameState {
  const g = newGame(1);
  get(g, 'peru').civilSatellites = n;
  for (const id of ['chile', 'france', 'spain']) { get(g, id).money = 5000 * million; get(g, id).budget.economy = economy; }
  return g;
}

test('a sale is paid at the start of each year in which it helps, the first one included, and only then helps', () => {
  const g = giver(2);
  assert.deepEqual(share(g, { peru: { offer: [{ to: 'france', price: 100 * million }] }, france: {} }), ['']);
  g.turn++;
  assert.deepEqual(share(g, { france: { accept: ['peru'] } }), ['']);
  assert.deepEqual(running(g), ['peru|france']);
  const france = get(g, 'france');
  assert.deepEqual([france.money, france.civilBenefit], [5000 * million, 0]);
  civilSatelliteStage(g);
  assert.deepEqual([france.money, france.budget.economy, get(g, 'peru').money, france.civilBenefit], [4900 * million, 900 * million, 100 * million, 1]);
  assert.equal(get(g, 'peru').civilBenefit, 2); // it still helps its owner
  france.budget.economy = 100 * million - 1;
  civilSatelliteStage(g);
  assert.deepEqual([running(g), france.money, france.civilBenefit], [[], 4900 * million, 0]);
});

test('refusals: price above 100 million, more receivers than satellites, no satellite; military and civil ones are apart', () => {
  const g = giver(1);
  get(g, 'chile').milSatellites = 3;
  const offer = (from: string, to: string, price = 0): string => share(g, { [from]: { offer: [{ to, price }] } })[0];
  assert.match(offer('peru', 'france', 100 * million + 1), /from 0 to 100000000/);
  assert.match(offer('chile', 'france'), /there is no satellite/);
  assert.equal(offer('peru', 'france'), ''); // France has no orders: it accepts at once
  assert.match(offer('peru', 'france'), /already uses a civil satellite/);
  assert.match(offer('peru', 'spain'), /already serves another country/);
  assert.deepEqual([running(g), Object.keys(g.satelliteShares)], [['peru|france'], []]);
});

test('own and received ones count together up to 5; lost satellites and sanctions end the newest sharing', () => {
  const g = giver(2);
  const france = get(g, 'france');
  france.civilSatellites = 4;
  for (const id of ['chile', 'spain']) get(g, id).civilSatellites = 1;
  share(g, Object.fromEntries(['peru', 'chile', 'spain'].map((id) => [id, { offer: [{ to: 'france', price: 0 }] }])));
  g.turn++;
  share(g, { peru: { offer: [{ to: 'italy', price: 0 }] } });
  assert.equal(helping(g, france), 5);
  france.civilSatellites = 1;
  assert.equal(helping(g, france), 4);
  get(g, 'peru').civilSatellites = 1;
  civilSatelliteStage(g);
  assert.deepEqual(running(g), ['chile|france', 'peru|france', 'spain|france']);
  sanctionStage(g, (id) => (id === 'france' ? { lift: [], impose: ['chile'] } : null));
  share(g, {});
  assert.deepEqual([running(g), france.civilBenefit], [['peru|france', 'spain|france'], 4]); // what helped this year goes on to its end
  civilSatelliteStage(g);
  assert.equal(france.civilBenefit, 3);
});

test('a free civil satellite improves relations like a free view, both together only once; a sale does not', () => {
  const after = (civil: number | null, military: number | null): number => {
    const g = giver(2);
    get(g, 'peru').milSatellites = 2;
    for (const [store, price] of [['civilShares', civil], ['satelliteShares', military]] as const) if (price !== null) g[store]['peru|france'] = { giver: 'peru', receiver: 'france', price, offeredTurn: 1, status: 2 };
    relationsStage(g);
    return relation(g, 'peru', 'france');
  };
  assert.deepEqual([after(0, null), after(null, 0), after(0, 0), after(5, null), after(5, 0)], [2, 2, 2, 0, 2]);
});

test('both kinds in one country: factories leave the materials of both, the military ones come first, and own mines count once', () => {
  const { g, c } = builder(3000 * million, 1, 1, 'chile');
  Object.assign(c.research.level, { space: 3 });
  Object.assign(c, { milSatelliteGoal: 1 });
  c.budget.defence = 3000 * million;
  assert.equal(forcesClaim(g, c, {}).lithiumT, 20_000); // enough for one of them
  c.stocks.lithiumT = 45_000;
  assert.equal(forcesClaim(g, c, {}).lithiumT, 20_000); // the other materials are enough for one only
  for (const r of ['rareEarthsT', 'bauxiteKt', 'oilKbd'] as const) c.stocks[r] *= 2;
  assert.equal(forcesClaim(g, c, {}).lithiumT, 40_000);
  // Next year's materials: the own mine dug 40,000 lithium, the defence list takes 25,000 of it.
  calculate(g, { rule: 'satellitesBuilt', section: '48', subject: 'chile', inputs: {}, result: { built: 0, forNextYear: 1, effective: 0, lost: 0 } });
  calculate(g, { rule: 'civilSatellitesBuilt', section: '48', subject: 'chile', inputs: {}, result: { built: 0, forNextYear: 1, effective: 0, lost: 0 } });
  c.extractionCapacity.lithiumT = 40_000;
  calculate(g, { rule: 'extraction', section: '53', subject: 'chile', inputs: {}, result: { lithiumT: 40_000 }, moves: [{ from: 'outside.nature.lithiumT', to: 'chile.stocks.lithiumT', amount: 40_000, reason: 'extraction' }] });
  assert.equal(materialOrders(g).find((o) => o.resource === 'lithiumT'), undefined);
  assert.equal(civilMaterialOrders(g).find((o) => o.resource === 'lithiumT')?.amount, 10_000);
});

test('money for exactly the price is enough', () => {
  const g = giver(1, 100 * million);
  g.civilShares['peru|france'] = { giver: 'peru', receiver: 'france', price: 100 * million, offeredTurn: 1, status: 2 };
  civilSatelliteStage(g);
  assert.deepEqual([get(g, 'france').budget.economy, get(g, 'france').civilBenefit], [0, 1]);
});
