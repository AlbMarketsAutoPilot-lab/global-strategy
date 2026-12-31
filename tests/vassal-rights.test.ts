// What a protector gets from its vassal beside the fee (Phase 12 step 11, sections 24, 26 and 49): the first right to its surplus at half price, its sanctions, and
// one-way reports. Hungary and Slovakia are vassals of Austria. A game with a separate model is in vassal-rights-game.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agreementStage } from '../src/game/agreements.ts';
import { allianceStage } from '../src/game/alliances.ts';
import type { AllianceType } from '../src/game/alliance-terms.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { dealStage } from '../src/game/deals.ts';
import { defaultTargets, tradeInTurn } from '../src/game/diplomacy.ts';
import { eatAtHome, foodMissing } from '../src/game/food.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { gdpStage } from '../src/game/gdp.ts';
import { defenceEmergencies } from '../src/game/generals.ts';
import { knownAbout, reportOn, reportsOf, satelliteView } from '../src/game/knowledge.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { relationsStage } from '../src/game/relations.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { blocked, sanctionStage } from '../src/game/sanctions.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { sharingStage } from '../src/game/sharing.ts';
import { spyActionStage } from '../src/game/spy-actions.ts';
import { spyingStage } from '../src/game/spying.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import { tradeResources, transportRate, type TradeOrder } from '../src/game/trade.ts';
import { vassalStage } from '../src/game/vassals.ts';
import { questionStage } from '../src/game/war-questions.ts';
import type { CountryState, GoodKey } from '../src/game/world-turn1.ts';
import { countryViews } from '../src/page/view.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const relate = (g: GameState, a: string, b: string, r: number): void => { g.relations[[a, b].sort().join('|')] = r; };
const bind = (g: GameState, vassal: string, protector = 'austria'): void => {
  g.vassals[`${protector}|${vassal}`] = { protector, vassal, status: 2, proposedBy: vassal, proposedTurn: 1, sinceTurn: 1, endedTurn: 0 } as GameState['vassals'][string];
  relate(g, protector, vassal, 60);
};
const ally = (g: GameState, a: string, b: string, type: AllianceType): void => {
  g.alliances[[a, b].sort().join('|')] = { type, status: 2, proposedBy: a, proposedTurn: g.turn, ends: 99, renewal: 0 };
  relate(g, a, b, 60);
};
const world = (vassals = ['hungary'], s: Settings = settings): GameState => { const g = newGame(1, s); for (const v of vassals) bind(g, v); return g; };
const give = (g: GameState, id: string, r: GoodKey, amount: number): void => {
  calculate(g, { rule: 'extraction', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'test' }] });
};
const pay = (g: GameState, id: string, amount: number, department = 'economy'): void => {
  const has = (get(g, id).budget as Record<string, number>)[department];
  calculate(g, { rule: 'testMoney', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount, reason: 'test' }], sets: [{ address: `${id}.budget.${department}`, value: has + amount }] });
};
function checked<T>(g: GameState, run: () => T): T {
  const [l, v] = [snapshot(g), calcSnapshot(g)];
  const res = run();
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return res;
}
const buy = (countryId: string, amount: number, resource: TradeOrder['resource'] = 'ironOreKt'): TradeOrder => ({ countryId, resource, amount });
const from = (res: ReturnType<typeof tradeResources>, buyer: string, resource = 'ironOreKt'): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const t of res.trades) if (t.buyer === buyer && t.resource === resource) out[t.seller] = (out[t.seller] ?? 0) + t.amount;
  return out;
};

