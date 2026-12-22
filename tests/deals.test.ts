// Deals at an own price (Phase 8 step 3): offers, answers, delivery, shortages, the market order, and that a market without
// deals trades exactly as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, type CountryState, type GoodKey, type ResourceKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, move, snapshot } from '../src/game/ledger.ts';
import { tradeResources, tradeStage, transportRate, type TradeOrder } from '../src/game/trade.ts';
import { dealStage, surplusLeft, type DealOffer, type DealOrder, type DealResult } from '../src/game/deals.ts';
import { relation, relationsStage } from '../src/game/relations.ts';
import { diplomacyStage, tradeInTurn } from '../src/game/diplomacy.ts';
import { carryOverStage } from '../src/game/carryover.ts';
import { gdpStage } from '../src/game/gdp.ts';
import { demandAndSupply } from '../src/game/prices.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { economyStage } from '../src/game/production.ts';
import { workforceStage } from '../src/game/workforce.ts';
import { scienceStage } from '../src/game/science.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../src/game/investment.ts';
import { lastTurnInputs, populationStage } from '../src/game/population.ts';
import { countShortage } from '../src/game/food.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { departmentStage } from '../src/game/departments.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { developmentPlan } from '../src/dev/dev-plan.ts';
import { openEconomy } from './open-budget.ts';

const priced = resourceKeys.filter((r) => settings.pricedResources[r]);
const random = (start: number): ((n: number) => number) => {
  let seed = start;
  return (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
};

/** A made-up market with its own prices: alliances, buyers short of money, goods short, science departments that buy first. */
function madeUpMarket(k: number, rnd: (n: number) => number): { g: GameState; orders: TradeOrder[]; science: TradeOrder[] } {
  const g = newGame(1, { ...settings, transportCost: { base: 0.02, perKm: 0.00001, landlockedExtra: 0.05, perTransportLevel: 0.05, perSatellitesLevel: 0.03 } } as unknown as Settings);
  for (const [i, r] of priced.entries()) g.prices[r] = 20 + 37 * i;
  const orders: TradeOrder[] = [];
  const science: TradeOrder[] = [];
  for (const c of g.countries) {
    if (rnd(k % 2 === 0 ? 20 : 3) !== 0) continue;
    const id = c.data.id;
    if (rnd(3) === 0) c.allianceId = `a${rnd(3)}`;
    const money = rnd(3) === 0 ? 1_000_000_000 : 1 + rnd(400_000);
    move(g, { from: 'outside.economy.money', to: `${id}.money`, amount: money, reason: 'test' });
    c.budget.science = Math.floor(money / 10);
    c.budget.economy = money - c.budget.science;
    for (const r of priced) {
      if (rnd(3) === 0) move(g, { from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount: 1 + rnd(60), reason: 'test' });
      if (rnd(3) === 0) orders.push({ countryId: id, resource: r, amount: 1 + rnd(80) });
    }
    if (rnd(2) === 0) science.push({ countryId: id, resource: 'copperKt', amount: 1 + rnd(9) });
  }
  return { g, orders, science };
}

test('without deals every trade is exactly as before: 40 made-up markets, recorded before deals were built', () => {
  const rnd = random(2026);
  const seen = createHash('sha256');
  let trades = 0;
  for (let k = 0; k < 40; k++) {
    const { g, orders, science } = madeUpMarket(k, rnd);
    const from = g.ledger.moves.length;
    const res = tradeResources(g, orders, science);
    trades += res.trades.length;
    seen.update(JSON.stringify([res.orders, res.trades, g.ledger.moves.slice(from).map((m) => [m.from, m.to, m.amount, m.reason]), g.calcLog.entries]));
  }
  assert.equal(trades, 8584);
  // Recorded again in Phase 8b (owner, 22 December 2026), when distances were rounded to a millionth of a km: 10 of the 8,584
  // trades changed, all in one market; compared one by one, the others are as recorded before deals were built.
  assert.equal(seen.digest('hex'), '83f0ef5ef340782c277e0667cb9ca04e1215340eeffc1229a2aa42367263fc99');
});

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const give = (g: GameState, id: string, r: GoodKey, amount: number): void => {
  calculate(g, { rule: 'extraction', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'test' }] });
};
const pay = (g: GameState, id: string, amount: number): void => {
  calculate(g, { rule: 'testMoney', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount, reason: 'test' }] });
  openEconomy(g, id);
};
const like = (g: GameState, a: string, b: string, value: number): void => {
  calculate(g, { rule: 'testRelation', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address: `world.relations.${[a, b].sort().join('|')}`, value }] });
};
/** Stage 6 with these orders; every other country has none. Checks the accounts and the log. */
function talk(g: GameState, orders: Record<string, DealOrder> = {}): DealResult[] {
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const res = dealStage(g, (id) => orders[id] ?? null);
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return res;
}
function market(g: GameState, orders: TradeOrder[] = []): ReturnType<typeof tradeStage> {
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const res = tradeStage(g, orders);
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return res;
}
const want = (from: string, amount: number, percent = 100, more: Partial<DealOffer> = {}): DealOffer => ({ side: 'buy', with: from, resource: 'copperKt', amount, percent, ...more });
const sells = (to: string, amount: number, percent = 100, more: Partial<DealOffer> = {}): DealOffer => ({ side: 'sell', with: to, resource: 'copperKt', amount, percent, ...more });
/** A world where Chile has copper and three buyers have money; copper costs 100. */
function world(copper = 100): GameState {
  const g = newGame(1);
  g.prices.copperKt = 100;
  give(g, 'chile', 'copperKt', copper);
  for (const id of ['portugal', 'japan', 'france']) pay(g, id, 10_000_000);
  return g;
}

