// Attack or stay home, supplies, morale and an army that gives up (Phase 12 step 5d, sections 8, 48 and 53; owner, 24 December 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { extract } from '../src/game/extraction.ts';
import { eatAtHome } from '../src/game/food.ts';
import { forcesClaim, payablePower } from '../src/game/forces.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { reportOn } from '../src/game/knowledge.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { settings } from '../src/game/settings.ts';
import { setSpyingShares, spyingStage } from '../src/game/spying.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import { checkSupplySettings, suppliesMoney, supplyOil, supplyOrders, takeSupplies } from '../src/game/supplies.ts';
import { tradeResources } from '../src/game/trade.ts';
import { moraleOf, moraleParts, willOf } from '../src/game/war-terms.ts';
import { battleStage, declareRefusal, declareStage, warOrderStage, type WarOrder } from '../src/game/wars.ts';
import type { CountryState, SystemKey } from '../src/game/world-turn1.ts';

const KEY = 'peru|chile';
const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (x: number, y: number, what = ''): void => assert.ok(Math.abs(x - y) < 1e-9, `${what}: ${x}, expected ${y}`);
const only = (orders: Record<string, WarOrder>) => (id: string): WarOrder | null => orders[id] ?? null;
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const heads = (f: Partial<CountryState['forces']>): number => 10 * (f.ground ?? 0) + 3 * ((f.bombers ?? 0) + (f.drones ?? 0) + (f.airDefence ?? 0) + (f.destroyers ?? 0)) + 6 * ((f.battleships ?? 0) + (f.carriers ?? 0));
const log = (g: GameState, rule: string, subject?: string) => g.calcLog.entries.filter((e) => e.rule === rule && e.turn === g.turn && (subject === undefined || e.subject === subject));

function arm(c: CountryState, forces: Partial<CountryState['forces']>): void {
  Object.assign(c.forces, { ground: 0, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 }, forces);
  c.military = Object.values(c.forces).reduce((n, x) => n + x, 0);
  const more = heads(forces) - c.jobs.unskilled.military;
  c.jobs.unskilled.services -= more; c.jobs.unskilled.military += more;
}
/** Peru has declared war on Chile; turn 12, both with 5,000 ground forces. */
function war(front = 0, forces: Partial<CountryState['forces']> = { ground: 5000 }): GameState {
  const g = newGame(1);
  g.turn = 11;
  assert.equal(declareStage(g, (id) => (id === 'peru' ? 'chile' : null))[0].refusal, '');
  g.turn = 12;
  g.wars[KEY].front = front;
  arm(get(g, 'peru'), forces); arm(get(g, 'chile'), { ground: 5000 });
  return g;
}
const stock = (g: GameState, id: string, oil: number): void => { g.ledger.outside['outside.nature.oilKbd'] = (g.ledger.outside['outside.nature.oilKbd'] ?? 0) - oil; get(g, id).stocks.oilKbd += oil; };
const fast = { plan: 'fastAttack' } as const;

test('only the ordered share attacks; the rest stays at home without losses, and a refused order sends nobody', () => {
  const g = war(0, { ground: 8000, bombers: 401, airDefence: 100 });
  stock(g, 'peru', 1e6);
  const r = warOrderStage(g, only({ peru: { ...fast, attack: { ground: 0.75, bombers: 0.5, airDefence: 0 } } }));
  assert.deepEqual(r.map((x) => x.refusal), ['', '']);
  battleStage(g);
  const e = log(g, 'battleLosses', 'peru')[0];
  assert.deepEqual([e.inputs.ground, e.inputs.bombers, e.inputs.airDefence, e.inputs.attacks], [6000, 200, undefined, 1]);
  assert.equal(get(g, 'peru').forces.airDefence, 100);
  for (const attack of [{ ground: 1.1 }, { ground: -1 }, { ground: Number.NaN }, { tanks: 1 }] as WarOrder['attack'][]) {
    const h = war();
    assert.match(warOrderStage(h, only({ peru: { ...fast, attack } })).find((x) => x.countryId === 'peru')?.refusal as string, /from 0 to 1|unknown force/);
    assert.equal(get(h, 'peru').warPlan, 3);
  }
});