test('the protector buys first, before a trade ally, at half price and without transport; the rest goes on as before', () => {
  const g = world();
  ally(g, 'hungary', 'romania', 'trade');
  give(g, 'hungary', 'ironOreKt', 100);
  give(g, 'brazil', 'ironOreKt', 300);
  for (const id of ['austria', 'romania', 'japan']) pay(g, id, 1e12);
  const price = g.prices.ironOreKt as number;
  const had = get(g, 'hungary').money;
  const res = checked(g, () => tradeResources(g, [buy('japan', 200), buy('romania', 80), buy('austria', 70)]));
  assert.deepEqual([from(res, 'austria'), from(res, 'romania').hungary, from(res, 'japan').hungary], [{ hungary: 70 }, 30, undefined]);
  const own = res.trades.find((t) => t.buyer === 'austria');
  assert.deepEqual([own?.paid, own?.transport], [Math.ceil(35 * price), 0]);
  assert.equal(res.trades.find((t) => t.buyer === 'romania' && t.seller === 'hungary')?.paid, 30 * price);
  assert.equal(get(g, 'hungary').money - had, Math.ceil(35 * price) + 30 * price);
  const e = g.calcLog.entries.find((x) => x.rule === 'trade' && x.subject === 'austria');
  assert.deepEqual([e?.note, e?.inputs.priceShare, e?.inputs.price, e?.result.worldValue], ['bought from hungary (our vassal)', 0.5, price, 70 * price]);
});

test('only what it orders, and only in this direction: the vassal pays the full price and transport', () => {
  const g = world();
  give(g, 'hungary', 'ironOreKt', 100); give(g, 'austria', 'copperKt', 50);
  for (const id of ['austria', 'hungary', 'japan']) pay(g, id, 1e12);
  const res = checked(g, () => tradeResources(g, [buy('austria', 10), buy('japan', 500), buy('hungary', 50, 'copperKt')]));
  assert.deepEqual([from(res, 'austria'), from(res, 'japan')], [{ hungary: 10 }, { hungary: 90 }]);
  const back = res.trades.find((t) => t.buyer === 'hungary');
  assert.equal(back?.paid, 50 * (g.prices.copperKt as number));
  assert.ok((back?.transport ?? 0) > 0);
  assert.deepEqual([transportRate(g, get(g, 'austria'), get(g, 'hungary')), transportRate(g, get(g, 'hungary'), get(g, 'austria'))], [0, 0.02]);
  for (const status of [1, 3]) { // proposed, or over
    const h = world(); h.vassals['austria|hungary'].status = status;
    give(h, 'hungary', 'ironOreKt', 100); pay(h, 'austria', 1e12); pay(h, 'japan', 1e12);
    const r = tradeResources(h, [buy('austria', 100), buy('japan', 100)]);
    assert.deepEqual([from(r, 'austria').hungary, r.trades.find((t) => t.buyer === 'austria')?.paid], [50, 50 * (h.prices.ironOreKt as number)]);
  }
});

test('several vassals give in proportion to their surplus, all of it when the order is larger', () => {
  const play = (amount: number, vassals = ['hungary', 'slovakia']): ReturnType<typeof tradeResources> => {
    const g = world(vassals);
    give(g, 'hungary', 'ironOreKt', 80); give(g, 'slovakia', 'ironOreKt', 60); give(g, 'brazil', 'ironOreKt', 1000);
    pay(g, 'austria', 1e12);
    return checked(g, () => tradeResources(g, [buy('austria', amount)]));
  };
  assert.deepEqual(from(play(70), 'austria'), { hungary: 40, slovakia: 30 });
  assert.deepEqual(from(play(71), 'austria'), { hungary: 41, slovakia: 30 }); // 40.57 and 30.43
  const all = play(200);
  assert.deepEqual([from(all, 'austria').hungary, from(all, 'austria').slovakia, all.orders[0].bought, all.trades.filter((t) => t.seller === 'brazil').every((t) => t.transport > 0)], [80, 60, 200, true]);
});