test('a buy offer to a country without orders is agreed in stage 6 and delivered in stage 8, at its own price plus transport, all logged', () => {
  const g = world();
  const [offer, yes] = talk(g, { portugal: { offers: [want('chile', 33, 115)] } });
  assert.deepEqual([offer.what, offer.refusal, yes.countryId, yes.what, yes.deal, yes.refusal], ['offer', '', 'chile', 'accept', offer.deal, '']);
  assert.deepEqual(g.deals[offer.deal], { id: offer.deal, seller: 'chile', buyer: 'portugal', resource: 'copperKt', amount: 33, percent: 115, standing: false, offeredBy: 'portugal', offeredTurn: 1, status: 2 });
  const { deals: [d] } = market(g);
  const transport = Math.ceil(3795 * transportRate(g, get(g, 'portugal'), get(g, 'chile')));
  assert.deepEqual([d.amount, d.paid, d.transport, d.cutForMoney, d.notAvailable], [33, 3795, transport, 0, 0]);
  assert.equal(get(g, 'chile').money, 3795);
  assert.equal(get(g, 'portugal').money, 10_000_000 - 3795 - transport);
  assert.equal(get(g, 'portugal').budget.economy, get(g, 'portugal').money);
  assert.equal(get(g, 'portugal').stocks.copperKt, 33);
  const e = g.calcLog.entries[d.calcId - 1];
  assert.deepEqual([e.rule, e.subject, e.result.worldValue, e.note], ['dealTrade', 'portugal', 3300, `bought from chile by one-time deal ${offer.deal}`]);
  assert.deepEqual(g.deals, {}); // a one-time deal is over
  assert.equal(market(g).deals.length, 0);
});

test('a price that is not whole money is rounded up once per delivery', () => {
  const g = world();
  g.prices.copperKt = 7;
  talk(g, { portugal: { offers: [want('chile', 3, 101)] } });
  assert.equal(market(g).deals[0].paid, 22); // 21.21
});

