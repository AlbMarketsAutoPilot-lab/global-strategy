// Trade alliances (Phase 9 step 2, sections 21, 22 and 24): no transport cost, first right to the ally's surplus, +10% in the trade sector.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState, GoodKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { tradeResources, transportRate, type TradeOrder } from '../src/game/trade.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { foodMissing } from '../src/game/food.ts';
import { demandLimits } from '../src/game/demand.ts';
import { formulaOutput, workersNeeded } from '../src/game/formula.ts';
import { boostsOf, sectorBoosts } from '../src/game/effects.ts';
import { economyStage } from '../src/game/production.ts';
import { allianceStage } from '../src/game/alliances.ts';
import { agreementStage } from '../src/game/agreements.ts';
import { sanctionStage } from '../src/game/sanctions.ts';
import { dealStage } from '../src/game/deals.ts';
import { openEconomy } from './open-budget.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const near = (a: number, b: number, off: number, what = ''): void => assert.ok(Math.abs(a - b) <= off, `${what} ${a} is not ${b}`);
/** Runs one part of a turn and checks the accounts and the log. */
function checked<T>(g: GameState, run: () => T): T {
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const res = run();
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return res;
}
const like = (g: GameState, a: string, b: string, value: number): void => {
  calculate(g, { rule: 'testRelation', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address: `world.relations.${[a, b].sort().join('|')}`, value }] });
};
const give = (g: GameState, id: string, r: GoodKey, amount: number): void => {
  calculate(g, { rule: 'extraction', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'test' }] });
};
const pay = (g: GameState, id: string, amount: number): void => {
  calculate(g, { rule: 'testMoney', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount, reason: 'test' }] });
  openEconomy(g, id);
};
const ally = (g: GameState, a: string, b: string, type: 'trade' | 'research' = 'trade'): void => {
  like(g, a, b, 60);
  assert.ok(allianceStage(g, (id) => (id === a ? { propose: [{ with: b, type }] } : null)).every((r) => r.refusal === ''));
};
/** Spain and France, allied on turn 1. */
function allies(type: 'trade' | 'research' = 'trade', s: Settings = settings): GameState {
  const g = newGame(1, s);
  ally(g, 'spain', 'france', type);
  return g;
}
const withAlliances = (change: Partial<Record<keyof Settings['alliances'], number>>): Settings => ({ ...settings, alliances: { ...settings.alliances, ...change } }) as unknown as Settings;
const buy = (countryId: string, amount: number, resource: TradeOrder['resource'] = 'ironOreKt'): TradeOrder => ({ countryId, resource, amount });
const from = (res: ReturnType<typeof tradeResources>, buyer: string, resource = 'ironOreKt'): Record<string, number> =>
  Object.fromEntries(res.trades.filter((t) => t.buyer === buyer && t.resource === resource).map((t) => [t.seller, t.amount]));
const total = (o: Record<string, number>): number => Object.values(o).reduce((a, b) => a + b, 0);

test('trade allies pay no transport, both ways; others and Research allies do', () => {
  const g = allies();
  const rate = (x: GameState, a: string, b: string): number => transportRate(x, get(x, a), get(x, b));
  assert.deepEqual([rate(g, 'spain', 'france'), rate(g, 'france', 'spain')], [0, 0]);
  assert.equal(rate(g, 'spain', 'portugal'), 0.02);
  assert.equal(rate(allies('research'), 'spain', 'france'), 0.02);
  const open = newGame(1); // a proposal is no alliance
  like(open, 'spain', 'france', 60);
  allianceStage(open, (id) => (id === 'spain' ? { propose: [{ with: 'france', type: 'trade' }] } : id === 'france' ? {} : null));
  assert.equal(rate(open, 'spain', 'france'), 0.02);
});

test('a trade agreement stays beside it: zero wins, and the agreement applies again when the alliance ends', () => {
  const g = newGame(1);
  like(g, 'spain', 'france', 60);
  agreementStage(g, (id) => (id === 'spain' ? { propose: ['france'] } : null));
  const rate = (): number => transportRate(g, get(g, 'spain'), get(g, 'france'));
  assert.equal(rate(), 0.01);
  ally(g, 'spain', 'france');
  assert.equal(rate(), 0);
  assert.equal(agreementStage(g).length, 0);
  assert.equal(g.agreements['france|spain'].status, 2);
  allianceStage(g, (id) => (id === 'france' ? { cancel: ['spain'] } : null));
  assert.equal(rate(), 0.01);
});