test('the protector comes before the agreed deals of its vassal; a deal between the two keeps its own price, without transport', () => {
  const g = world();
  give(g, 'hungary', 'ironOreKt', 100);
  for (const id of ['austria', 'romania']) pay(g, id, 1e12);
  dealStage(g, (id) => (id === 'romania' ? { offers: [{ side: 'buy', with: 'hungary', resource: 'ironOreKt', amount: 60 }] } : null));
  const res = checked(g, () => tradeResources(g, [buy('austria', 70)], [], Object.values(g.deals)));
  assert.deepEqual([from(res, 'austria').hungary, res.deals[0].amount, res.deals[0].notAvailable], [70, 30, 30]);

  const h = world();
  give(h, 'hungary', 'ironOreKt', 100); pay(h, 'austria', 1e12);
  dealStage(h, (id) => (id === 'austria' ? { offers: [{ side: 'buy', with: 'hungary', resource: 'ironOreKt', amount: 60, percent: 120 }] } : null));
  const [d] = checked(h, () => tradeResources(h, [], [], Object.values(h.deals))).deals;
  assert.deepEqual([d.amount, d.paid, d.transport], [60, Math.ceil((60 * (h.prices.ironOreKt as number) * 120) / 100), 0]);
  assert.match(h.calcLog.entries[d.calcId - 1].note as string, /^bought from hungary \(our vassal\) by one-time deal/);
});

test('purchases of the departments too: first within their group, half price, from their own money', () => {
  const g = world();
  give(g, 'hungary', 'copperKt', 100);
  for (const id of ['austria', 'japan']) for (const d of ['science', 'defence']) pay(g, id, 1e12, d);
  const res = checked(g, () => tradeResources(g, [], [buy('japan', 40, 'copperKt'), buy('austria', 30, 'copperKt')], [], [buy('japan', 100, 'copperKt'), buy('austria', 20, 'copperKt')]));
  // Science: Austria 30, Japan 40; then the army: Austria 20, Japan the last 10.
  assert.deepEqual([from(res, 'austria', 'copperKt'), from(res, 'japan', 'copperKt')], [{ hungary: 50 }, { hungary: 50 }]);
  const price = g.prices.copperKt as number;
  assert.deepEqual(g.ledger.moves.filter((m) => m.from === 'austria.money').map((m) => [m.department, m.amount]), [['science', Math.ceil(15 * price)], ['defence', Math.ceil(10 * price)]]);
});

test('no money is spent twice: what vassals got is gone from the same purse, and only that', () => {
  const g = world();
  give(g, 'hungary', 'copperKt', 100); give(g, 'brazil', 'copperKt', 1000); give(g, 'hungary', 'ironOreKt', 100);
  const [copper, iron] = [g.prices.copperKt as number, g.prices.ironOreKt as number];
  pay(g, 'austria', 60 * copper, 'science');
  const res = checked(g, () => tradeResources(g, [], [buy('austria', 200, 'copperKt')]));
  const got = from(res, 'austria', 'copperKt');
  assert.ok(got.hungary === 100 && got.brazil >= 5 && got.brazil <= 10, JSON.stringify(got));
  // Materials of civil satellites, then an order: together exactly the money there is.
  const h = world();
  give(h, 'hungary', 'copperKt', 100); give(h, 'hungary', 'ironOreKt', 100);
  pay(h, 'austria', 50 * copper + 50 * iron);
  assert.deepEqual(from(checked(h, () => tradeResources(h, [buy('austria', 100)], [], [], [], [], [buy('austria', 100, 'copperKt')])), 'austria'), { hungary: 100 });
});