test('a country without orders: sells its surplus from the world price and from relation −20, highest price first, and never buys', () => {
  const g = world();
  give(g, 'portugal', 'copperKt', 50);
  like(g, 'chile', 'japan', -20);
  like(g, 'chile', 'france', -20.5);
  pay(g, 'spain', 1_000_000);
  pay(g, 'italy', 1_000_000);
  const res = talk(g, { portugal: { offers: [want('chile', 60, 100), sells('germany', 5, 50)] }, japan: { offers: [want('chile', 70, 120)] },
    france: { offers: [want('chile', 1, 200)] }, spain: { offers: [want('chile', 1, 99)] }, italy: { offers: [want('chile', 30, 100)] } });
  const by = (id: string): string => {
    const n = res.find((x) => x.what === 'offer' && x.countryId === id)?.deal;
    const a = res.find((x) => x.deal === n && x.what !== 'offer') as DealResult;
    return `${a.what}: ${(g.calcLog.entries[a.calcId - 1].note as string).split('once: ')[1] ?? ''}`;
  };
  assert.equal(by('japan'), 'accept: ');
  assert.equal(by('portugal'), 'refuse: more than the surplus: 30 of copperKt not yet promised');
  assert.equal(by('italy'), 'accept: ');
  assert.equal(by('france'), 'refuse: the relation is below -20');
  assert.equal(by('spain'), 'refuse: the price is below 100% of the world price');
  const sold = g.calcLog.entries.find((e) => e.rule === 'dealAnswer' && e.subject === 'germany');
  assert.match(sold?.note as string, /not accepted: .*it does not buy without its own orders$/);
  assert.deepEqual(Object.values(g.deals).map((d) => [d.buyer, d.status]).sort(), [['italy', 2], ['japan', 2]]);
  assert.equal(surplusLeft(g, get(g, 'chile'), 'copperKt'), 0);
});

test('equal prices: the oldest offer first', () => {
  const g = world(50);
  talk(g, { japan: { offers: [want('chile', 40)] }, portugal: { offers: [want('chile', 30)] } });
  const first = Math.min(...g.calcLog.entries.filter((e) => e.rule === 'dealOffer').map((e) => e.id));
  assert.deepEqual(Object.keys(g.deals), [String(first)]);
});

test('a country with its own orders answers the next turn; an offer lapses after that; cancelling and refusing', () => {
  const g = world();
  const offers = [want('chile', 10), want('chile', 5, 150, { resource: 'ironOreKt' })];
  give(g, 'chile', 'ironOreKt', 9);
  const [a, b] = talk(g, { chile: {}, portugal: { offers } });
  const [c] = talk(g, { chile: { offers: [sells('japan', 20, 80)] }, japan: {} });
  assert.deepEqual(Object.values(g.deals).map((d) => d.status), [1, 1, 1]);
  assert.equal(market(g).deals.length, 0); // nothing agreed
  g.turn = 2;
  const res = talk(g, { chile: { accept: [a.deal], refuse: [b.deal] }, portugal: {}, japan: {} });
  assert.deepEqual(res.map((x) => [x.what, x.refusal]), [['refuse', ''], ['accept', '']]);
  assert.deepEqual(Object.values(g.deals).map((d) => [d.id, d.status]), [[a.deal, 2]]);
  assert.match(g.calcLog.entries.find((e) => e.rule === 'dealEnd')?.note as string, new RegExp(`^nobody answered: chile sells 20 copperKt to japan at 80%`));
  assert.ok(c.deal > 0);
  // An own open offer can be taken back in the same turn's next look, and then not be accepted.
  const [o] = talk(g, { portugal: { offers: [want('chile', 3, 100, { resource: 'ironOreKt' })] }, chile: {} });
  const back = talk(g, { portugal: { cancel: [o.deal] }, chile: { accept: [o.deal] } });
  assert.equal(back[0].refusal, '');
  assert.match(back[1].refusal, /no open offer or deal of this country/);
});

