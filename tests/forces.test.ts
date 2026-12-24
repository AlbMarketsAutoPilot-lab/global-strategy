// The five forces (Phase 12 step 1): orders, new power, materials, soldiers, upkeep, purchases and the yearly report.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { forceKeys, systemKeys, type CountryState, type ResourceKey, type SystemKey } from '../src/game/world-turn1.ts';
import { settings } from '../src/game/settings.ts';
import { calculate, type CalcEntry } from '../src/game/calclog.ts';
import { departmentStage, setShares } from '../src/game/departments.ts';
import { buildForces, forcesClaim, forceSplit, materialOrders, payablePower, placeSoldiers, setForceShares, upkeepStage, type ForceOrder } from '../src/game/forces.ts';
import { planEnergy } from '../src/game/energy.ts';
import { loanPaymentStage, loanStage } from '../src/game/loans.ts';
import { basePrices } from '../src/game/prices.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { tradeResources } from '../src/game/trade.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { useResources } from '../src/game/use.ts';
import { moveAllowance, workforceStage } from '../src/game/workforce.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const last = (g: GameState, rule: string, id: string): CalcEntry | undefined => g.calcLog.entries.filter((e) => e.rule === rule && e.subject === id).at(-1);
const give = (g: GameState, id: string, r: ResourceKey, amount: number) =>
  calculate(g, { rule: 'test', section: '48', subject: id, inputs: {}, result: {}, moves: [{ from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount }] });
const landlocked = newGame(1).countries.find((c) => !c.data.coastal)?.data.id as string;

/** A country with this defence money, soldiers and split; full efficiency, a system without military production. */
function barracks(id: string, money: number, soldiers: number, split: ForceOrder | null, system: SystemKey = 'marketDemocracy'): { g: GameState; c: CountryState } {
  const g = newGame(1, settings, { [id]: system });
  const c = get(g, id);
  g.turn = 2;
  c.budgetEfficiency = 1;
  calculate(g, { rule: 'test', section: '48', subject: id, inputs: {}, result: {},
    moves: [...(money > 0 ? [{ from: 'outside.economy.money', to: `${id}.money`, amount: money }] : []), ...(soldiers > 0 ? [{ from: `${id}.workers.unskilled.services`, to: `${id}.workers.unskilled.military`, amount: soldiers }] : [])],
    sets: [{ address: `${id}.budget.defence`, value: money }] });
  if (split !== null) assert.ok(setForceShares(g, c, split).done);
  return { g, c };
}
const fill = (g: GameState, id: string, n = 1e6): void => { for (const r of ['ironOreKt', 'oilKbd', 'bauxiteKt', 'rareEarthsT'] as const) give(g, id, r, n); };
const army = (g: GameState, c: CountryState, power: Partial<Record<string, number>>): void => { for (const [k, n] of Object.entries(power)) c.forces[k as 'ground'] = n as number; c.military = Object.values(c.forces).reduce((a, n) => a + n, 0); void g; };

test('orders for the split: weights become shares that stand; impossible orders are refused with a reason and change nothing', () => {
  const { g, c } = barracks('spain', 0, 0, null);
  const split = forceSplit(c); // the three kinds of ships together count as one
  for (const k of ['ground', 'bombers', 'drones', 'airDefence']) assert.ok(Math.abs((split[k as 'ground'] ?? 0) - 0.2) < 1e-12);
  for (const k of ['destroyers', 'battleships', 'carriers']) assert.ok(Math.abs((split[k as 'ground'] ?? 0) - 0.2 / 3) < 1e-12);
  assert.equal(Object.keys(split).length, 7);
  assert.ok(setForceShares(g, c, { ground: 3, drones: 1 }).done);
  assert.deepEqual(forceSplit(c), { ground: 0.75, drones: 0.25 });
  const bad: [Record<string, number>, RegExp][] = [
    [{ tanks: 1 }, /^unknown force: tanks/], [{ ground: -1 }, /must be 0 or more/], [{ ground: NaN }, /must be 0 or more/], [{ ground: 0 }, /no force any weight/],
    [{}, /no force any weight/], [{ ground: 1e308, carriers: 1e308 }, /too large/]];
  for (const [order, why] of bad) {
    const r = setForceShares(g, c, order as ForceOrder);
    assert.ok(!r.done && why.test(r.reason), r.reason);
    assert.match(last(g, 'forceShares', 'spain')?.note as string, /^refused/);
  }
  assert.deepEqual(forceSplit(c), { ground: 0.75, drones: 0.25 });
  const inland = get(g, landlocked);
  assert.deepEqual(forceSplit(inland), { ground: 0.25, bombers: 0.25, drones: 0.25, airDefence: 0.25 });
  for (const k of ['destroyers', 'battleships', 'carriers']) assert.match(setForceShares(g, inland, { ground: 1, [k]: 1 }).reason, /without a coast/);
  assert.ok(setForceShares(g, inland, { ground: 1, carriers: 0 }).done);
});

