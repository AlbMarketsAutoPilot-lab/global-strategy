// Metals for research (Phase 7 step 3): amounts, first claim, money, purchases, demand, research speed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { systemKeys, type CountryState, type SystemKey } from '../src/game/world-turn1.ts';
import { settings } from '../src/game/settings.ts';
import { calculate, calcSnapshot, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { checkLedger, snapshot, type Move } from '../src/game/ledger.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { departmentStage } from '../src/game/departments.ts';
import { planEnergy } from '../src/game/energy.ts';
import { countShortage } from '../src/game/food.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../src/game/investment.ts';
import { expectedMetals, metalKeys, metalOrders, metalsMoney, useMetals, type MetalKey } from '../src/game/metals.ts';
import { lastTurnInputs, populationStage } from '../src/game/population.ts';
import { basePrices, demandAndSupply } from '../src/game/prices.ts';
import { economyStage } from '../src/game/production.ts';
import { minimumTurns, research, researchPoints, scienceStage, scientistsPrice, scientistsWanted, setScienceShares, topSpeed } from '../src/game/science.ts';
import { levelOf } from '../src/game/effects.ts';
import { tradeResources, tradeStage } from '../src/game/trade.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { workforceStage } from '../src/game/workforce.ts';
import { developmentPlan } from '../src/dev/dev-plan.ts';

/** Units per scientist (section 53: per 100 points). */
const EACH: Record<MetalKey, number> = { rareEarthsT: 0.001, lithiumT: 0.001, copperKt: 0.002 };
const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const up = (n: number): number => Math.ceil(n - 1e-9 * Math.max(1, n));
const near = (a: number, b: number, what = '') => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${what} ${a} ≠ ${b}`);
const last = (g: GameState, rule: string, id: string, note = ''): CalcEntry | undefined => g.calcLog.entries.filter((e) => e.rule === rule && e.subject === id && (e.note ?? '').startsWith(note)).at(-1);
const give = (g: GameState, id: string, r: MetalKey, amount: number) =>
  calculate(g, { rule: 'test', section: '47', subject: id, inputs: {}, result: {}, moves: [{ from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'test' }] });
/** A country on turn 2 before stage 4: GDP per worker 2,000, full efficiency, scientists and science money as given. */
function lab(id: string, scientists: number, money: number, g = newGame(1)): { g: GameState; c: CountryState } {
  const c = get(g, id);
  g.turn = 2;
  c.gdp = (c.workers.unskilled + c.workers.skilled + c.workers.expert) * 2000;
  c.budgetEfficiency = 1;
  calculate(g, { rule: 'test', section: '47', subject: id, inputs: {}, result: {}, moves: [
    { from: 'outside.economy.money', to: `${id}.money`, amount: money },
    ...(scientists > 0 ? [{ from: `${id}.workers.expert.services`, to: `${id}.workers.expert.research`, amount: scientists }] : [])],
  sets: [{ address: `${id}.budget.science`, value: money }] });
  return { g, c };
}

test('research uses 0.1 rare earths, 0.1 lithium and 0.2 copper per 100 scientists, rounded up once; the scarcest metal sets the supply', () => {
  const { g, c } = lab('spain', 2600, 1e9);
  for (const r of metalKeys) give(g, 'spain', r, 100);
  useMetals(g, c);
  assert.deepEqual(metalKeys.map((r) => 100 - c.stocks[r]), [3, 3, 6]); // 2.6, 2.6 and 5.2
  scienceStage(g);
  const pay = last(g, 'sciencePayment', 'spain') as CalcEntry;
  assert.deepEqual([pay.result.supply, pay.result.funding], [1, 1]);

  const few = lab('spain', 2600, 1e9);
  give(few.g, 'spain', 'rareEarthsT', 100);
  give(few.g, 'spain', 'lithiumT', 1);
  give(few.g, 'spain', 'copperKt', 100);
  useMetals(few.g, few.c);
  assert.deepEqual(metalKeys.map((r) => few.c.stocks[r]), [99, 0, 98]); // everything for 1,000 scientists, no more
  scienceStage(few.g);
  const short = last(few.g, 'sciencePayment', 'spain') as CalcEntry;
  near(short.result.supply, 1 / 2.6);
  near(short.result.points, pay.result.points / 2.6);
  assert.equal(short.result.effective, 2600 * 2000); // paid in full
});

test('a small country needs whole units: Iceland with 11 scientists uses 1, 1 and 1', () => {
  const { g, c } = lab('iceland', 11, 1e7);
  for (const r of metalKeys) give(g, 'iceland', r, 5);
  useMetals(g, c);
  assert.deepEqual(metalKeys.map((r) => c.stocks[r]), [4, 4, 4]);
  near((last(g, 'researchMetals', 'iceland') as CalcEntry).result.supply, 1);
});

test('scientists are placed for the metals in stock and what the own mines dug last turn, at most what they can dig now', () => {
  const { g, c } = lab('chile', 0, 1e9);
  assert.equal(expectedMetals(g)('chile'), 0);
  give(g, 'chile', 'rareEarthsT', 3);
  give(g, 'chile', 'lithiumT', 4);
  give(g, 'chile', 'copperKt', 1);
  near(expectedMetals(g)('chile'), 500); // copper: 1 ÷ 0.002
  g.turn = 1;
  calculate(g, { rule: 'extraction', section: '53', subject: 'chile', inputs: {}, result: { copperKt: 50 } });
  g.turn = 2;
  c.extractionCapacity.copperKt = 3;
  near(expectedMetals(g)('chile'), 2000); // copper: 1 + 3
  c.extractionCapacity.copperKt = 1000;
  near(expectedMetals(g)('chile'), 3000); // rare earths: 3
  c.budgetEfficiency = 0.8;
  const services = c.jobs.expert.services;
  workforceStage(g);
  assert.ok(c.jobs.expert.research > 0 && c.jobs.expert.research <= 3000 && c.jobs.expert.services < services);
});

test('money: the metals for next turn are set aside first, from as many scientists as fit; at 3× the price almost nothing changes', () => {
  const { g, c } = lab('spain', 0, 20_000_000);
  const n = scientistsWanted(g, c, Infinity);
  const p = g.prices as Record<MetalKey, number>;
  const aside = (k: number): number => Math.ceil(metalKeys.reduce((a, r) => a + up(1.25 * k * EACH[r]) * p[r], 0) * (1.07 + 0.00001 * 20038) - 1e-6);
  assert.equal(metalsMoney(g, c, n), aside(n));
  assert.ok(n * 2000 + aside(n) <= 20_000_000 && (n + 1) * 2000 + aside(n + 1) > 20_000_000);
  assert.equal(metalsMoney(g, c, 0), 0);
  for (const r of metalKeys) g.prices[r] = 3 * p[r];
  const dear = scientistsWanted(g, c, Infinity);
  assert.ok(dear < n && dear > 0.99 * n, `${dear} of ${n}`);

  // More scientists than it can pay (an own order): they get what is left after the metals.
  const many = lab('spain', 20_000, 20_000_000);
  useMetals(many.g, many.c);
  scienceStage(many.g);
  const left = many.c.budget.science;
  assert.ok(left > 0 && left <= metalsMoney(many.g, many.c, 10_000));
  assert.ok(metalOrders(many.g).filter((o) => o.countryId === 'spain').reduce((a, o) => a + o.amount * (many.g.prices[o.resource] as number), 0) <= left);
});

test('purchases: the department buys 1.25 × the need less what the own mines dug, pays itself, and comes before the factories', () => {
  const { g, c } = lab('chile', 0, 1e9);
  calculate(g, { rule: 'test', section: '53', subject: 'chile', inputs: {}, result: {}, sets: [{ address: 'chile.extractionCapacity.copperKt', value: 30 }] });
  calculate(g, { rule: 'extraction', section: '53', subject: 'chile', inputs: {}, result: { copperKt: 20 } });
  useMetals(g, c);
  const wanted = (last(g, 'researchMetals', 'chile') as CalcEntry).inputs.wanted;
  assert.equal(wanted, Math.floor(c.workers.expert / 2));
  const needs = metalKeys.map((r) => up(1.25 * wanted * EACH[r]) - (r === 'copperKt' ? 20 : 0));
  assert.deepEqual(metalOrders(g), metalKeys.map((r, i) => ({ countryId: 'chile', resource: r, amount: needs[i] })));

  for (const r of metalKeys) give(g, 'spain', r, 1000);
  calculate(g, { rule: 'test', section: '53', subject: 'france', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: 'france.money', amount: 1e9, reason: 'test' }], sets: [{ address: 'france.budget.economy', value: 1e9 }] });
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const { trades, orders } = tradeStage(g, [{ countryId: 'france', resource: 'copperKt', amount: 1000 }]);
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  assert.deepEqual(metalKeys.map((r) => c.stocks[r]), needs);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].bought, 1000 - needs[2]); // not 1,000 shared out, and not what science has just bought
  assert.ok(trades.every((t) => t.seller === 'spain'));
  const spent = trades.filter((t) => t.buyer === 'chile').reduce((a, t) => a + t.paid + t.transport, 0);
  assert.equal(c.budget.science, 1e9 - spent);
  assert.equal(c.budget.economy, 0);
  assert.ok(g.ledger.moves.filter((m) => m.from === 'chile.money').every((m) => m.department === 'science'));
  assert.equal(last(g, 'metalPurchase', 'chile')?.result.notAvailable, 0);

  // With nothing to sell it is logged and nothing moves.
  const none = lab('spain', 0, 1e9);
  useMetals(none.g, none.c);
  assert.equal(tradeResources(none.g, [], metalOrders(none.g)).trades.length, 0);
  assert.equal(last(none.g, 'metalPurchase', 'spain')?.result.notAvailable, up(1.25 * Math.floor(none.c.workers.expert / 2) * 0.002));
  assert.equal(none.c.budget.science, 1e9);
});

test('the plan of the factories, and so the energy need, leaves out the metals of research', () => {
  const { g, c } = lab('spain', 2600, 1e9);
  give(g, 'spain', 'rareEarthsT', 10);
  for (const r of ['lithiumT', 'copperKt'] as const) give(g, 'spain', r, 1e6);
  for (const r of ['ironOreKt', 'bauxiteKt', 'forestKm2'] as const) c.stocks[r] = 1e6;
  const possible = { energy: 0, industry: 1e6, manufacturing: 200_000, tourism: 0, trade: 0, finance: 0 };
  const plan = planEnergy(g, c, basePrices(g), possible, 0);
  near(plan.manufacturingCan, (10 - 3) / 20); // needs 0.1 per 1,000 = 20; research takes 3 of the 10
  near(plan.needed, 1000 + 0.5 * 200 * plan.manufacturingCan);
});

test('demand counts the metals of every scientist the country could pay, not the purchases', () => {
  const { g, c } = lab('spain', 1000, 1e9);
  useMetals(g, c);
  tradeStage(g);
  const { demand } = demandAndSupply(g);
  for (const r of metalKeys) near(demand[r], Math.floor(c.workers.expert / 2) * EACH[r], r);
  assert.equal((last(g, 'researchMetals', 'spain') as CalcEntry).result.supply, 0);
});

test('research speed: systems and Artificial intelligence give more points, but no level comes before its minimum time', () => {
  const systems = Object.fromEntries(newGame(1).countries.map((c, i) => [c.data.id, systemKeys[i % 6]])) as Record<string, SystemKey>;
  const g = newGame(1, settings, systems);
  const speeds: Record<SystemKey, number> = { marketDemocracy: 1.05, socialDemocracy: 1.05, singlePartyState: 1, militaryRule: 1, autocracy: 1, aiTechnocracy: 1.1 };
  for (const c of g.countries.slice(0, 6)) {
    const scale = (c.people.children + c.people.workingAge + c.people.elderly) / 500_000;
    near(researchPoints(c, 1000, 1, 1, g.settings), (1000 * speeds[c.system]) / scale, c.system);
    c.research.level.artificialIntelligence = 4;
    near(researchPoints(c, 1000, 1, 1, g.settings), (1000 * (speeds[c.system] + 0.2)) / scale, c.system);
  }
  const fast = g.countries.find((c) => c.system === 'aiTechnocracy') as CountryState;
  fast.research.level.artificialIntelligence = 20;
  setScienceShares(g, fast, { robotics: 1 });
  let turns = 0;
  while (levelOf(fast, 'robotics') === 0) {
    research(g, fast, researchPoints(fast, 1_000_000_000, 1, 1, g.settings));
    turns++;
    assert.ok((fast.research.points.robotics ?? 0) <= turns * topSpeed(1, g.settings) + 1e-6);
  }
  assert.equal(turns, minimumTurns(1, g.settings));
});

test('without mines: no scientists, no research, the money goes back to the reserve, and the three metals cost 3× their base price', () => {
  const g = newGame(1);
  for (let t = 0; t < 4; t++) nextTurn(g);
  const base = basePrices(g);
  for (const r of metalKeys) assert.equal(g.prices[r], Math.round(3 * (base[r] as number)));
  assert.ok(g.countries.every((c) => c.jobs.expert.research === 0 && c.science === 0 && c.budget.science > 0));
  assert.ok(g.ledger.moves.every((m) => m.department !== 'science'));
  assert.ok(g.calcLog.entries.some((e) => e.rule === 'metalPurchase' && e.result.notAvailable > 0));
});

test('20 turns with the test plan: research runs on real metals, before the factories, and every payment and unit is accounted for', (t) => {
  const g = newGame(12345);
  const plan = developmentPlan();
  let compared = 0;
  let short = 0;
  for (let turn = 1; turn <= 20; turn++) {
    const firstMove = g.ledger.moves.length;
    let budget = new Map<string, number>();
    nextTurn(g, { stages: { ...stages,
      taxesAndBudget: (s) => {
        inflationStage(s); taxStage(s); departmentStage(s, (id) => plan.shares(s, get(s, id)));
        budget = new Map(s.countries.map((c) => [c.data.id, c.budget.science]));
      },
      workforce: (s) => {
        plan.startTurn(s);
        const metals = expectedMetals(s);
        workforceStage(s, (id) => plan.workforce(s, get(s, id)));
        for (const c of s.countries) assert.ok(c.jobs.expert.research <= Math.min(metals(c.data.id), c.workers.expert / 2), `${c.data.id} scientists`);
      },
      nationalDevelopment: (s) => {
        // The same year in a copy, with only 3 units of rare earths more than research needs, for one country with factories.
        const f = s.countries.find((c) => c.jobs.expert.research > 1000 && c.output.manufacturing > 1e6 && c.extractionCapacity.rareEarthsT === 0 && c.stocks.rareEarthsT > 100);
        if (turn >= 10 && compared < 3 && f !== undefined) {
          const copy = structuredClone(s);
          const c = get(copy, f.data.id);
          const claim = up(c.jobs.expert.research * 0.001);
          calculate(copy, { rule: 'test', section: '53', subject: f.data.id, inputs: {}, result: {}, moves: [{ from: `${f.data.id}.stocks.rareEarthsT`, to: 'outside.nature.rareEarthsT', amount: c.stocks.rareEarthsT - claim - 3, reason: 'test' }] });
          economyStage(copy);
          assert.equal(last(copy, 'researchMetals', f.data.id)?.result.supply, 1);
          assert.ok(c.output.manufacturing > 0 && c.output.manufacturing <= 3 * 10_000 + 1, `${c.output.manufacturing}`); // 0.1 per 1,000
          compared++;
        }
        const orders = new Map<string, InvestmentOrder[]>();
        const from = s.ledger.moves.length;
        economyStage(s, (id) => { const o = plan.invest(s, get(s, id)); orders.set(id, o.investment); return o.capacity; });
        const used = new Map<string, number>();
        for (const m of s.ledger.moves.slice(from)) if (m.reason === 'research') used.set(m.from, (used.get(m.from) ?? 0) + m.amount);
        scienceStage(s);
        for (const c of s.countries) {
          const id = c.data.id;
          const n = c.jobs.expert.research;
          if (n === 0) { assert.ok(metalKeys.every((r) => !used.has(`${id}.stocks.${r}`))); continue; }
          const p = (last(s, 'sciencePayment', id) as CalcEntry).result;
          if (p.supply < 1) short++;
          near(p.points, (n * p.funding * p.supply * (1 + 0.05 * (levelOf(c, 'artificialIntelligence') - (last(s, 'discovery', id, 'artificialIntelligence')?.turn === turn ? 1 : 0)))) / ((c.people.children + c.people.workingAge + c.people.elderly) / 500_000), id);
          for (const r of metalKeys) assert.equal(used.get(`${id}.stocks.${r}`), up(n * p.funding * p.supply * EACH[r]), `${id} ${r}`);
        }
        publicInvestmentStage(s, (id) => orders.get(id) ?? []);
        populationStage(s, lastTurnInputs(s));
      },
      worldSimulation: (s) => {
        const had = new Map(s.countries.map((c) => [c.data.id, { ...c.stocks }]));
        const res = tradeStage(s, plan.purchases(s));
        for (const r of metalKeys) for (const c of s.countries) {
          const sold = res.trades.filter((x) => x.seller === c.data.id && x.resource === r).reduce((a, x) => a + x.amount, 0);
          assert.ok(sold <= (had.get(c.data.id) as CountryState['stocks'])[r], `${c.data.id} sold ${r} it had just bought`);
        }
        plan.afterTrade(res.orders);
        countShortage(s, tradeFood(s));
      },
      annualResults: (s) => { stages.annualResults(s); plan.afterYear(s); } } });
    const spent = new Map<string, number>();
    const paid = (m: Move): boolean => m.department === 'science';
    for (const m of g.ledger.moves.slice(firstMove).filter(paid)) { const id = m.from.split('.')[0]; spent.set(id, (spent.get(id) ?? 0) + m.amount); }
    for (const [id, n] of spent) assert.ok(n <= (budget.get(id) as number), `${id} science spent ${n}`);
  }
  assert.equal(compared, 3);
  assert.ok(g.countries.filter((c) => c.science > 0).length > 100);
  const sum = (f: (c: CountryState) => number): string => (g.countries.reduce((a, c) => a + f(c), 0) / 1e9).toFixed(0);
  t.diagnostic(`turn 20: world GDP ${sum((c) => c.gdp)}, reserve ${sum((c) => c.money)} billion, ${g.countries.filter((c) => c.jobs.expert.research > 0).length} countries with scientists, ${short} country-turns short of metals`);
});