test('a standing deal repeats at each turn\'s world price until one side cancels, and delivers what it can', () => {
  const g = world(100);
  const [o] = talk(g, { portugal: { offers: [want('chile', 80, 150, { standing: true })] } });
  assert.deepEqual([market(g).deals[0].amount, get(g, 'chile').money], [80, 12000]);
  g.turn = 2;
  g.prices.copperKt = 200;
  talk(g);
  const second = market(g).deals[0]; // 20 left
  assert.deepEqual([second.amount, second.notAvailable, second.paid], [20, 60, 6000]);
  g.turn = 3;
  assert.equal(market(g).deals[0].amount, 0); // nothing to deliver, but the deal stands
  assert.equal(g.calcLog.entries.at(-1)?.note, `bought from chile by standing deal ${o.deal}: not enough for sale`);
  assert.equal(tradeInTurn(g, 3).size, 0);
  assert.equal(talk(g, { chile: { cancel: [o.deal] } })[0].refusal, '');
  assert.deepEqual(g.deals, {});
});

test('a country without orders ends a standing deal below relation −20; a deal between new allies ends', () => {
  const g = world();
  talk(g, { portugal: { offers: [want('chile', 5, 100, { standing: true })] }, japan: { offers: [want('chile', 5, 100, { standing: true })] } });
  like(g, 'chile', 'portugal', -21);
  get(g, 'japan').allianceId = 'a';
  get(g, 'chile').allianceId = 'a';
  const res = talk(g, { portugal: {} });
  assert.deepEqual(res.map((x) => [x.countryId, x.what]), [['chile', 'cancel']]);
  assert.deepEqual(g.deals, {});
  assert.ok(g.calcLog.entries.some((e) => e.rule === 'dealEnd' && /^the two are allies now/.test(e.note as string)));
});

test('goods short: every deal of the seller gets the same share; the world market gets nothing', () => {
  const g = world(100);
  talk(g, { portugal: { offers: [want('chile', 60, 100, { standing: true })] }, japan: { offers: [want('chile', 40, 200, { standing: true })] } });
  g.turn = 2;
  move(g, { from: 'chile.stocks.copperKt', to: 'outside.nature.copperKt', amount: 50, reason: 'test' });
  const res = market(g, [{ countryId: 'france', resource: 'copperKt', amount: 10 }]);
  assert.deepEqual(res.deals.map((d) => [d.deal.buyer, d.amount]).sort(), [['japan', 20], ['portugal', 30]]);
  assert.equal(res.orders[0].bought, 0);
});

test('money short: all deals of the buyer are cut alike; the goods go to the seller\'s other deals, then to the world market', () => {
  const g = world(100);
  give(g, 'chile', 'ironOreKt', 100);
  g.prices.ironOreKt = 100;
  const iron = { resource: 'ironOreKt' as ResourceKey };
  const rate = 1 + transportRate(g, get(g, 'spain'), get(g, 'chile'));
  pay(g, 'spain', Math.ceil(10_000 * rate) + 2); // half of its deals
  talk(g, { spain: { offers: [want('chile', 100, 100, { standing: true }), want('chile', 100, 100, { ...iron, standing: true })] } });
  give(g, 'chile', 'copperKt', 60);
  talk(g, { portugal: { offers: [want('chile', 60, 100, { standing: true })] } });
  move(g, { from: 'chile.stocks.copperKt', to: 'outside.nature.copperKt', amount: 60, reason: 'test' }); // 100 for 160
  const res = market(g, [{ countryId: 'france', resource: 'ironOreKt', amount: 80 }]);
  const of = (buyer: string, r: string): number[] => { const d = res.deals.find((x) => x.deal.buyer === buyer && x.deal.resource === r); return [d?.amount ?? -1, d?.cutForMoney ?? -1, d?.notAvailable ?? -1]; };
  // Spain is offered 62 or 63 copper and 100 iron and can pay for 100 of them together.
  const [copper, iron1] = [of('spain', 'copperKt'), of('spain', 'ironOreKt')];
  assert.equal(copper[0] + iron1[0], 100);
  assert.ok(Math.abs(copper[0] / (copper[0] + copper[1]) - iron1[0] / 100) < 0.02);
  assert.deepEqual(of('portugal', 'copperKt'), [60, 0, 0]);
  assert.equal(res.orders[0].bought, 100 - iron1[0]);
  assert.ok(get(g, 'spain').money < 110);
});