test('at the border nobody attacks with a strong defence or with everybody at home: a quiet year, and only the one who declared the war tires', () => {
  for (const orders of [{}, { peru: { plan: 'strongDefence' } }, { peru: { ...fast, attack: { ground: 0 } } }] as Record<string, WarOrder>[]) {
    const g = war();
    g.wars[KEY].winner = 1;
    warOrderStage(g, only(orders)); battleStage(g);
    assert.deepEqual([g.wars[KEY].front, g.wars[KEY].winner, get(g, 'peru').forces.ground, get(g, 'chile').forces.ground], [0, 0, 5000, 5000]);
    assert.deepEqual([get(g, 'peru').warYears, get(g, 'chile').warYears, log(g, 'quietYear').length, log(g, 'battle').length], [1, 0, 1, 0]);
    assert.ok(reportText(yearlyReport(g, 12, 'chile')).includes('war with peru: both armies stayed at home, no battle'));
  }
  // The attacked country may attack from the border itself; then the other fights at home.
  const g = war();
  warOrderStage(g, only({ chile: fast })); battleStage(g);
  assert.deepEqual(log(g, 'battleLosses').map((e) => [e.subject, e.inputs.attacks, e.inputs.homeBonus]), [['peru', 0, 1.2], ['chile', 1, 1]]);
});

test('on foreign land an order to stay at home is a withdrawal; everything fights on own land', () => {
  const g = war(0.4);
  warOrderStage(g, only({ peru: { ...fast, attack: { ground: 0 } }, chile: { ...fast, attack: { ground: 0 } } })); battleStage(g);
  assert.equal(g.wars[KEY].front, 0);
  assert.equal(get(g, 'peru').forces.ground, 5000);
  assert.equal(log(g, 'battleLosses', 'chile')[0].inputs.ground, 5000, 'the share counts only for an attack');
  // At the border the winner crosses only with those it ordered to attack.
  for (const [share, crossed] of [[1, true], [0, false]] as const) {
    const h = war(0, { ground: 100 });
    warOrderStage(h, only({ peru: fast, chile: { ...fast, attack: { ground: share } } })); battleStage(h);
    assert.equal(h.wars[KEY].front < 0, crossed);
  }
});

test('supplies: 1 food and 5 oil per soldier on the attack, twice across the sea, nothing at home', () => {
  const g = war(0, { ground: 4000, bombers: 100, destroyers: 50 });
  const [peru, chile] = [get(g, 'peru'), get(g, 'chile')];
  stock(g, 'peru', 1_000_000);
  warOrderStage(g, only({ peru: { ...fast, attack: { bombers: 0.5 } } }));
  const soldiers = 40_000 + 150; // ships stay at home in a war on land
  assert.deepEqual([supplyOil(g, peru), supplyOil(g, chile)], [5 * soldiers, 0]);
  const [calc, ledger] = [calcSnapshot(g), snapshot(g)];
  eatAtHome(g, peru); eatAtHome(g, chile);
  assert.deepEqual([peru.food.needed, chile.food.needed], [people(peru) + soldiers, people(chile)]);
  takeSupplies(g, peru); takeSupplies(g, chile);
  assert.equal(peru.stocks.oilKbd, 1_000_000 - 5 * soldiers);
  assert.deepEqual([log(g, 'warSupplies').length, log(g, 'warSupplies')[0].result], [1, { oilShare: 1, foodShare: 1, supply: 1 }]);
  assert.deepEqual([...checkCalcLog(calc, g), ...checkLedger(ledger, g)], []);
  const h = newGame(1);
  const [spain, algeria] = [get(h, 'spain'), get(h, 'algeria')];
  h.turn = 11; declareStage(h, (id) => (id === 'spain' ? 'algeria' : null));
  assert.equal(supplyOil(h, spain), 0, 'no battle in the first year');
  h.turn = 12; arm(spain, { ground: 100, carriers: 10 }); arm(algeria, { ground: 100 });
  warOrderStage(h, only({ spain: fast, algeria: fast }));
  assert.equal(supplyOil(h, spain), 10 * (1000 + 60));
  assert.equal(supplyOil(h, algeria), 10 * 1000, 'who orders an attack from the coast pays for it');
});

