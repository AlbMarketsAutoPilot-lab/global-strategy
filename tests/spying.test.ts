// Spying money (Phase 11 step 1): the split, the payment, spying power and counter-spying.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { counterSpyingPower, setSpyingShares, spyingPower, spyingShareStage, spyingStage, tourismShares, type SpyingOrder } from '../src/game/spying.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { yearlyReport } from '../src/game/report.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const payment = (g: GameState, id: string): CalcEntry | undefined => g.calcLog.entries.filter((e) => e.rule === 'spyingPayment' && e.subject === id).at(-1);
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a}, expected ${b}`);
const movesOf = (g: GameState, e: CalcEntry | undefined): unknown[] => (e?.moveIds ?? []).map((id) => { const m = g.ledger.moves[id - 1]; return [m.reason, m.amount, m.department]; });

/** A turn-1 game in which only Spain has spying money. */
function withMoney(amount: number, efficiency = 1): { g: GameState; c: CountryState } {
  const g = newGame(1);
  const c = get(g, 'spain');
  c.budgetEfficiency = efficiency;
  c.money = c.budget.spying = amount;
  return { g, c };
}

test('the examples of sections 49 and 6: 2 million at satellites level 4 is 2.4 million; tourism at 10% of GDP takes 5%', () => {
  const c = get(newGame(1), 'spain');
  c.research.level.satellites = 4;
  near(spyingPower(c, 2_000_000, settings), 2_400_000, 'spying');
  near(counterSpyingPower(c, 1000, 0.1, settings), 950, 'satellites do not help counter-spying');
  c.research.level.computing = 2;
  near(counterSpyingPower(c, 1000, 0.1, settings), 1045, 'computing');
  near(spyingPower(c, 1000, settings), 1200, 'computing does not help spying');
});

test('without an order everything goes to counter-spying, efficiency takes its part and nobody is spied on', () => {
  const { g, c } = withMoney(1000, 0.9);
  const before = [snapshot(g), calcSnapshot(g)] as const;
  spyingStage(g);
  const e = payment(g, 'spain');
  assert.deepEqual(e?.result, { effective: 900, lost: 100, kept: 0, counterMoney: 900, counterSpying: 900 });
  assert.deepEqual(movesOf(g, e), [['counter-spying', 900, 'spying'], ['lost to budget efficiency', 100, 'spying']]);
  assert.deepEqual([c.money, c.budget.spying], [0, 0]);
  assert.equal(g.calcLog.entries.length, 1, 'countries without spying money are not logged');
  assert.deepEqual([...checkLedger(before[0], g), ...checkCalcLog(before[1], g)], []);
});

test('an order splits the money; what is kept for actions stays in the reserve and is no power', () => {
  const { g, c } = withMoney(10_000, 0.9);
  c.research.level.satellites = 4;
  c.research.level.computing = 1;
  assert.ok(setSpyingShares(g, c, { counterSpying: 2, peru: 4, japan: 2, actions: 2 }).done);
  assert.deepEqual(c.spyingShares, { counterSpying: 0.2, actions: 0.2, japan: 0.2, peru: 0.4 });
  const before = [snapshot(g), calcSnapshot(g)] as const;
  spyingStage(g);
  const e = payment(g, 'spain');
  const { counterSpying, 'power.peru': peru, 'power.japan': japan, ...rest } = e?.result ?? {};
  assert.deepEqual(rest, { effective: 7200, lost: 800, kept: 2000, counterMoney: 1800, 'to.peru': 3600, 'to.japan': 1800 });
  near(counterSpying, 1890, 'counter-spying');
  near(peru, 4320, 'Peru');
  near(japan, 2160, 'Japan');
  assert.deepEqual(movesOf(g, e), [['counter-spying', 1800, 'spying'], ['spying', 5400, 'spying'], ['lost to budget efficiency', 800, 'spying']]);
  assert.deepEqual([c.money, c.budget.spying, get(g, 'peru').money], [2000, 2000, 0]);
  assert.deepEqual([...checkLedger(before[0], g), ...checkCalcLog(before[1], g)], []);
});

test('a target whose money rounds down to 0 is not spied on; money only for actions pays nothing', () => {
  const { g, c } = withMoney(100);
  setSpyingShares(g, c, { counterSpying: 999, peru: 1 });
  spyingStage(g);
  assert.deepEqual(payment(g, 'spain')?.result, { effective: 99, lost: 0, kept: 0, counterMoney: 99, counterSpying: 99 });
  const other = withMoney(100);
  setSpyingShares(other.g, other.c, { actions: 1 });
  spyingStage(other.g);
  assert.deepEqual([payment(other.g, 'spain'), other.c.money, other.c.budget.spying], [undefined, 100, 100]);
});

test('rounding never spends the money kept for actions or more than the budget', () => {
  for (const efficiency of [0.8, 0.83, 0.97, 1]) for (let money = 1; money <= 60; money++) {
    const { g, c } = withMoney(money, efficiency);
    setSpyingShares(g, c, { counterSpying: 1, peru: 1, japan: 1, actions: 1 });
    spyingStage(g);
    const e = payment(g, 'spain');
    assert.ok(c.money >= Math.floor(money / 4) && c.money === c.budget.spying, `${money} at ${efficiency}`);
    if (e) assert.ok(e.result.lost >= 0 && e.result.effective + e.result.lost === money - c.money, `${money} at ${efficiency}`);
  }
});

test('an order stands until changed, and one with only counter-spying is the default again', () => {
  const { g, c } = withMoney(1000);
  assert.deepEqual(spyingShareStage(g, (id) => (id === 'spain' ? { peru: 3, counterSpying: 1 } : null)).map((r) => [r.countryId, r.done]), [['spain', true]]);
  spyingShareStage(g);
  assert.deepEqual(c.spyingShares, { counterSpying: 0.25, peru: 0.75 });
  setSpyingShares(g, c, { counterSpying: 5 });
  assert.deepEqual(c.spyingShares, { counterSpying: 1 });
  spyingStage(g);
  assert.deepEqual(payment(g, 'spain')?.result, { effective: 1000, lost: 0, kept: 0, counterMoney: 1000, counterSpying: 1000 });
});

test('impossible orders are refused with a logged reason and change nothing', () => {
  const { g, c } = withMoney(1000);
  setSpyingShares(g, c, { peru: 1 });
  const bad: [SpyingOrder, RegExp][] = [
    [{ atlantis: 1 }, /^unknown country: atlantis$/], [{ peru: 1, spain: 1 }, /^a country cannot spy on itself$/],
    [{ peru: -1, counterSpying: 2 }, /^the weight of peru must be 0 or more: -1$/], [{ actions: NaN }, /^the weight of actions must be 0 or more: NaN$/],
    [{ peru: 1e308, japan: 1e308 }, /^the weights are too large$/], [{}, /^the order gives nothing any weight$/], [{ counterSpying: 0 }, /^the order gives nothing any weight$/],
  ];
  for (const [order, why] of bad) {
    const r = setSpyingShares(g, c, order);
    assert.match(r.reason, why);
    const e = g.calcLog.entries.find((x) => x.id === r.calcId);
    assert.ok(!r.done && e?.result.refused === 1 && e.changes.length === 0 && e.note?.endsWith(r.reason));
    assert.deepEqual(c.spyingShares, { peru: 1 });
  }
  assert.throws(() => calculate(g, { rule: 'r', section: '49', subject: 'spain', inputs: {}, result: {}, sets: [{ address: 'spain.spyingShares.spain', value: 1 }] }));
  for (const spying of [{ perSatellitesLevel: -1 }, { perComputingLevel: NaN }, { tourismLoss: 1.1 }]) {
    const h = newGame(1, { ...settings, spying: { ...settings.spying, ...spying } } as unknown as Settings);
    assert.throws(() => spyingStage(h), /^Error: spying\./);
  }
});

test('tourism counts with last turn’s share of GDP', () => {
  const { g, c } = withMoney(1000);
  const gdp = (tourism: number): void => { calculate(g, { rule: 'gdp', section: '6', subject: 'spain', inputs: {}, result: { tourism, gdp: 1000 } }); };
  gdp(900);
  assert.equal(tourismShares(g).size, 0, 'nothing on turn 1');
  g.turn = 2;
  gdp(100);
  assert.equal(tourismShares(g).get('spain'), 0.9);
  g.turn = 3;
  assert.equal(tourismShares(g).get('spain'), 0.1);
  spyingStage(g);
  near(payment(g, 'spain')?.result.counterSpying as number, 950, 'counter-spying');
  assert.equal(c.money, 0);
});

test('a share of 0: no spying money, no payment and no move', () => {
  const g = newGame(1, { ...settings, departmentShares: { ...settings.departmentShares, health: 0.17, spying: 0 } } as unknown as Settings);
  for (let t = 1; t <= 2; t++) nextTurn(g);
  assert.ok(g.calcLog.entries.every((e) => !e.rule.startsWith('spying')) && g.ledger.moves.every((m) => m.department !== 'spying'));
});

test('stage 6 pays the spies after the alliances and before the trade agreements', () => {
  const run = String(stages.internationalActions);
  assert.ok(run.indexOf('allianceStage(') < run.indexOf('spyingStage(') && run.indexOf('spyingStage(') < run.indexOf('agreementStage('));
});

test('20 turns with the plan and random spying orders: money, powers and reserve match formulas written here', () => {
  const start = new Map<string, number>();
  const last = new Map<string, number>(); // last turn's tourism share
  const orders: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    spying: (g) => (id) => {
      const i = g.countries.findIndex((c) => c.data.id === id);
      if (i % 4 !== 0 || (g.turn + i) % 5 !== 0) return null;
      const target = (n: number): string => g.countries[(i + n * g.turn + 1) % 140].data.id;
      const order: SpyingOrder = { counterSpying: i % 3, actions: g.turn % 3 };
      for (const n of [1, 2]) if (target(n) !== id) order[target(n)] = n;
      return order;
    },
    sanctions: (g) => { for (const c of g.countries) start.set(c.data.id, c.budget.spying); return () => null; },
  };
  const game = playedGame(testSeed, true, null, orders);
  const g = game.state;
  let spied = 0, tourists = 0;
  for (let t = 1; t <= 20; t++) {
    const [moveFrom, entryFrom] = [g.ledger.moves.length, g.calcLog.entries.length];
    game.play();
    const entries = new Map(g.calcLog.entries.slice(entryFrom).filter((e) => e.rule === 'spyingPayment').map((e) => [e.subject, e]));
    const paid = new Map<string, number>();
    for (const m of g.ledger.moves.slice(moveFrom)) if (m.department === 'spying') paid.set(m.from, (paid.get(m.from) ?? 0) + m.amount);
    for (const c of g.countries) {
      const id = c.data.id;
      const had = start.get(id) as number;
      const e = entries.get(id);
      const shares = Object.keys(c.spyingShares).length > 0 ? c.spyingShares : { counterSpying: 1 };
      const efficiency = e?.inputs.efficiency ?? 1;
      let whole = 0;
      for (const [k, share] of Object.entries(shares)) {
        if (k === 'actions') continue;
        const money = Math.floor(had * share * efficiency + 1e-6);
        whole += had * share;
        const [got, power, boost] = k === 'counterSpying'
          ? [e?.result.counterMoney ?? 0, e?.result.counterSpying ?? 0, (1 + 0.05 * (e?.inputs.computing ?? 0)) * (1 - (last.get(id) ?? 0) / 2)]
          : [e?.result[`to.${k}`] ?? 0, e?.result[`power.${k}`] ?? 0, 1 + 0.05 * (e?.inputs.satellites ?? 0)];
        assert.ok(Math.abs(got - money) <= 1, `turn ${t} ${id} ${k}: ${got}, expected ${money}`);
        near(power, got * boost, `turn ${t} ${id} power ${k}`);
        if (k !== 'counterSpying' && got > 0) spied++;
      }
      const spent = paid.get(`${id}.money`) ?? 0;
      assert.ok(spent <= had && Math.abs(spent - whole) <= 5, `turn ${t} ${id} spent ${spent} of ${had}, expected ${whole}`);
      assert.equal(c.budget.spying, had - spent);
      if ((last.get(id) ?? 0) > 0) tourists++;
      last.set(id, c.gdp > 0 ? c.output.tourism / c.gdp : 0);
    }
  }
  assert.ok(spied > 500 && tourists > 100, `${spied} missions, ${tourists} with tourism`);
  assert.ok(yearlyReport(g, 20, 'spain').significant.some((l) => l.reasons.some((r) => r.rule === 'spyingPayment')), 'the report explains it');
});