test('the order: science metals, allies, deals, world market; deals are paid before other purchases', () => {
  const g = world(100);
  for (const id of ['chile', 'france']) get(g, id).allianceId = 'a';
  move(g, { from: 'outside.economy.money', to: 'spain.money', amount: 1_000_000, reason: 'test' });
  get(g, 'spain').budget.science = 1_000_000;
  talk(g, { portugal: { offers: [want('chile', 100, 100, { standing: true })] } });
  const deals = Object.values(g.deals);
  const res = tradeResources(g, [{ countryId: 'japan', resource: 'copperKt', amount: 50 }, { countryId: 'france', resource: 'copperKt', amount: 30 }],
    [{ countryId: 'spain', resource: 'copperKt', amount: 10 }], deals);
  assert.deepEqual(res.trades.map((t) => [t.buyer, t.amount, t.transport === 0]), [['spain', 10, false], ['france', 30, true]]);
  assert.equal(res.deals[0].amount, 60);
  assert.deepEqual(res.orders.map((o) => [o.bought, o.notAvailable]), [[0, 50], [30, 0]]);

  // The rest is shared out equally, as without deals.
  const h = world(100);
  talk(h, { portugal: { offers: [want('chile', 40)] } });
  const rest = market(h, [{ countryId: 'japan', resource: 'copperKt', amount: 80 }, { countryId: 'france', resource: 'copperKt', amount: 40 }]);
  assert.deepEqual([rest.deals[0].amount, ...rest.orders.map((o) => o.bought)], [40, 40, 20]);

  // The deal is paid first; the world order gets what money is left.
  const m = world(100);
  pay(m, 'spain', 5000);
  give(m, 'peru', 'ironOreKt', 1000);
  m.prices.ironOreKt = 100;
  talk(m, { spain: { offers: [want('chile', 40)] } });
  const poor = market(m, [{ countryId: 'spain', resource: 'ironOreKt', amount: 40 }]);
  assert.equal(poor.deals[0].amount, 40);
  assert.ok(poor.orders[0].bought < 10 && poor.orders[0].cutForMoney > 30);
  assert.equal(m.calcLog.entries[poor.orders[0].calcId - 1].inputs.paidForDeals, poor.deals[0].paid + poor.deals[0].transport);
});