test('short of money: all it orders from its vassals is cut alike, it buys nothing else, and the rest stays for the others', () => {
  const g = world(['hungary', 'slovakia']);
  give(g, 'hungary', 'ironOreKt', 600); give(g, 'slovakia', 'ironOreKt', 200); give(g, 'slovakia', 'copperKt', 1000); give(g, 'brazil', 'bauxiteKt', 1000);
  const [iron, copper] = [g.prices.ironOreKt as number, g.prices.copperKt as number];
  pay(g, 'austria', Math.floor((800 * iron + 1000 * copper) / 4)); // half of what they cost
  pay(g, 'japan', 1e12);
  const res = checked(g, () => tradeResources(g, [buy('austria', 900), buy('austria', 1000, 'copperKt'), buy('austria', 100, 'bauxiteKt'), buy('japan', 5000)]));
  const got = from(res, 'austria');
  assert.ok(Math.abs(got.hungary - 300) <= 2 && Math.abs(got.slovakia - 100) <= 2, JSON.stringify(got));
  assert.ok(Math.abs(from(res, 'austria', 'copperKt').slovakia - 500) <= 2);
  assert.deepEqual(from(res, 'austria', 'bauxiteKt'), {});
  assert.equal(from(res, 'japan').hungary, 600 - got.hungary);
  const [o] = res.orders;
  assert.deepEqual([o.bought + o.cutForMoney, o.notAvailable], [900, 0]);
  assert.ok(get(g, 'austria').money >= 0 && get(g, 'austria').money < copper);
});

test('a ban on foreign uranium holds for the protector too', () => {
  const g = world();
  give(g, 'hungary', 'uraniumTu', 100); pay(g, 'austria', 1e12); get(g, 'austria').uraniumBanSince = 1;
  assert.deepEqual(from(tradeResources(g, [buy('austria', 100, 'uraniumTu')]), 'austria', 'uraniumTu'), {});
});

test('food: the protector\'s people buy the vassal\'s surplus first, for half the price', () => {
  const g = world();
  for (const c of g.countries) eatAtHome(g, c);
  give(g, 'hungary', 'food', 1000);
  for (const c of g.countries) c.peopleMoney = 1e15;
  assert.ok(foodMissing(get(g, 'austria')) > 1000);
  const bought = checked(g, () => tradeFood(g));
  assert.deepEqual([...bought], [['austria', 1000]]);
  const e = g.calcLog.entries.find((x) => x.rule === 'foodTrade');
  const price = g.prices.food as number;
  assert.deepEqual([e?.note, e?.result.paid, e?.result.transport, e?.result.worldValue], ['bought from hungary (our vassal) by the people', 500 * price, 0, 1000 * price]);
});

test('GDP and resource sales count the half price, relations the full world price; both see it in their yearly report', () => {
  const g = world();
  give(g, 'hungary', 'ironOreKt', 101); pay(g, 'austria', 1e12);
  tradeResources(g, [buy('austria', 101)]);
  const price = g.prices.ironOreKt as number;
  gdpStage(g);
  assert.equal(get(g, 'hungary').resourceSales, Math.ceil(101 * price / 2));
  assert.equal(tradeInTurn(g, 1).get('austria|hungary'), 101 * price);
  const [a, h] = ['austria', 'hungary'].map((id) => yearlyReport(g, 1, id));
  const deal = { paid: Math.ceil(101 * price / 2), worth: 101 * price };
  assert.deepEqual(a.vassalage.surplus, [{ with: 'hungary', sold: false, ...deal }]);
  assert.deepEqual(h.vassalage.surplus, [{ with: 'austria', sold: true, ...deal }]);
  assert.ok(reportText(h).some((x) => x.startsWith('austria bought our surplus')) && reportText(a).some((x) => x.startsWith('we bought the surplus of hungary')));
});

test('the share of the price must be above 0 and at most 1', () => {
  for (const surplusPrice of [0, 1.1, NaN]) {
    const g = world(['hungary'], { ...settings, vassals: { ...settings.vassals, surplusPrice } } as unknown as Settings);
    give(g, 'hungary', 'ironOreKt', 10); pay(g, 'austria', 1e12);
    assert.throws(() => tradeResources(g, [buy('austria', 10)]), /surplusPrice/);
  }
});