test('the example of the plan: the ally buys first, then shares equally for the rest', () => {
  const play = (allied: boolean): ReturnType<typeof tradeResources> => {
    const g = allied ? allies() : newGame(1);
    give(g, 'france', 'ironOreKt', 100);
    give(g, 'brazil', 'ironOreKt', 200);
    for (const id of ['spain', 'japan']) pay(g, id, 1e12);
    const res = checked(g, () => tradeResources(g, [buy('japan', 450), buy('spain', 150)]));
    assert.equal(g.countries.reduce((n, c) => n + c.stocks.ironOreKt, 0), 300);
    const own = g.calcLog.entries.filter((e) => e.rule === 'trade' && e.subject === 'spain' && String(e.note).startsWith('bought from france'));
    if (allied) assert.deepEqual([own[0].note, own[0].result.transport], ['bought from france, its trade ally', 0]);
    else assert.ok(own.every((e) => e.note === 'bought from france' && e.result.transport > 0));
    return res;
  };
  const plain = play(false);
  assert.deepEqual([total(from(plain, 'spain')), total(from(plain, 'japan'))], [75, 225]);
  const res = play(true);
  assert.deepEqual(from(res, 'spain'), { france: 100, brazil: 20 });
  assert.deepEqual(from(res, 'japan'), { brazil: 180 });
  assert.equal(res.orders[1].notAvailable, 30);
});

test('no more than it ordered; what the ally does not want goes to the others; both ways at once', () => {
  const g = allies();
  give(g, 'france', 'ironOreKt', 100);
  give(g, 'spain', 'copperKt', 40);
  for (const id of ['spain', 'france', 'japan']) pay(g, id, 1e12);
  const res = checked(g, () => tradeResources(g, [buy('japan', 500), buy('japan', 500, 'copperKt'), buy('spain', 30), buy('france', 25, 'copperKt')]));
  assert.deepEqual([from(res, 'spain'), from(res, 'japan')], [{ france: 30 }, { france: 70 }]);
  assert.deepEqual([from(res, 'france', 'copperKt'), from(res, 'japan', 'copperKt')], [{ spain: 25 }, { spain: 15 }]);
  const research = allies('research'); // no first right without a Trade alliance
  give(research, 'france', 'ironOreKt', 100);
  for (const id of ['spain', 'japan']) pay(research, id, 1e12);
  const r = tradeResources(research, [buy('japan', 150), buy('spain', 50)]);
  assert.deepEqual([total(from(r, 'spain')), total(from(r, 'japan'))], [25, 75]);
});

test('order: science metals, agreed deals, allies, world market; science metals have no first right but no transport', () => {
  const g = allies();
  give(g, 'france', 'copperKt', 100);
  for (const id of ['spain', 'japan', 'chile', 'italy']) pay(g, id, 1e12);
  dealStage(g, (id) => (id === 'japan' ? { offers: [{ side: 'buy', with: 'france', resource: 'copperKt', amount: 30 }] } : null));
  assert.equal(Object.values(g.deals)[0].status, 2);
  const chile = get(g, 'chile');
  calculate(g, { rule: 'testBudget', section: 'test', subject: 'chile', inputs: {}, result: {}, sets: [{ address: 'chile.budget.economy', value: 5e11 }, { address: 'chile.budget.science', value: 5e11 }] });
  assert.equal(chile.budget.science, 5e11);
  const res = checked(g, () => tradeResources(g, [buy('italy', 500, 'copperKt'), buy('spain', 60, 'copperKt')], [buy('chile', 20, 'copperKt')], Object.values(g.deals)));
  assert.deepEqual([from(res, 'chile', 'copperKt').france, res.deals[0].amount, from(res, 'spain', 'copperKt').france, from(res, 'italy', 'copperKt').france], [20, 30, 50, undefined]);

  // Two science departments, one of them the ally's: equal shares, and only the ally pays no transport.
  const s = allies();
  give(s, 'france', 'copperKt', 100);
  for (const id of ['spain', 'japan']) {
    pay(s, id, 1e12);
    calculate(s, { rule: 'testBudget', section: 'test', subject: id, inputs: {}, result: {}, sets: [{ address: `${id}.budget.economy`, value: 0 }, { address: `${id}.budget.science`, value: 1e12 }] });
  }
  const metals = checked(s, () => tradeResources(s, [], [buy('japan', 100, 'copperKt'), buy('spain', 100, 'copperKt')])).trades;
  assert.deepEqual(metals.map((t) => [t.buyer, t.amount, t.transport > 0]).sort(), [['japan', 50, true], ['spain', 50, false]]);
});