test('impossible orders are refused with a logged reason and change nothing', () => {
  const g = world(100);
  get(g, 'france').allianceId = 'a';
  get(g, 'italy').allianceId = 'a';
  give(g, 'france', 'copperKt', 5);
  const bad: [string, unknown, RegExp][] = [
    ['portugal', want('nowhere', 5), /^unknown country: nowhere/],
    ['portugal', want('portugal', 5), /with itself/],
    ['france', sells('italy', 5), /^allies trade at the world price/],
    ['portugal', want('chile', 5, 100, { resource: 'food' as ResourceKey }), /^food is bought by the people/],
    ['portugal', want('chile', 5, 100, { resource: 'waterMcm' as ResourceKey }), /unknown resource|no world price/],
    ['portugal', want('chile', 5, 100, { resource: 'farmlandHa' as ResourceKey }), /unknown resource|no world price/],
    ['portugal', want('chile', 5, 100, { resource: 'gold' as ResourceKey }), /^unknown resource: gold/],
    ...[0, -1, 1.5, NaN].map((n): [string, unknown, RegExp] => ['portugal', want('chile', n), /^amount must be more than 0/]),
    ...[49, 201, 100.5, NaN].map((n): [string, unknown, RegExp] => ['portugal', want('chile', 5, n), /^the price must be a whole percent/]),
    ['portugal', { ...want('chile', 5), side: 'give' }, /^an offer is to sell or to buy/],
    ['portugal', { ...want('chile', 5), standing: 1 }, /^standing must be/],
    ['france', sells('portugal', 6), /^more than the surplus: 5 of copperKt/],
    ['peru', want('chile', 1), /^not enough money: one unit costs 100/],
  ];
  for (const [id, offer, why] of bad) {
    const before = JSON.stringify([g.countries, g.deals, g.ledger, g.relations]);
    const [r] = talk(g, { [id]: { offers: [offer as DealOffer] } });
    assert.match(r.refusal, why);
    const e = g.calcLog.entries[r.calcId - 1];
    assert.deepEqual([e.rule, e.result.refused, (e.note as string).endsWith(r.refusal)], ['dealOffer', 1, true]);
    assert.equal(JSON.stringify([g.countries, g.deals, g.ledger, g.relations]), before);
  }
  // Goods promised twice, the same deal twice, and wrong answers.
  const players = { chile: {}, portugal: {}, japan: {} };
  const [a, b, c] = talk(g, { ...players, chile: { offers: [sells('portugal', 60), sells('japan', 41), sells('portugal', 10)] } });
  assert.equal(a.refusal, '');
  assert.match(b.refusal, /^more than the surplus: 40/);
  assert.match(c.refusal, new RegExp(`already an open offer for this: number ${a.deal}`));
  const [w] = talk(g, { ...players, japan: { offers: [want('chile', 41)] } });
  const wrong = talk(g, { ...players, chile: { accept: [a.deal, w.deal, 999] }, japan: { accept: [a.deal], refuse: [a.deal] }, portugal: { cancel: [a.deal] } });
  assert.deepEqual(wrong.map((x) => x.refusal.replace(/\d+/g, 'N')).sort(), [
    'no open offer or deal of this country has the number N', // Japan refuses another country's offer
    'an offer from another country is refused, not cancelled',
    'a country cannot answer its own offer',
    'more than the surplus: N of copperKt not yet promised',
    'no open offer or deal of this country has the number N',
    'no open offer or deal of this country has the number N',
  ].sort());
  assert.equal(talk(g, { ...players, portugal: { accept: [a.deal] } })[0].refusal, '');
  assert.match(talk(g, { ...players, portugal: { accept: [a.deal] } })[0].refusal, /already agreed/);
});

test('GDP and resource sales count the price paid, relations and partners the world price; deals are neither demand nor supply; goods are kept a turn', () => {
  const g = world(100);
  get(g, 'chile').gdp = 100_000;
  talk(g, { portugal: { offers: [want('chile', 30, 200)] } });
  const before = demandAndSupply(g);
  market(g);
  assert.deepEqual(demandAndSupply(g), before);
  assert.deepEqual([...tradeInTurn(g, 1)], [['chile|portugal', 3000]]);
  carryOverStage(g);
  assert.deepEqual([get(g, 'chile').stocks.copperKt, get(g, 'portugal').stocks.copperKt], [0, 30]);
  gdpStage(g);
  assert.deepEqual([get(g, 'chile').gdp, get(g, 'chile').resourceSales], [6000, 6000]);
  for (const id of ['chile', 'portugal']) get(g, id).gdp = 100_000;
  relationsStage(g);
  assert.ok(Math.abs(relation(g, 'chile', 'portugal') - 0.2 * 300 * 0.03) < 1e-9);
});

test('wrong settings are refused; without orders and deals nothing is logged', () => {
  const g = newGame(1);
  assert.deepEqual(talk(g), []);
  assert.equal(g.calcLog.entries.length, 0);
  for (const [k, v] of [['lowestPercent', 0], ['highestPercent', 40], ['offerTurns', -1], ['autoLowestPercent', -1], ['autoLowestRelation', -101]] as const) {
    assert.throws(() => dealStage(newGame(1, { ...settings, deals: { ...settings.deals, [k]: v } } as unknown as Settings)), new RegExp(k));
  }
});