test('the protector\'s sanction stops all trade of the vassal with that country, both ways, and goes no further', () => {
  const g = world(['hungary', 'slovakia']);
  bind(g, 'moldova', 'romania');
  sanctionStage(g, (id) => (id === 'austria' ? { impose: ['romania'] } : null));
  const closed = (a: string, b: string): boolean => { assert.equal(blocked(g, get(g, a), get(g, b)), blocked(g, get(g, b), get(g, a))); return blocked(g, get(g, a), get(g, b)); };
  assert.deepEqual([closed('hungary', 'romania'), closed('slovakia', 'romania'), closed('austria', 'romania')], [true, true, true]);
  assert.deepEqual([closed('hungary', 'moldova'), closed('hungary', 'slovakia'), closed('austria', 'moldova'), closed('hungary', 'austria')], [false, false, false, false]);
  give(g, 'romania', 'ironOreKt', 100); give(g, 'hungary', 'copperKt', 100);
  for (const id of ['hungary', 'romania', 'japan']) pay(g, id, 1e12);
  const res = checked(g, () => tradeResources(g, [buy('hungary', 100), buy('romania', 100, 'copperKt'), buy('japan', 10), buy('japan', 10, 'copperKt')]));
  assert.deepEqual([from(res, 'hungary'), from(res, 'romania', 'copperKt'), from(res, 'japan'), from(res, 'japan', 'copperKt')], [{}, {}, { romania: 10 }, { hungary: 10 }]);
  assert.match(g.calcLog.entries[res.orders[0].calcId - 1].note as string, /under sanctions/);
  // Sanctions of the vassal do not bind the protector, those of others against the protector do not bind the vassal, and it all ends with the vassalage.
  const h = world();
  sanctionStage(h, (id) => (id === 'hungary' ? { impose: ['romania'] } : id === 'ukraine' ? { impose: ['austria'] } : null));
  assert.deepEqual([blocked(h, get(h, 'austria'), get(h, 'romania')), blocked(h, get(h, 'hungary'), get(h, 'ukraine'))], [false, false]);
  g.vassals['austria|hungary'].status = 3;
  assert.deepEqual([closed('hungary', 'romania'), closed('slovakia', 'romania')], [false, true]);
});

test('what is trade stops, everything else goes on: deals pause, agreements and images end, alliances, relation and diplomacy stay', () => {
  const g = world();
  ally(g, 'hungary', 'romania', 'research');
  pay(g, 'romania', 1e12); give(g, 'hungary', 'ironOreKt', 100);
  dealStage(g, (id) => (id === 'romania' ? { offers: [{ side: 'buy', with: 'hungary', resource: 'ironOreKt', amount: 60, standing: true }] } : null));
  agreementStage(g, (id) => (id === 'romania' ? { propose: ['hungary'] } : null));
  get(g, 'romania').milSatellites = 1;
  sharingStage(g, (id) => (id === 'romania' ? { offer: [{ to: 'hungary', price: 0 }] } : id === 'hungary' ? { } : null));
  assert.deepEqual([Object.values(g.deals)[0].status, g.agreements['hungary|romania'].status, Object.keys(g.satelliteShares).length], [2, 2, 1]);
  sanctionStage(g, (id) => (id === 'austria' ? { impose: ['romania'] } : null));
  allianceStage(g); sharingStage(g); agreementStage(g); dealStage(g);
  assert.deepEqual([Object.values(g.deals)[0].status, g.agreements['hungary|romania'], Object.keys(g.satelliteShares).length, g.alliances['hungary|romania'].status], [2, undefined, 0, 2]);
  const res = checked(g, () => tradeResources(g, [], [], Object.values(g.deals)));
  assert.equal(res.deals.length, 0);
  assert.ok(g.calcLog.entries.some((e) => e.rule === 'dealPaused'));
  assert.ok(defaultTargets(g).get('hungary')?.has('romania'));
  assert.equal(defaultTargets(g).get('austria')?.has('romania'), false);
  relationsStage(g);
  const part = (pair: string): number | undefined => g.calcLog.entries.find((e) => e.rule === 'relation' && e.note === pair)?.result.sanction;
  assert.deepEqual([part('hungary and romania'), part('austria and romania')], [undefined, -50]);
  // A new alliance of the vassal with that country is possible too, a new deal is not.
  delete g.alliances['hungary|romania']; relate(g, 'hungary', 'romania', 60);
  assert.equal(allianceStage(g, (id) => (id === 'hungary' ? { propose: [{ with: 'romania', type: 'research' }] } : null))[0].refusal, '');
  assert.match(dealStage(g, (id) => (id === 'romania' ? { offers: [{ side: 'buy', with: 'hungary', resource: 'copperKt', amount: 1 }] } : null))[0].refusal, /protector/);
});