test('the defence department is open with a share of 0; its share needs room from the others', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  assert.equal(c.departmentShares.defence, 0);
  assert.match(setShares(g, c, { defence: 0.05 }).reason, /more than 100%/);
  assert.ok(setShares(g, c, { defence: 0.05, health: 0.11 }).done);
});

test('new power = money ÷ price, with the soldiers and materials of the concept', () => {
  const each: [string, number, number, Partial<Record<ResourceKey, number>>][] = [
    ['ground', 100_000, 10, { ironOreKt: 2, oilKbd: 1 }], ['bombers', 100_000, 3, { bauxiteKt: 1, oilKbd: 1 }], ['drones', 50_000, 3, { rareEarthsT: 0.5, bauxiteKt: 0.5 }],
    ['airDefence', 50_000, 3, { bauxiteKt: 1, oilKbd: 1 }], ['destroyers', 100_000, 3, { ironOreKt: 2, oilKbd: 1 }],
    ['battleships', 200_000, 6, { ironOreKt: 4, oilKbd: 2 }], ['carriers', 200_000, 6, { ironOreKt: 4, oilKbd: 2 }]];
  for (const [k, price, people, materials] of each) {
    const { g, c } = barracks('spain', 1e8, 100_000, { [k]: 1 });
    fill(g, 'spain');
    buildForces(g, c);
    const n = c.forces[k as 'ground'];
    // A little of the money is kept for next turn's materials.
    assert.ok(n > (0.98 * 1e8) / price && n < 1e8 / price, `${k} ${n}`);
    assert.equal(c.money, 1e8 - n * price);
    assert.equal(c.budget.defence, c.money);
    assert.equal(c.military, n);
    for (const r of ['ironOreKt', 'oilKbd', 'bauxiteKt', 'rareEarthsT'] as const) assert.equal(1e6 - c.stocks[r], Math.ceil((materials[r] ?? 0) * n), `${k} ${r}`);
    // Soldiers for 30 units only.
    const few = barracks('spain', 1e8, 30 * people + people - 1, { [k]: 1 });
    fill(few.g, 'spain');
    buildForces(few.g, few.c);
    assert.equal(few.c.forces[k as 'ground'], 30);
    assert.match(last(few.g, 'forcesBuilt', 'spain')?.note as string, /soldiers/);
  }
});