test('deals between trade allies pay no transport', () => {
  const g = allies();
  give(g, 'france', 'copperKt', 100);
  pay(g, 'spain', 1e12);
  dealStage(g, (id) => (id === 'spain' ? { offers: [{ side: 'buy', with: 'france', resource: 'copperKt', amount: 30, percent: 120 }] } : null));
  const [d] = checked(g, () => tradeResources(g, [], [], Object.values(g.deals))).deals;
  assert.deepEqual([d.amount, d.transport, d.paid > 0], [30, 0, true]);
  assert.match(g.calcLog.entries[d.calcId - 1].note as string, /^bought from france, its trade ally by one-time deal/);
});

test('an ally short of money: all its orders are cut alike, its ally\'s goods stay first, and the rest goes to the others', () => {
  const g = allies();
  give(g, 'france', 'ironOreKt', 1000);
  give(g, 'brazil', 'ironOreKt', 1000);
  give(g, 'chile', 'copperKt', 1000);
  const iron = g.prices.ironOreKt as number;
  const copper = g.prices.copperKt as number;
  const full = 1000 * iron + 1000 * copper;
  pay(g, 'spain', Math.floor(full / 2));
  pay(g, 'japan', 1e12);
  const res = checked(g, () => tradeResources(g, [buy('spain', 1000), buy('spain', 1000, 'copperKt'), buy('japan', 1500)]));
  const bought = from(res, 'spain');
  assert.deepEqual(Object.keys(bought), ['france']);
  const copperBought = total(from(res, 'spain', 'copperKt'));
  const money = Math.floor(full / 2);
  near(bought.france, (1000 * money) / (full + 1000 * copper * transportRate(g, get(g, 'spain'), get(g, 'chile'))), 1, 'iron');
  near(copperBought / bought.france, 1, 0.01, 'both cut alike');
  assert.equal(total(from(res, 'japan')), 1500); // 1,000 from Brazil and what Spain gave up in France
  assert.ok(get(g, 'spain').money >= 0 && get(g, 'spain').money < copper * 2);
});

test('sanctions of others change nothing between allies; the ally goes before a sanctioned country with few sellers', () => {
  const g = allies();
  give(g, 'france', 'ironOreKt', 100);
  give(g, 'brazil', 'ironOreKt', 100);
  for (const id of ['spain', 'japan', 'egypt']) pay(g, id, 1e12);
  assert.equal(sanctionStage(g, (id) => (id === 'brazil' ? { impose: ['egypt'] } : null))[0].refusal, '');
  const res = checked(g, () => tradeResources(g, [buy('egypt', 100), buy('japan', 100), buy('spain', 80)]));
  assert.deepEqual([from(res, 'spain'), from(res, 'egypt'), from(res, 'japan')], [{ france: 80 }, { france: 20 }, { brazil: 100 }]);
});

test('food: the ally\'s people buy its surplus first, up to what they miss, without transport', () => {
  const play = (allied: boolean): { g: GameState; bought: number; missing: number; trades: CalcEntry[]; surplus: number } => {
    const g = newGame(1);
    economyStage(g);
    const buyer = get(g, 'egypt');
    const around = [...buyer.landNeighbours, ...buyer.seaNeighbours].map((n) => n.id).sort((a, b) => get(g, b).stocks.food - get(g, a).stocks.food);
    const seller = around[0]; // the neighbour with the most food left
    if (allied) ally(g, 'egypt', seller);
    if (get(g, seller).stocks.food < 1000) give(g, seller, 'food', 1000);
    for (const c of g.countries) c.peopleMoney = 1e15;
    const surplus = get(g, seller).stocks.food;
    const missing = foodMissing(buyer);
    const bought = checked(g, () => tradeFood(g)).get('egypt') as number;
    const trades = g.calcLog.entries.filter((e) => e.rule === 'foodTrade' && String(e.note).startsWith(`bought from ${seller}`));
    return { g, bought, missing, trades, surplus };
  };
  const { bought, missing, trades, surplus } = play(true);
  assert.ok(missing > surplus && bought <= missing);
  assert.equal(trades.length, 1);
  assert.deepEqual([trades[0].subject, trades[0].result.food, trades[0].result.transport], ['egypt', surplus, 0]);
  assert.match(String(trades[0].note), /, its trade ally by the people$/);
  assert.ok(play(false).trades.every((e) => e.result.transport > 0));
});

/** Australia with coal, power and a trade sector bigger than its limit; allied to New Zealand or not. */
function trader(allied: boolean, s: Settings = settings): { g: GameState; c: CountryState } {
  const g = newGame(1, s);
  if (allied) ally(g, 'australia', 'new-zealand');
  const c = get(g, 'australia');
  c.extractionCapacity.coalKt = 1000000;
  Object.assign(c.jobs.unskilled, { mining: 800000, energy: 100000, trade: 500000 });
  c.jobs.unskilled.services -= 1400000;
  Object.assign(c.capital, { energy: 1e8, trade: 5e8 });
  c.output.industry = 1e9;
  return { g, c };
}