test('made-up markets with deals: accounts balance, nothing oversold or overspent, every unit explained', () => {
  const rnd = random(77);
  let cut = 0;
  let short = 0;
  for (let k = 0; k < 40; k++) {
    const { g, orders, science } = madeUpMarket(k, rnd);
    const some = g.countries.filter((c) => c.money > 0);
    for (let n = 0; n < 40 && some.length > 1; n++) {
      const [a, b] = [some[rnd(some.length)], some[rnd(some.length)]];
      if (a === b || (a.allianceId !== null && a.allianceId === b.allianceId)) continue;
      g.deals[n + 1] = { id: n + 1, seller: a.data.id, buyer: b.data.id, resource: priced[rnd(priced.length)], amount: 1 + rnd(50), percent: 50 + rnd(151), standing: rnd(2) === 0, offeredBy: b.data.id, offeredTurn: 1, status: 2 };
    }
    const deals = Object.values(g.deals);
    const l = snapshot(g);
    const v = calcSnapshot(g);
    const has = new Map(g.countries.map((c) => [c.data.id, { ...c.stocks, economy: c.budget.economy }]));
    const res = tradeResources(g, orders, science, deals);
    assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
    assert.equal(res.deals.length, deals.length);
    assert.deepEqual(Object.values(g.deals), deals.filter((d) => d.standing));
    const sold = new Map<string, number>();
    for (const t of [...res.trades, ...res.deals.map((d) => ({ seller: d.deal.seller, resource: d.deal.resource, amount: d.amount }))]) {
      const key = `${t.seller} ${t.resource}`;
      sold.set(key, (sold.get(key) ?? 0) + t.amount);
    }
    for (const [key, n] of sold) { const [id, r] = key.split(' '); assert.ok(n <= (has.get(id) as Record<string, number>)[r], `${key}: ${n}`); }
    for (const c of g.countries) assert.ok(c.budget.economy >= 0);
    for (const d of res.deals) {
      assert.equal(d.amount + d.cutForMoney + d.notAvailable, d.deal.amount);
      if (d.cutForMoney > 0) cut++;
      if (d.notAvailable === 0) continue;
      short++;
      // The seller had no more, unless a buyer of its other deals gave goods up after this one had left the market.
      const same = res.deals.filter((x) => x.deal.seller === d.deal.seller && x.deal.resource === d.deal.resource);
      if (same.some((x) => x.cutForMoney > 0)) continue;
      assert.equal(sold.get(`${d.deal.seller} ${d.deal.resource}`) ?? 0, (has.get(d.deal.seller) as Record<string, number>)[d.deal.resource]);
      for (const x of same) assert.ok(Math.abs(x.amount - (d.amount * x.deal.amount) / d.deal.amount) <= 1 + x.deal.amount / d.deal.amount);
    }
    for (const o of res.orders) if (o.refusal === '') assert.equal(o.bought + o.cutForMoney + o.notAvailable, o.order.amount);
  }
  assert.ok(cut > 10 && short > 1000, `${cut} ${short}`);
});