test('budget efficiency, the system and Transport change the price; the loss is a payment of its own', () => {
  const extra: Record<SystemKey, number> = { marketDemocracy: 0, socialDemocracy: -0.05, singlePartyState: 0.05, militaryRule: 0.15, autocracy: 0.05, aiTechnocracy: 0 };
  for (const system of systemKeys) {
    const { g, c } = barracks('spain', 1e9, 1e6, { ground: 1 }, system);
    fill(g, 'spain');
    c.budgetEfficiency = 0.8;
    c.research.level.transport = 4;
    buildForces(g, c);
    const boost = 1 + extra[system] + 0.2;
    const effective = Math.ceil((c.forces.ground * 100_000) / boost - 1e-6);
    const paid = Math.ceil(effective / 0.8 - 1e-6);
    const close = (a: number, b: number): void => assert.ok(Math.abs(a - b) <= 3, `${system}: ${a} ${b}`); // whole units above a billion ignore a last fraction
    close(c.money, 1e9 - paid);
    assert.ok(Math.abs(c.forces.ground / (1e9 * 0.8 * boost / 100_000) - 1) < 0.01, system);
    const moves = g.ledger.moves.filter((m) => m.department === 'defence');
    assert.deepEqual(moves.map((m) => m.reason), ['new power of the forces', 'lost to budget efficiency']);
    close(moves[0].amount, effective);
    close(moves[1].amount, paid - effective);
  }
});

test('a missing material cuts only the forces that need it, all alike; the money of the others is not moved to them', () => {
  const five = { ground: 1, bombers: 1, drones: 1, airDefence: 1, destroyers: 1 };
  const { g, c } = barracks('spain', 1e9, 1e6, five);
  const wanted = payablePower(g, c);
  give(g, 'spain', 'ironOreKt', 1000); // ground and destroyers want 2 each
  give(g, 'spain', 'oilKbd', 1e6);
  give(g, 'spain', 'bauxiteKt', 1e6);
  give(g, 'spain', 'rareEarthsT', 1e6);
  buildForces(g, c);
  assert.deepEqual([c.forces.ground, c.forces.destroyers], [250, 250]);
  for (const k of ['bombers', 'drones', 'airDefence'] as const) assert.equal(c.forces[k], wanted[k]);
  assert.equal(c.stocks.ironOreKt, 0);
  const use = last(g, 'resourceUse', 'spain') as CalcEntry;
  assert.equal(use.inputs.ironOreKtNeed, 2 * (wanted.ground + wanted.destroyers)); // demand counts all of it
  assert.equal(c.money, 1e9 - 100_000 * (500 + wanted.bombers) - 50_000 * (wanted.drones + wanted.airDefence));
  const nothing = barracks('spain', 1e9, 1e6, null);
  buildForces(nothing.g, nothing.c);
  assert.equal(nothing.c.military, 0);
  assert.equal(nothing.c.money, 1e9);
  assert.match(last(nothing.g, 'forcesBuilt', 'spain')?.note as string, /^short of oilKbd, ironOreKt, bauxiteKt, rareEarthsT$/);
});

test('existing power has the first claim on the soldiers', () => {
  const { g, c } = barracks('spain', 1e8, 1000, { ground: 1 });
  fill(g, 'spain');
  army(g, c, { ground: 60, destroyers: 60, carriers: 20 }); // 600 + 180 + 120
  buildForces(g, c);
  assert.equal(c.forces.ground, 60 + 10);
  const missing = barracks('spain', 1e8, 100, { ground: 1 });
  fill(missing.g, 'spain');
  army(missing.g, missing.c, { ground: 60 });
  buildForces(missing.g, missing.c);
  assert.equal(missing.c.forces.ground, 60); // stays, nothing new
});

test('no money for new power and too few soldiers for the old one: nothing is claimed or built', () => {
  const { g, c } = barracks('france', 0, 100, null);
  Object.assign(c.forces, { ground: 5000, destroyers: 50 });
  assert.deepEqual(forcesClaim(g, c, {}), {});
  buildForces(g, c);
  assert.deepEqual([c.forces.ground, c.forces.destroyers], [5000, 50]);
});