/** Lets these countries spy with so much on these targets; the targets have 5 million of counter-spying. */
function spy(g: GameState, missions: [string, string, number][]): void {
  for (const c of g.countries) { c.budget.spying = 5e6; c.money = 1e10; c.spyingShares = {}; }
  for (const [a, target, power] of missions) { get(g, a).budget.spying = power * 1e6; get(g, a).spyingShares = { [target]: 1 }; }
  spyingStage(g);
}
const seen = (g: GameState, id: string): string[] => [...reportsOf(g, id)].map(([target, r]) => `${target} by ${r.by}`).sort();

test('the protector always knows its vassal in full; the vassal knows nothing in return', () => {
  const g = world();
  get(g, 'hungary').forces.ground = 77;
  assert.deepEqual([reportOn(g, 'austria', 'hungary')?.forces.ground, reportOn(g, 'austria', 'hungary')?.turn, reportOn(g, 'hungary', 'austria')], [77, 1, null]);
  g.turn = 9; get(g, 'hungary').forces.ground = 78;
  assert.deepEqual([knownAbout(g, 'austria', 'hungary').report?.forces.ground, knownAbout(g, 'austria', 'hungary').report?.turn], [78, 9]);
  assert.equal(knownAbout(g, 'romania', 'hungary').report, null);
  g.vassals['austria|hungary'].status = 3;
  assert.equal(reportOn(g, 'austria', 'hungary'), null);
});

test('reports of the vassal\'s spies: valid as long as for it, not after the end, not on a No spying ally, and failures stay its own', () => {
  const g = world();
  spy(g, [['hungary', 'romania', 50], ['ukraine', 'austria', 50]]);
  assert.deepEqual([seen(g, 'hungary'), seen(g, 'austria'), seen(g, 'slovakia')], [['romania by hungary'], ['hungary by austria', 'romania by hungary'], []]);
  assert.ok(yearlyReport(g, 1, 'austria').spying.reports.some((r) => r.target === 'romania' && r.by === 'hungary'));
  g.turn = 2; assert.deepEqual(seen(g, 'austria'), ['hungary by austria', 'romania by hungary']);
  const told = (): boolean => yearlyReport(g, 1, 'austria').spying.reports.length > 0;
  assert.equal(told(), true); ally(g, 'austria', 'romania', 'noSpying'); assert.equal(told(), false);
  ally(g, 'austria', 'romania', 'noSpying'); assert.deepEqual(seen(g, 'austria'), ['hungary by austria']);
  g.alliances['austria|romania'].type = 'research'; assert.equal(seen(g, 'austria').length, 2);
  g.vassals['austria|hungary'].status = 3; assert.deepEqual([seen(g, 'austria'), seen(g, 'hungary')], [[], ['romania by hungary']]);
  g.vassals['austria|hungary'].status = 2; g.turn = 3; assert.deepEqual(seen(g, 'austria'), ['hungary by austria']);
  const h = world(); spy(h, [['hungary', 'romania', 1]]);
  assert.deepEqual([seen(h, 'austria'), yearlyReport(h, 1, 'austria').spying.caughtBy, yearlyReport(h, 1, 'hungary').spying.caughtBy], [['hungary by austria'], [], ['romania']]);
});