test('+10% at the demand limit: the limit and the output rise, workers and capital stay, energy follows output', () => {
  const [plain, allied] = [trader(false), trader(true)];
  assert.equal(demandLimits(plain.g, plain.c).trade, 2e8);
  near(demandLimits(allied.g, allied.c).trade, 2.2e8, 1e-6);
  for (const k of ['tourism', 'finance', 'servicesCapital'] as const) assert.equal(demandLimits(allied.g, allied.c)[k], demandLimits(plain.g, plain.c)[k]);
  const entry = (g: GameState, rule: string): CalcEntry => { const e = g.calcLog.entries.find((x) => x.rule === rule && x.subject === 'australia'); assert.ok(e); return e; };
  for (const { g } of [plain, allied]) checked(g, () => economyStage(g));
  assert.equal(plain.c.output.trade, 2e8);
  near(allied.c.output.trade, 2.2e8, 1);
  const [p, a] = [entry(plain.g, 'production'), entry(allied.g, 'production')];
  assert.deepEqual([p.inputs.tradeAllianceBonus, a.inputs.tradeAllianceBonus], [undefined, 0.1]);
  assert.equal(a.inputs.tradeEffectiveWorkers, p.inputs.tradeEffectiveWorkers);
  assert.equal(entry(allied.g, 'employment').inputs.tradeWithoutJob, entry(plain.g, 'employment').inputs.tradeWithoutJob);
  near(a.inputs.energyNeeded - p.inputs.energyNeeded, (0.2 * 0.2e8) / 1000, 1.01, 'energy');
  const other = allied.g.calcLog.entries.find((x) => x.rule === 'production' && x.subject === 'new-zealand'); // no trade sector: no bonus
  assert.equal(other?.inputs.tradeAllianceBonus, undefined);
});

test('+10% below the limit: the same workers and capital make 10% more; only the trade sector', () => {
  const [plain, allied] = [trader(false), trader(true)];
  for (const { g, c } of [plain, allied]) {
    c.output.industry = 1e13;
    c.capital.energy = 1e9; // enough power for both
    checked(g, () => economyStage(g));
  }
  near(allied.c.output.trade / plain.c.output.trade, 1.1, 1e-6);
  for (const k of ['services', 'agriculture', 'mining'] as const) assert.equal(allied.c.output[k], plain.c.output[k]);
  const { g, c } = allied;
  const b = sectorBoosts(g, c, 'trade');
  near(formulaOutput({ effective: 1000, capital: 1e6, ...b, supply: 1 }, settings), 1.1 * formulaOutput({ effective: 1000, capital: 1e6, ...boostsOf(c, settings, 'trade'), supply: 1 }, settings), 1e-6);
  near(workersNeeded(1.1e7, 3e6, b, settings), workersNeeded(1e7, 3e6, boostsOf(c, settings, 'trade'), settings), 1e-6);
  assert.deepEqual(sectorBoosts(g, c, 'finance'), boostsOf(c, settings, 'finance'));
  assert.equal(sectorBoosts(allies('research'), c, 'trade').allianceBonus, 0);
});

test('all benefits end with the alliance, and wrong settings are refused', () => {
  const { g, c } = trader(true);
  g.turn = 10;
  allianceStage(g);
  near(demandLimits(g, c).trade, 2.2e8, 1e-6);
  g.turn = 11;
  allianceStage(g);
  assert.equal(demandLimits(g, c).trade, 2e8);
  assert.equal(transportRate(g, c, get(g, 'new-zealand')), 0.02);
  give(g, 'new-zealand', 'ironOreKt', 100);
  for (const id of ['australia', 'japan']) pay(g, id, 1e12);
  assert.equal(total(from(tradeResources(g, [buy('japan', 100), buy('australia', 100)]), 'australia')), 50);

  for (const bonus of [-0.1, NaN]) assert.throws(() => demandLimits(...((x): [GameState, CountryState] => [x, get(x, 'spain')])(allies('trade', withAlliances({ tradeBonus: bonus })))), /tradeBonus/);
  for (const share of [-0.1, 1.1, NaN]) {
    const x = allies('trade', withAlliances({ tradeTransportShare: share }));
    assert.throws(() => transportRate(x, get(x, 'spain'), get(x, 'france')), /tradeTransportShare/);
  }
});