test('upkeep is 10% of the list price; with too little money all forces shrink by the same share', () => {
  const { g, c } = barracks('spain', 0, 0, null);
  army(g, c, { ground: 1000, bombers: 500, drones: 200, destroyers: 7 });
  c.research.level.transport = 10;
  c.budgetEfficiency = 0.8;
  const due = 0.1 * (1507 * 100_000 + 200 * 50_000);
  const set = (money: number) => calculate(g, { rule: 'test', section: '48', subject: 'spain', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: 'spain.money', amount: money }] });
  set(due + 5);
  upkeepStage(g);
  assert.equal(c.money, 5);
  assert.equal(c.military, 1707);
  set(due / 2 - 5);
  upkeepStage(g);
  assert.deepEqual(c.forces, { ground: 500, bombers: 250, drones: 100, airDefence: 0, destroyers: 3, battleships: 0, carriers: 0 });
  assert.equal(c.military, 853);
  assert.equal(c.money, due / 2 - 0.1 * (753 * 100_000 + 100 * 50_000));
  assert.equal(last(g, 'forcesUpkeep', 'spain')?.result.destroyersDisbanded, 4);
  c.forces.ground = 500;
  calculate(g, { rule: 'reserveInflation', section: '11', subject: 'spain', inputs: {}, result: {}, moves: [{ from: 'spain.money', to: 'outside.economy.money', amount: c.money, reason: 'inflation on the reserve' }] });
  upkeepStage(g);
  assert.equal(c.military, 0);
});

test('only the exact upkeep may leave the money without a department', () => {
  const { g, c } = barracks('spain', 1e9, 0, null);
  army(g, c, { ground: 100 });
  const pay = (amount: number, reason = 'upkeep of the forces', to = 'outside.economy.money') => () => calculate(g, { rule: 'forcesUpkeep', section: '11', subject: 'spain', inputs: {}, result: {}, moves: [{ from: 'spain.money', to, amount, reason }] });
  for (const wrong of [pay(999_999), pay(1_000_001), pay(1_000_000, 'other'), pay(1_000_000, 'upkeep of the forces', 'france.money')]) assert.throws(wrong, /must be one move of 1000000/);
  assert.equal(c.money, 1e9);
  pay(1_000_000)();
  assert.equal(c.money, 1e9 - 1e6);
});