test('20 turns with the test plan and deals, twice with one seed, are identical and follow the rules', (t) => {
  const players = ['germany', 'japan', 'india', 'brazil', 'chile'];
  const play = (check: boolean): { g: GameState; count: Record<string, number> } => {
    const g = newGame(3);
    const rnd = random(9);
    const plan = developmentPlan();
    const count: Record<string, number> = { delivered: 0, accept: 0, refuse: 0, cancel: 0, offer: 0, lapsed: 0 };
    const orders = (s: GameState, id: string): DealOrder | null => {
      if (!players.includes(id)) return null;
      const open = Object.values(s.deals).filter((d) => d.seller === id || d.buyer === id);
      const asked = open.filter((d) => d.status === 1 && d.offeredBy !== id);
      const offers: DealOffer[] = [];
      for (let n = 0; n < 6; n++) {
        const resource = priced[rnd(priced.length)];
        const side = rnd(3) === 0 ? 'sell' : 'buy';
        const partners = s.countries.filter((c) => c.data.id !== id && (side === 'sell' ? players.includes(c.data.id) : c.stocks[resource] > 0));
        if (partners.length === 0) continue;
        const p = partners[rnd(partners.length)];
        const most = (side === 'sell' ? get(s, id) : p).stocks[resource];
        offers.push({ side, with: p.data.id, resource, amount: Math.max(1, Math.floor(most / (1 + rnd(3)))), percent: 90 + rnd(50), standing: rnd(2) === 0 });
      }
      return { cancel: open.filter((d) => d.status === 2 && rnd(6) === 0).map((d) => d.id), accept: asked.filter(() => rnd(3) > 0).map((d) => d.id), offers };
    };
    for (let turn = 1; turn <= 20; turn++) {
      const from = g.calcLog.entries.length;
      const invest = new Map<string, InvestmentOrder[]>();
      nextTurn(g, { stages: { ...stages,
        taxesAndBudget: (s) => { inflationStage(s); taxStage(s); departmentStage(s, (id) => plan.shares(s, get(s, id))); },
        workforce: (s) => { plan.startTurn(s); workforceStage(s, (id) => plan.workforce(s, get(s, id))); },
        nationalDevelopment: (s) => {
          economyStage(s, (id) => { const p = plan.invest(s, get(s, id)); invest.set(id, p.investment); return p.capacity; });
          scienceStage(s);
          publicInvestmentStage(s, (id) => invest.get(id) ?? []);
          populationStage(s, lastTurnInputs(s));
        },
        internationalActions: (s) => {
          diplomacyStage(s);
          for (const r of dealStage(s, (id) => orders(s, id))) if (r.refusal === '') count[r.what]++;
        },
        worldSimulation: (s) => { plan.afterTrade(tradeStage(s, plan.purchases(s)).orders); countShortage(s, tradeFood(s)); },
        annualResults: (s) => { stages.annualResults(s); plan.afterYear(s); } } });
      if (!check) continue;
      const traded = new Map<string, number>();
      for (const e of g.calcLog.entries.slice(from)) {
        if (e.rule === 'dealEnd') count.lapsed++;
        if (e.rule === 'dealAnswer' && e.result.accepted === 1 && !players.includes(e.subject)) {
          const [, seller, percent] = (e.note as string).match(/^accepted: ([\w-]+) sells .* at (\d+)%/) as string[];
          assert.equal(seller, e.subject);
          assert.ok(Number(percent) >= 100 && e.inputs.relation >= -20);
        }
        if (e.rule === 'trade' || e.rule === 'foodTrade' || (e.rule === 'dealTrade' && e.result.paid > 0)) {
          const seller = (e.note as string).replace(/^bought from ([\w-]+).*$/, '$1');
          let n = e.result.paid;
          if (e.rule === 'dealTrade') {
            count.delivered++;
            n = e.result.worldValue;
            const exact = (n * e.inputs.percent) / 100;
            assert.ok(Number.isInteger(e.result.paid) && e.result.paid - exact > -1 && e.result.paid - exact < 1); // roundUp ignores a hair above a whole unit
          }
          const key = [e.subject, seller].sort().join(' and ');
          traded.set(key, (traded.get(key) ?? 0) + n);
        }
        if (e.rule === 'relation' && traded.has(e.note as string)) assert.equal(e.inputs.traded, traded.get(e.note as string));
      }
      for (const d of Object.values(g.deals)) assert.ok(d.standing || d.status === 1, 'one-time deals are over after delivery');
    }
    return { g, count };
  };
  const { g, count } = play(true);
  for (const [k, n] of Object.entries(count)) assert.ok(n > 0, `${k} happened`);
  assert.equal(JSON.stringify(g), JSON.stringify(play(false).g));
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(g))), JSON.stringify(g));
  t.diagnostic(`${JSON.stringify(count)}; world GDP ${(g.countries.reduce((a, c) => a + c.gdp, 0) / 1e9).toFixed(0)}`);
});
