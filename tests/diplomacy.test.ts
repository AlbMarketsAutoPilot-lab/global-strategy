import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { diplomacyNeed, diplomacyShareStage, diplomacyStage, setDiplomacyShares, tradeInTurn, type DiplomacyOrder } from '../src/game/diplomacy.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { yearlyReport } from '../src/game/report.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
/** The log entry of a country's payment, or undefined. */
const payment = (g: GameState, id: string): CalcEntry | undefined => g.calcLog.entries.filter((e) => e.rule === 'diplomacyPayment' && e.subject === id).at(-1);
const near = (a: number, b: number, by: number, what: string): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, expected ${b}`);

/** A turn-1 game in which every national budget is 1,000,000 and only the named countries have diplomacy money. */
function withBudgets(budgets: Record<string, number>, efficiency = 1): GameState {
  const g = newGame(1);
  for (const c of g.countries) {
    c.nationalIncome = 1_000_000;
    c.budgetEfficiency = efficiency;
    c.money = c.budget.diplomacy = budgets[c.data.id] ?? 0;
  }
  return g;
}

test('the example of section 49: 0.5 million on a budget of 100 million gives a score of 20; the highest score needs 1 million', () => {
  const g = newGame(1);
  const b = get(g, 'france');
  b.nationalIncome = 100_000_000;
  assert.equal(diplomacyNeed(g, b), 1_000_000);
  assert.equal(settings.diplomacy.scorePerBudget * 500_000 / b.nationalIncome, 20);
  b.nationalIncome = 0;
  assert.equal(diplomacyNeed(g, b), 1, 'a country without income needs one unit');
});

test('an order: split by weight, never above the need, the rest to the others and then to the reserve; the loss is logged', () => {
  const g = withBudgets({ spain: 20_000 }, 0.9);
  const c = get(g, 'spain');
  get(g, 'peru').nationalIncome = 100_000; // needs 1,000
  assert.ok(setDiplomacyShares(g, c, { peru: 2, chile: 1, japan: 1 }).done);
  assert.deepEqual(c.diplomacyShares, { peru: 0.5, chile: 0.25, japan: 0.25 });
  const before = [snapshot(g), calcSnapshot(g)] as const;
  diplomacyStage(g);
  // 18,000 effective: Peru takes 1,000, the others 8,500 each.
  assert.deepEqual(payment(g, 'spain')?.result, { effective: 18_000, lost: 2000, cut: 0, 'to.peru': 1000, 'to.chile': 8500, 'to.japan': 8500 });
  assert.deepEqual(payment(g, 'spain')?.moveIds.map((id) => [g.ledger.moves[id - 1].reason, g.ledger.moves[id - 1].amount, g.ledger.moves[id - 1].department]),
    [['diplomacy', 18_000, 'diplomacy'], ['lost to budget efficiency', 2000, 'diplomacy']]);
  assert.deepEqual([c.money, c.budget.diplomacy], [0, 0]);
  assert.equal(get(g, 'peru').money, 0, 'the target receives nothing');
  assert.equal(g.calcLog.entries.filter((e) => e.rule === 'diplomacyPayment').length, 1);
  assert.deepEqual([...checkLedger(before[0], g), ...checkCalcLog(before[1], g)], []);

  c.money = c.budget.diplomacy = 100_000;
  diplomacyStage(g);
  assert.deepEqual(payment(g, 'spain')?.result, { effective: 21_000, lost: 2334, cut: 0, 'to.peru': 1000, 'to.chile': 10_000, 'to.japan': 10_000 });
  assert.equal(c.budget.diplomacy, 100_000 - 23_334, 'nobody can use the rest');
});

test('two countries that spend on each other share the highest score: both plans are cut by the same factor', () => {
  for (const swap of [false, true]) {
    const g = withBudgets(swap ? { peru: 2500, japan: 10_000 } : { japan: 2500, peru: 10_000 });
    const [big, small] = swap ? ['japan', 'peru'] : ['peru', 'japan'];
    setDiplomacyShares(g, get(g, big), { [small]: 1 });
    setDiplomacyShares(g, get(g, small), { [big]: 1 });
    diplomacyStage(g);
    // 40 + 10 points become 32 + 8.
    assert.deepEqual(payment(g, big)?.result, { effective: 8000, lost: 0, cut: 2000, [`to.${small}`]: 8000 });
    assert.deepEqual(payment(g, small)?.result, { effective: 2000, lost: 0, cut: 500, [`to.${big}`]: 2000 });
    assert.equal(get(g, big).money, 2000);
  }
  const g = withBudgets({ japan: 2500, peru: 7000 });
  setDiplomacyShares(g, get(g, 'peru'), { japan: 1 });
  setDiplomacyShares(g, get(g, 'japan'), { peru: 1 });
  diplomacyStage(g);
  assert.deepEqual([payment(g, 'peru')?.result.effective, payment(g, 'japan')?.result.effective], [7000, 2500], 'together below 40: no cut');
});

test('the default: neighbours by land and sea, the same score for each, and partners from 1% of the smaller GDP', () => {
  const g = withBudgets({ spain: 9000 });
  g.turn = 2;
  const c = get(g, 'spain');
  const neighbours = [...new Set([...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id))];
  assert.ok(c.seaNeighbours.length > 0 && neighbours.length > 1);
  get(g, neighbours[0]).nationalIncome = 500_000;
  for (const [id, gdp] of [['spain', 100_000], ['peru', 10_000], ['japan', 10_000]] as const) get(g, id).gdp = gdp;
  // Last turn: Peru traded 60 + 40 with Spain (1% of its GDP), Japan 99.
  g.turn = 1;
  const trade = (rule: string, buyer: string, seller: string, good: string, paid: number): void => {
    calculate(g, { rule: 'testStock', section: 'test', subject: seller, inputs: {}, result: {}, moves: [{ from: 'outside.nature.coalKt', to: `${seller}.stocks.coalKt`, amount: 1 }] });
    calculate(g, { rule, section: '53', subject: buyer, inputs: {}, result: { [good]: 1, paid, transport: 7 }, moves: [{ from: `${seller}.stocks.coalKt`, to: `${buyer}.stocks.coalKt`, amount: 1 }] });
  };
  trade('trade', 'spain', 'peru', 'coalKt', 60);
  trade('foodTrade', 'peru', 'spain', 'food', 40);
  trade('trade', 'japan', 'spain', 'coalKt', 99);
  g.turn = 2;
  assert.deepEqual([...tradeInTurn(g, 1)].sort(), [['japan|spain', 99], ['peru|spain', 100]]);
  assert.equal(tradeInTurn(g, 2).size, 0);
  diplomacyStage(g);
  const r = payment(g, 'spain')?.result as Record<string, number>;
  const paid = Object.keys(r).filter((k) => k.startsWith('to.')).map((k) => k.slice(3)).sort();
  assert.deepEqual(paid, [...neighbours, 'peru'].sort());
  const each = 9000 / (neighbours.length + 0.5); // one of them has half the budget of the others
  for (const k of paid) near(r[`to.${k}`], k === neighbours[0] ? each / 2 : each, 1, k);
});

test('orders stand until changed; impossible ones are refused with a logged reason and change nothing', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  const results = diplomacyShareStage(g, (id) => (id === 'spain' ? { france: 3, peru: 1 } : null));
  assert.deepEqual(results.map((r) => [r.countryId, r.done]), [['spain', true]]);
  diplomacyShareStage(g);
  assert.deepEqual(c.diplomacyShares, { france: 0.75, peru: 0.25 });
  const bad: [DiplomacyOrder, RegExp][] = [
    [{ atlantis: 1 }, /^unknown country: atlantis$/], [{ france: 1, spain: 1 }, /cannot spend diplomacy money on itself$/], [{ france: -1 }, /must be 0 or more/],
    [{ france: NaN }, /must be 0 or more/], [{ france: 1e308, peru: 1e308 }, /too large/], [{ france: 0 }, /no country any weight/], [{}, /no country any weight/]];
  for (const [order, why] of bad) {
    const r = setDiplomacyShares(g, c, order);
    assert.match(r.reason, why);
    const e = g.calcLog.entries.find((x) => x.id === r.calcId);
    assert.ok(!r.done && e?.result.refused === 1 && e.changes.length === 0 && e.note?.endsWith(r.reason));
    assert.deepEqual(c.diplomacyShares, { france: 0.75, peru: 0.25 });
  }
  setDiplomacyShares(g, c, { peru: 1 });
  assert.deepEqual(c.diplomacyShares, { peru: 1 });
  assert.ok(yearlyReport(g, 1, 'spain').significant.some((l) => l.address === 'spain.diplomacyShares.peru' && l.end === 1));
});

test('wrong settings are refused', () => {
  for (const [k, v] of [['scorePerBudget', 0], ['highestScore', 101], ['partnerTradeShare', NaN]] as const) {
    assert.throws(() => diplomacyStage(newGame(1, { ...settings, diplomacy: { ...settings.diplomacy, [k]: v } } as unknown as Settings)), new RegExp(k));
  }
});

test('20 turns without orders: national budgets, targets, amounts and the 40 points follow the rules', () => {
  const g = newGame(5);
  let late = new Map<string, number>();
  const run = { ...stages, internationalActions: (s: GameState): void => {
    const start = new Map(s.countries.map((c) => [c.data.id, c.budget.diplomacy]));
    const from = s.calcLog.entries.length;
    stages.internationalActions(s);
    const points = new Map<string, number>();
    const spenders = new Set<string>();
    for (const e of s.calcLog.entries.slice(from).filter((x) => x.rule === 'diplomacyPayment')) {
      spenders.add(e.subject);
      let sum = 0;
      for (const [k, n] of Object.entries(e.result)) {
        if (!k.startsWith('to.')) continue;
        const key = [e.subject, k.slice(3)].sort().join(' ');
        points.set(key, (points.get(key) ?? 0) + 4000 * n / get(s, k.slice(3)).nationalIncome);
        sum += n;
      }
      assert.equal(sum, e.result.effective);
      const spent = (start.get(e.subject) as number) - get(s, e.subject).budget.diplomacy;
      assert.equal(spent, e.result.effective + e.result.lost);
      near(e.result.effective, spent * get(s, e.subject).budgetEfficiency, 1, `${e.subject} efficiency`);
    }
    assert.equal(spenders.size, s.countries.filter((c) => c.landNeighbours.length + c.seaNeighbours.length > 0 || payment(s, c.data.id)?.turn === s.turn).length);
    for (const [k, p] of points) assert.ok(p <= 40 + 1e-9, `${k}: ${p}`);
  } };
  for (let t = 1; t <= 20; t++) {
    const from = g.ledger.moves.length;
    nextTurn(g, { stages: run });
    const now = new Map<string, number>();
    const tax = new Map<string, number>();
    for (const m of g.ledger.moves.slice(from)) {
      if (m.kind !== 'money' || !m.to.endsWith('.money') || m.to.startsWith('outside.')) continue;
      const to = m.reason === 'taxes' ? tax : now;
      to.set(m.to.split('.')[0], (to.get(m.to.split('.')[0]) ?? 0) + m.amount);
    }
    for (const c of g.countries) assert.equal(c.nationalIncome, (tax.get(c.data.id) ?? 0) + (late.get(c.data.id) ?? 0), `turn ${t} ${c.data.id}`);
    late = now;
  }
});