test('stage 2: the loan is paid first, then the upkeep, then the departments share the rest', () => {
  const g = newGame(1);
  const [lender, borrower] = ['france', 'spain'];
  g.turn = 2;
  for (const id of [lender, borrower]) { get(g, id).gdp = 1e10; get(g, id).nationalIncome = 1e9; }
  calculate(g, { rule: 'test', section: '48', subject: lender, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${lender}.money`, amount: 1e9 }] });
  loanStage(g, (id) => (id === lender ? { offer: [{ to: borrower, amount: 1e9 }] } : { accept: [lender] }) as never);
  if (Object.values(g.loans)[0]?.status !== 2) loanStage(g, (id) => (id === borrower ? { accept: [lender] } : null) as never);
  assert.equal(Object.values(g.loans)[0]?.status, 2);
  g.turn = 3;
  loanPaymentStage(g);
  const c = get(g, borrower);
  army(g, c, { ground: 90_000 }); // upkeep 900 million, instalment about 142 million, money 1,000 million
  g.turn = 4;
  stages.taxesAndBudget(g);
  const order = g.calcLog.entries.filter((e) => e.turn === 4 && e.subject === borrower).map((e) => e.rule).filter((r) => ['taxes', 'loanInstalment', 'loanMissed', 'forcesUpkeep', 'departmentBudget'].includes(r));
  assert.deepEqual(order, ['taxes', 'loanInstalment', 'forcesUpkeep', 'departmentBudget']);
});

test('soldiers: unassigned workers first, then services within the move limit; those no longer needed go back', () => {
  const { g, c } = barracks('spain', 0, 0, null);
  army(g, c, { ground: 100 }); // 1,000 soldiers
  calculate(g, { rule: 'test', section: '8', subject: 'spain', inputs: {}, result: {}, moves: [{ from: 'spain.workers.unskilled.services', to: 'spain.workers.unskilled.unassigned', amount: 400 }] });
  const services = c.jobs.unskilled.services;
  workforceStage(g, undefined, () => []);
  assert.equal(c.jobs.unskilled.military, 1000);
  const from = (place: string) => g.ledger.moves.filter((m) => m.from === `spain.workers.unskilled.${place}` && m.to.endsWith('.military') && m.reason === 'soldiers, default').reduce((n, m) => n + m.amount, 0);
  assert.deepEqual([from('unassigned'), from('services')], [400, 600]);
  assert.equal(c.jobs.unskilled.services, services - 600);
  army(g, c, { ground: 30 });
  workforceStage(g, undefined, () => []);
  assert.equal(c.jobs.unskilled.military, 300);
  army(g, c, { ground: 1e7 });
  const left = moveAllowance(g, c);
  const most = left.services;
  placeSoldiers(g, c, 'services', left, {});
  assert.equal(c.jobs.unskilled.military, 300 + most);
  assert.equal(left.services, 0);
});

test('an own order into the military is carried out and stops the default for that turn; a skilled soldier counts as one', () => {
  const { g, c } = barracks('spain', 0, 0, null);
  army(g, c, { ground: 100 });
  workforceStage(g, (id) => (id === 'spain' ? [{ level: 'skilled', from: 'services', to: 'military', amount: 50 }] : []), () => []);
  assert.deepEqual([c.jobs.skilled.military, c.jobs.unskilled.military], [50, 0]);
  workforceStage(g, undefined, () => []);
  assert.deepEqual([c.jobs.skilled.military, c.jobs.unskilled.military], [50, 950]);
});

test('soldiers for new power are placed only as far as the expected materials go', () => {
  const { g, c } = barracks('spain', 1e9, 0, { ground: 1 });
  workforceStage(g, undefined, () => []);
  assert.equal(c.jobs.unskilled.military, 0);
  give(g, 'spain', 'ironOreKt', 200);
  give(g, 'spain', 'oilKbd', 60);
  workforceStage(g, undefined, () => []);
  assert.equal(c.jobs.unskilled.military, 600);
});

test('the forces come before the factories and the power plants, after research', () => {
  const { g, c } = barracks('spain', 1e8, 1e5, { ground: 1 });
  give(g, 'spain', 'ironOreKt', 500);
  give(g, 'spain', 'oilKbd', 5000);
  const n = payablePower(g, c).ground;
  assert.deepEqual(forcesClaim(g, c, {}), { oilKbd: 250, ironOreKt: 500 });
  assert.ok(n > 250);
  assert.deepEqual(forcesClaim(g, c, { ironOreKt: 100 }), { oilKbd: 300, ironOreKt: 600 });
  const possible = { industry: 1e6, manufacturing: 0, energy: 0, tourism: 0, trade: 0, finance: 0, services: 0, agriculture: 0 };
  const plan = planEnergy(g, c, basePrices(g), possible as never, 0);
  assert.equal(plan.industryCan, 0); // the forces want all the iron
  for (const r of ['copperKt', 'bauxiteKt', 'forestKm2', 'waterKm3', 'rareEarthsT', 'lithiumT'] as const) give(g, 'spain', r, 1e6);
  assert.equal(planEnergy(g, c, basePrices(g), possible as never, 0).industryCan, 0);
  const ironNeed = plan.industryNeeds.ironOreKt as number;
  const more = barracks('spain', 1e8, 1000, { ground: 1 }); // soldiers for 100 units: 200 iron
  for (const r of ['copperKt', 'bauxiteKt', 'forestKm2', 'waterKm3', 'gasBcm', 'coalKt', 'rareEarthsT', 'lithiumT', 'oilKbd'] as const) give(more.g, 'spain', r, 1e6);
  give(more.g, 'spain', 'ironOreKt', 200 + Math.floor(ironNeed / 2));
  assert.ok(Math.abs(planEnergy(more.g, more.c, basePrices(more.g), possible as never, 0).industryCan - Math.floor(ironNeed / 2) / ironNeed) < 1e-9);
  useResources(g, 'spain', { fuel: 1e6 }, 'energy', { keepOil: plan.forForces.oilKbd });
  assert.equal(c.stocks.oilKbd, 250);
  const drones = barracks('spain', 1e8, 1e5, { drones: 1 });
  give(drones.g, 'spain', 'rareEarthsT', 100);
  give(drones.g, 'spain', 'bauxiteKt', 1e5);
  calculate(drones.g, { rule: 'test', section: '47', subject: 'spain', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: 'spain.money', amount: 1e12 }, { from: 'spain.workers.expert.services', to: 'spain.workers.expert.research', amount: 40_000 }], sets: [{ address: 'spain.budget.science', value: 1e12 }] });
  drones.c.gdp = 1e11;
  assert.equal(forcesClaim(drones.g, drones.c, {}).rareEarthsT, 60); // research needs 40
});

test('stage 8: the department buys 1.25 × the materials of what its money can buy, before deals and the world market, from its own money', () => {
  const { g, c } = barracks('spain', 1e8, 1e5, { ground: 1 });
  buildForces(g, c);
  const n = payablePower(g, c).ground;
  const iron = Math.ceil(2.5 * n - 1e-9);
  assert.deepEqual(materialOrders(g).map((o) => [o.countryId, o.resource, o.amount]).sort(), [['spain', 'ironOreKt', iron], ['spain', 'oilKbd', Math.ceil(1.25 * n - 1e-9)]].sort());
  give(g, 'brazil', 'ironOreKt', iron + 10);
  give(g, 'saudi-arabia', 'oilKbd', 1e5);
  const france = get(g, 'france');
  calculate(g, { rule: 'test', section: '48', subject: 'france', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: 'france.money', amount: 1e9 }], sets: [{ address: 'france.budget.economy', value: 1e9 }] });
  tradeResources(g, [{ countryId: 'france', resource: 'ironOreKt', amount: 1000 }], [], [], materialOrders(g));
  assert.equal(c.stocks.ironOreKt, iron);
  assert.equal(france.stocks.ironOreKt, 10);
  const paid = g.ledger.moves.filter((m) => m.from === 'spain.money');
  assert.ok(paid.length >= 4 && paid.every((m) => m.department === 'defence'));
  assert.equal(c.budget.defence, c.money);
});

test('three turns through the real stages: bought materials become power, the report explains it, all accounts balance', () => {
  const g = newGame(12345);
  setShares(g, get(g, 'spain'), { economy: 0.3, defence: 0.1 });
  setForceShares(g, get(g, 'spain'), { ground: 1, destroyers: 1, carriers: 1 });
  // Two countries that find iron and oil every year; nextTurn itself checks the accounts and the log.
  const run = { ...stages, nationalDevelopment: (s: GameState) => { stages.nationalDevelopment(s); give(s, 'brazil', 'ironOreKt', 1e6); give(s, 'saudi-arabia', 'oilKbd', 1e6); } };
  for (let t = 1; t <= 3; t++) nextTurn(g, { stages: run });
  const c = get(g, 'spain');
  const r = yearlyReport(g, 3, 'spain');
  assert.ok(c.military > 0, 'some power');
  assert.deepEqual(r.army.power, Object.fromEntries(forceKeys.filter((k) => c.forces[k] > 0).map((k) => [k, c.forces[k]])));
  assert.equal(r.army.soldiers, c.jobs.unskilled.military);
  assert.equal(r.army.soldiersNeeded, 10 * c.forces.ground + 3 * c.forces.destroyers + 6 * c.forces.carriers);
  assert.ok(r.army.upkeepDue > 0 && r.army.upkeepPaid === r.army.upkeepDue && r.army.paid >= r.army.lost);
  assert.ok((r.army.bought.ironOreKt ?? 0) > 0 && r.army.materialsCost > 0 && r.army.used.ironOreKt > 0);
  const text = reportText(r).join('\n');
  for (const words of [/army: ground/, /upkeep of the army: /, /new power: ground/, /materials bought for next year's forces/]) assert.match(text, words);
  const other = yearlyReport(g, 3, 'france');
  assert.deepEqual([other.army.soldiers, other.army.paid, other.army.upkeepDue], [0, 0, 0]);
  assert.doesNotMatch(reportText(other).join('\n'), /army/);
});