test('the newest report counts, the own one first; the vassal does not get those of its protector', () => {
  const g = world();
  spy(g, [['austria', 'romania', 50]]);
  assert.deepEqual(seen(g, 'hungary'), []);
  g.turn = 2; spy(g, [['hungary', 'romania', 50]]);
  assert.deepEqual([reportOn(g, 'austria', 'romania')?.by, reportOn(g, 'austria', 'romania')?.turn], ['hungary', 2]);
  g.turn = 3; spy(g, [['austria', 'romania', 50], ['hungary', 'romania', 50]]);
  assert.deepEqual([reportOn(g, 'austria', 'romania')?.by, reportOn(g, 'austria', 'romania')?.turn, reportOn(g, 'hungary', 'romania')?.by], ['austria', 3, 'hungary']);
});

test('a vassal that spies on its protector is found out by its own report', () => {
  const g = world(); spy(g, [['hungary', 'austria', 50]]);
  assert.deepEqual(seen(g, 'austria'), ['austria by hungary', 'hungary by austria']);
  assert.ok(yearlyReport(g, 1, 'austria').spying.reports.some((r) => r.target === 'austria' && r.by === 'hungary'));
  const h = world(); h.turn = 3; // our own first bomb is no news
  calculate(h, { rule: 'atomicBombsBuilt', section: 'test', subject: 'austria', inputs: {}, result: { built: 0, forNextYear: 1 } });
  spy(h, [['hungary', 'austria', 50]]);
  assert.equal(reportOn(h, 'austria', 'austria')?.bombsStarted, 1);
  const year = yearlyReport(h, 3, 'austria');
  assert.deepEqual([defenceEmergencies(h, 'austria', year), defenceEmergencies(h, 'hungary', year)].map((x) => x.filter((e) => e.what === 'bombsStarted').length), [0, 1]);
  assert.equal(countryViews(g, 'austria').find((c) => c.id === 'austria')?.report, null);
  assert.equal(countryViews(g, 'austria').find((c) => c.id === 'hungary')?.report?.by, 'austria');
});

test('a planned attack on the vassal that its spies find reaches the protector, but not as an attack on itself', () => {
  const g = world(); g.turn = 20;
  ally(g, 'romania', 'ukraine', 'military');
  questionStage(g, (id) => (id === 'romania' ? { ask: 'hungary' } : id === 'ukraine' ? {} : null));
  spy(g, [['austria', 'romania', 50], ['hungary', 'romania', 50]]);
  assert.deepEqual(reportOn(g, 'austria', 'romania')?.questions, [{ asker: 'romania', ally: 'ukraine', target: 'hungary', answer: 'open' }]);
  const warned = (id: string): number => defenceEmergencies(g, id).filter((e) => e.what === 'attackPlanned').length;
  assert.deepEqual([warned('hungary'), warned('austria')], [1, 0]);
});

test('no actions with the vassal\'s success, and no view through its satellites', () => {
  const g = world(); get(g, 'romania').research.level.industry = 5; get(g, 'hungary').milSatellites = 9;
  spy(g, [['hungary', 'romania', 50]]);
  const [r] = spyActionStage(g, (id) => (id === 'austria' ? { steal: [{ from: 'romania', subBranch: 'industry' }] } : null));
  assert.equal(r.done, false);
  assert.notEqual(satelliteView(g, 'hungary', 'romania'), null);
  assert.equal(satelliteView(g, 'austria', 'romania'), null);
});

test('it counts from the year of the agreement on', () => {
  const g = newGame(1); relate(g, 'austria', 'hungary', 60);
  Object.assign(get(g, 'austria').forces, { ground: 10 }); get(g, 'austria').jobs.unskilled.military = 100;
  sanctionStage(g, (id) => (id === 'austria' ? { impose: ['romania'] } : null));
  vassalStage(g, (id) => (id === 'hungary' ? { propose: [{ with: 'austria', as: 'vassal' }] } : null));
  assert.equal(blocked(g, get(g, 'hungary'), get(g, 'romania')), true);
  give(g, 'hungary', 'ironOreKt', 10); pay(g, 'austria', 1e12);
  assert.equal(tradeResources(g, [buy('austria', 10)]).trades[0].paid, 5 * (g.prices.ironOreKt as number));
});