test('what is missing costs up to 40 points of morale, by the shorter of the two; only on the attack', () => {
  for (const [oil, hunger, supply] of [[250_000, 0, 1], [125_000, 0, 0.5], [0, 0, 0], [250_000, 0.2, 0.8], [125_000, 0.7, 0.3]] as const) {
    const g = war();
    const peru = get(g, 'peru');
    peru.food.shortage = hunger; peru.happiness = 0;
    if (oil > 0) stock(g, 'peru', oil);
    warOrderStage(g, only({ peru: fast })); takeSupplies(g, peru);
    near(log(g, 'warSupplies')[0].result.supply, supply);
    battleStage(g);
    near(log(g, 'battleLosses', 'peru')[0].inputs.morale, 1 - 0.4 * (1 - supply));
    const text = reportText(yearlyReport(g, 12, 'peru')).join('\n');
    assert.match(text, /supplies for 50,000 soldiers on the attack: 50,000 food .*250,000 oil/);
  }
});

test('forces built this year need no supplies; power plants leave the oil of the attack alone', () => {
  const g = war();
  const peru = get(g, 'peru');
  warOrderStage(g, only({ peru: fast }));
  assert.equal(forcesClaim(g, peru, {}).oilKbd, undefined, 'nothing there');
  stock(g, 'peru', 100_000);
  assert.equal(forcesClaim(g, peru, {}).oilKbd, 100_000);
  assert.equal(forcesClaim(g, peru, { oilKbd: 900_000 }).oilKbd, 250_000);
});

test('next year\'s oil: money set aside, 5% more than is not dug at home, paid by the defence department or, if that is too poor, by the economy', () => {
  const g = war();
  const [peru, chile] = [get(g, 'peru'), get(g, 'chile')];
  assert.equal(peru.extractionCapacity.oilKbd, 0);
  warOrderStage(g, only({ peru: fast }));
  assert.deepEqual(supplyOrders(g).map((o) => [o.countryId, o.amount]), [['peru', 262_500]]);
  assert.ok(suppliesMoney(g, peru) > 262_500 * (g.prices.oilKbd as number));
  assert.equal(suppliesMoney(g, chile), 0);
  peru.money = 1e10; peru.budget.defence = suppliesMoney(g, peru);
  assert.equal(Object.values(payablePower(g, peru)).reduce((n, x) => n + x, 0), 0, 'nothing is left for new forces');
  peru.budget.defence += 1e9;
  const inWar = payablePower(g, peru).ground;
  const peace = structuredClone(g);
  peace.wars = {};
  assert.ok(inWar > 0 && inWar < payablePower(peace, get(peace, 'peru')).ground, 'the oil comes first');
  const mines = structuredClone(g);
  get(mines, 'peru').extractionCapacity.oilKbd = 100_000;
  extract(mines, get(mines, 'peru'), ['oilKbd'], 1);
  assert.deepEqual(supplyOrders(mines).map((o) => o.amount), [Math.ceil(1.05 * (250_000 - 95_000))], 'own mines after a year of wear');
  stock(g, 'usa', 1e6);
  for (const [defence, economy, payer] of [[1e9, 2e9, 'defence'], [100, 2e9, 'economy'], [2000, 1000, 'defence']] as const) {
    const h = structuredClone(g);
    const c = get(h, 'peru');
    c.budget.defence = defence; c.budget.economy = economy;
    const ledger = snapshot(h);
    const { trades } = tradeResources(h, [], [], [], [], supplyOrders(h));
    const paid = trades.reduce((n, t) => n + t.paid + t.transport, 0);
    assert.deepEqual([defence - c.budget.defence, economy - c.budget.economy], payer === 'defence' ? [paid, 0] : [0, paid]);
    if (defence !== 2000) assert.equal(c.stocks.oilKbd, 262_500);
    assert.match(log(h, 'supplyPurchase')[0].note as string, new RegExp(`paid by ${payer}`));
    assert.deepEqual(checkLedger(ledger, h), []);
  }
  // Whoever has just declared war buys for its whole army; whoever was attacked, or must defend its own land, buys nothing.
  g.wars[KEY].sinceTurn = 12; get(g, 'peru').warPlan = 0;
  assert.deepEqual(supplyOrders(g).map((o) => o.countryId), ['peru']);
  g.wars[KEY].sinceTurn = 11; get(g, 'peru').warPlan = 1; g.wars[KEY].front = -0.3;
  assert.deepEqual(supplyOrders(g).map((o) => o.countryId), ['chile']);
});

test('morale: 2 points for each of 4 years of war, 15 for each after, by system; never below 10%', () => {
  const parts = (warYears: number, system: SystemKey = 'autocracy', happiness = 0) => moraleParts({ warYears, defeatYears: 0, system, happiness, research: { level: {}, points: {}, share: {} } }, false, settings);
  assert.deepEqual([0, 1, 4, 5, 7, 7.5].map((n) => Math.round(1000 * parts(n).weariness) + 0), [0, -20, -80, -230, -530, -605]);
  for (const [system, years] of [['marketDemocracy', 6], ['socialDemocracy', 6], ['autocracy', 7], ['aiTechnocracy', 7], ['singlePartyState', 8], ['militaryRule', 11]] as const) {
    assert.ok(willOf(parts(years, system)) < 0.5, system); assert.ok(willOf(parts(years - 1, system)) >= 0.5, system);
  }
  assert.equal(moraleOf(parts(15), settings), 0.1);
  near(willOf(moraleParts({ warYears: 0, defeatYears: 0, system: 'autocracy', happiness: 0, research: { level: { land: 9 }, points: {}, share: {} } }, true, settings, 0.5)), 1.1 - 0.2, 'science does not keep an army in the war');
});

test('an exhausted army gives up: on foreign land it goes home and nobody pays, else its country pays tribute; it cannot start a new war', () => {
  const calm = structuredClone(settings) as { war: { frontSpeed: number } };
  calm.war.frontSpeed = 0;
  for (const [front, tired, tribute] of [[0, 'peru', true], [0.1, 'peru', false], [-0.1, 'chile', false], [-0.1, 'peru', true], [0.1, 'chile', true]] as const) {
    const g = war(front);
    g.settings = calm as unknown as GameState['settings'];
    for (const id of ['peru', 'chile']) { stock(g, id, 1e6); get(g, id).happiness = 0; }
    get(g, tired).warYears = 6;
    warOrderStage(g, only({ peru: fast }));
    takeSupplies(g, get(g, 'peru')); takeSupplies(g, get(g, 'chile'));
    battleStage(g);
    // The victory of the year counts, so six years are not always enough.
    if (get(g, tired).warYears === 6) { assert.ok(g.wars[KEY], `${front} ${tired}`); g.turn = 13; get(g, tired).warYears = 8; warOrderStage(g, only({ peru: fast })); battleStage(g); }
    const [p] = Object.values(g.peaces);
    assert.deepEqual([g.wars, p?.tribute], [{}, tribute ? 1 : 0], `${front} ${tired}`);
    if (tribute) assert.equal(p.first, tired);
    assert.match(reportText(yearlyReport(g, g.turn, tired)).join('\n'), new RegExp(`the army of ${tired} has given up: ${tribute ? `${tired} pays` : 'nobody pays'}`));
    g.turn += 11; g.peaces = {};
    assert.equal(declareRefusal(g, tired, tired === 'peru' ? 'chile' : 'peru'), 'the army is exhausted by war');
  }
});

test('a spy report shows which forces attack; wrong settings are refused', () => {
  const g = war();
  const peru = get(g, 'peru');
  setSpyingShares(g, get(g, 'chile'), { peru: 1 }); get(g, 'chile').money = 1000; get(g, 'chile').budget.spying = 1000;
  warOrderStage(g, only({ peru: { ...fast, attack: { ground: 0.25, drones: 0 } } }));
  spyingStage(g);
  assert.deepEqual(reportOn(g, 'chile', 'peru')?.attack, { ground: 0.25, drones: 0 });
  assert.equal(peru.warPlan, 1);
  for (const wrong of [{ oilPerSoldier: -1 }, { margin: 0.9 }, { foodPerSoldier: Number.NaN }]) {
    g.settings = { ...g.settings, war: { ...g.settings.war, supplies: { ...g.settings.war.supplies, ...wrong } } } as GameState['settings'];
    assert.throws(() => checkSupplySettings(g), /war\.supplies/);
  }
});
