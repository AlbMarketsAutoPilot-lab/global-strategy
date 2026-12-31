// Spying attempts, reports, public and hidden data (Phase 11 step 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { setSpyingShares, spyingStage, type SpyingOrder } from '../src/game/spying.ts';
import { afterCaught, relation, relationsStage } from '../src/game/relations.ts';
import { knownAbout, publicData, reportOn, reportsOf } from '../src/game/knowledge.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { playedGame, shortenLog, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const attempts = (g: GameState): CalcEntry[] => g.calcLog.entries.filter((e) => e.rule === 'spyingAttempt' && e.turn === g.turn);
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a}, expected ${b}`);

/** Gives a country spying money, all paid out in full, and its order. */
function give(g: GameState, id: string, amount: number, order: SpyingOrder): void {
  const c = get(g, id);
  c.budgetEfficiency = 1;
  c.money = c.budget.spying = amount;
  assert.ok(setSpyingShares(g, c, order).done);
}

/** One attempt of Spain on Peru with these amounts of money. */
function attempt(spying: number, counter: number, prepare: (g: GameState) => void = () => {}): GameState {
  const g = newGame(1);
  prepare(g);
  give(g, 'spain', spying, { peru: 1 });
  if (counter > 0) give(g, 'peru', counter, { counterSpying: 1 });
  spyingStage(g);
  return g;
}

test('the example of section 49: 2 million at satellites level 4 against 3 million is caught, and the relation drops by 10', () => {
  const g = attempt(2_000_000, 3_000_000, (x) => { get(x, 'spain').research.level.satellites = 4; });
  const [e, ...others] = attempts(g);
  assert.equal(others.length, 0);
  near(e.inputs['power.peru'], 2_400_000, 'power');
  assert.deepEqual([e.subject, e.inputs['counterSpying.peru'], e.result, e.note], ['spain', 3_000_000, { 'success.peru': 0 }, 'caught: peru']);
  assert.equal(relation(g, 'spain', 'peru'), 0, 'nothing before stage 9');
  const before = calcSnapshot(g);
  relationsStage(g);
  assert.equal(relation(g, 'spain', 'peru'), -10);
  const r = g.calcLog.entries.at(-1) as CalcEntry;
  assert.deepEqual([r.rule, r.inputs, r.result], ['relation', { before: 0, 'caughtSpy.spain': 1 }, { diplomacy: 0, trade: 0, target: 0, caught: -10, relation: -10 }]);
  assert.deepEqual(checkCalcLog(before, g), []);
});

test('equal power is caught, one unit more succeeds, and without counter-spying any power succeeds', () => {
  const won = (g: GameState): number => attempts(g)[0].result['success.peru'];
  assert.deepEqual([won(attempt(500, 500)), won(attempt(501, 500)), won(attempt(499, 500)), won(attempt(1, 0))], [0, 1, 0, 1]);
  const g = newGame(1);
  give(g, 'spain', 10, { peru: 1 });
  give(g, 'peru', 1000, { japan: 1 }); // all on its own spies
  spyingStage(g);
  assert.deepEqual(attempts(g).map((e) => [e.subject, e.note]), [['spain', 'success: peru'], ['peru', 'success: japan']]);
});

test('counter-spying counts in full against every spy, also when the target pays after the spy', () => {
  const g = newGame(1);
  give(g, 'spain', 90, { zimbabwe: 1 }); // before Zimbabwe in the list
  give(g, 'albania', 110, { zimbabwe: 1 });
  give(g, 'peru', 95, { zimbabwe: 1 }); // after it
  give(g, 'zimbabwe', 100, { counterSpying: 1 });
  spyingStage(g);
  assert.deepEqual(attempts(g).map((e) => [e.subject, e.result['success.zimbabwe']]), [['spain', 0], ['albania', 1], ['peru', 0]]);
});

test('a success changes no value and stays secret; only the spy’s yearly report shows it', () => {
  const g = attempt(1000, 500);
  const [e] = attempts(g);
  assert.deepEqual([e.changes, e.moveIds], [[], []]);
  relationsStage(g);
  assert.deepEqual(g.relations, {});
  const [spain, peru, japan] = ['spain', 'peru', 'japan'].map((id) => yearlyReport(g, 1, id));
  assert.deepEqual(spain.spying.reports.map((x) => [x.target, x.turn]), [['peru', 1]]);
  assert.ok(reportText(spain).some((l) => l.startsWith('spy report on peru, year 1: national income 0, money 0, debt 0, happiness 0; department shares: economy 0.4')));
  for (const r of [peru, japan]) assert.deepEqual(r.spying, { reports: [], caughtBy: [], caught: [], stolen: [], stirred: [], unrest: 0 });
  assert.ok(!reportText(peru).some((l) => /spain|spy report/.test(l)), 'the victim sees nothing');
});

test('a caught spy: both sides see it with the name, but not the other’s power; others see nothing', () => {
  const g = attempt(1234, 5678);
  relationsStage(g);
  const [spain, peru, japan] = ['spain', 'peru', 'japan'].map((id) => yearlyReport(g, 1, id));
  assert.deepEqual([spain.spying, peru.spying], [{ reports: [], caughtBy: ['peru'], caught: [], stolen: [], stirred: [], unrest: 0 }, { reports: [], caughtBy: [], caught: ['spain'], stolen: [], stirred: [], unrest: 0 }]);
  assert.ok(reportText(spain).includes('our spies were caught by peru') && reportText(peru).includes('we caught spies of spain'));
  for (const r of [spain, peru]) assert.ok(r.significant.some((l) => l.address === 'world.relations.peru|spain' && l.end === -10));
  assert.ok(!reportText(spain).join().includes('5,678') && !reportText(peru).join().includes('1,234'));
  assert.ok(!reportText(japan).some((l) => /spain|peru/.test(l)));
});

test('the drop comes after the normal step, twice when both are caught, and never goes below −100 or rests just beside 0', () => {
  const after = (start: number, both: boolean): number => {
    const g = newGame(1);
    if (start !== 0) g.relations['peru|spain'] = start;
    give(g, 'spain', 300, { peru: 1, counterSpying: 2 });
    give(g, 'peru', 300, both ? { spain: 1, counterSpying: 2 } : { counterSpying: 1 });
    spyingStage(g);
    relationsStage(g);
    return relation(g, 'spain', 'peru');
  };
  near(after(50, false), 30, '50 × 0.8 − 10');
  near(after(50, true), 20, 'both caught');
  near(after(0, true), -20, 'both caught from 0');
  assert.equal(after(12.55, false), 0, 'closer to 0 than 0.1');
  near(after(-100, true), -100, '−80 − 20');
  assert.equal(afterCaught(-95, 1, settings), -100);
});

test('ten turns later about 1 point of the drop is left', () => {
  const g = attempt(1, 5);
  relationsStage(g);
  for (let i = 0; i < 10; i++) { g.turn++; relationsStage(g); }
  near(relation(g, 'spain', 'peru'), -10 * 0.8 ** 10, 'after 10 turns');
});

test('a sanction and a caught spy count together', () => {
  const g = attempt(1, 5, (x) => { x.sanctions['peru|spain'] = { by: 'peru', target: 'spain', sinceTurn: 1, status: 1 }; });
  relationsStage(g);
  near(relation(g, 'spain', 'peru'), -20, '−50 × 0.2 − 10');
  assert.deepEqual(publicData(g, 'peru').sanctions, ['spain']);
  assert.deepEqual(publicData(g, 'spain').sanctionedBy, ['peru']);
});

test('a report is exact, keeps its year, and is valid in its turn and the next', () => {
  const g = attempt(1000, 500, (x) => {
    const p = get(x, 'peru');
    Object.assign(p, { nationalIncome: 777, happiness: -12.5 });
    Object.assign(p.research.level, { medicine: 3, land: 1 });
  });
  get(g, 'peru').happiness = 40; // later changes do not reach it
  get(g, 'peru').research.level.medicine = 4;
  const r = reportOn(g, 'spain', 'peru');
  assert.ok(r);
  assert.deepEqual([r.target, r.turn, r.nationalIncome, r.money, r.debt, r.happiness], ['peru', 1, 777, 0, 0, -12.5]);
  assert.deepEqual([Object.keys(r.levels).length, r.levels.medicine, r.levels.land, r.levels.robotics], [23, 3, 1, 0]);
  assert.deepEqual(r.departmentShares, get(g, 'peru').departmentShares);
  assert.deepEqual([reportOn(g, 'peru', 'spain'), reportOn(g, 'japan', 'peru')], [null, null]);
  g.turn = 2;
  shortenLog(g, 2);
  assert.deepEqual(reportOn(g, 'spain', 'peru'), r);
  g.turn = 3;
  assert.equal(reportOn(g, 'spain', 'peru'), null);
});

test('a newer report replaces the old one; a caught attempt does not end it', () => {
  const g = attempt(1000, 500);
  g.turn = 2;
  give(g, 'peru', 5000, { counterSpying: 1 });
  give(g, 'spain', 1000, { peru: 1 });
  spyingStage(g);
  assert.equal(reportOn(g, 'spain', 'peru')?.turn, 1);
  const h = attempt(1000, 500);
  h.turn = 2;
  give(h, 'spain', 1000, { peru: 1 });
  spyingStage(h);
  assert.deepEqual([...reportsOf(h, 'spain')].map(([id, r]) => [id, r.turn]), [['peru', 2]]);
});

test('without a report only public data is known; open proposals and loans are hidden; a country knows itself', () => {
  const g = newGame(1);
  g.relations['peru|spain'] = 33;
  g.alliances['france|spain'] = { type: 'research', proposedBy: 'spain', proposedTurn: 1, status: 2, ends: 11, renewal: 0 };
  g.alliances['portugal|spain'] = { type: 'trade', proposedBy: 'spain', proposedTurn: 1, status: 1, ends: 0, renewal: 0 };
  g.agreements['italy|spain'] = { proposedBy: 'spain', proposedTurn: 1, status: 2 };
  g.agreements['peru|spain'] = { proposedBy: 'spain', proposedTurn: 1, status: 1 };
  const c = get(g, 'spain');
  const known = knownAbout(g, 'japan', 'spain');
  assert.equal(known.report, null);
  assert.deepEqual(known.public, { population: c.people.children + c.people.workingAge + c.people.elderly, gdp: c.gdp, system: c.system, taxRate: c.taxRate, bordersClosed: false,
    relations: { peru: 33 }, alliances: [{ with: 'france', type: 'research' }], protector: '', vassals: [], sanctions: [], sanctionedBy: [], tradeAgreements: ['italy'], wars: [], helps: [], embargo: 0, uraniumBan: false, bombings: [], defeatYears: 0, peaces: [], uprisings: [] });
  assert.deepEqual([knownAbout(g, 'spain', 'spain').report?.target, knownAbout(g, 'spain', 'spain').report?.departmentShares], ['spain', c.departmentShares]);
  assert.throws(() => knownAbout(g, 'spain', 'atlantis'), /Unknown country: atlantis/);
});

test('wrong settings stop with an error', () => {
  for (const wrong of [{ caughtPenalty: -1 }, { caughtPenalty: 101 }, { reportTurns: 2 }, { reportTurns: 0.5 }]) {
    const g = newGame(1, { ...settings, spying: { ...settings.spying, ...wrong } } as unknown as Settings);
    assert.throws(() => spyingStage(g), /^Error: spying\.(caughtPenalty|reportTurns)/);
  }
});

test('20 turns with random spying: attempts, relations and reports match formulas written here', () => {
  const orders: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    spying: (g) => (id) => {
      const i = g.countries.findIndex((c) => c.data.id === id);
      if ((g.turn + i) % 4 !== 0) return null;
      const order: SpyingOrder = { counterSpying: i % 3 };
      for (const n of [1, 2, 3]) order[g.countries[(i + n * n * g.turn + 1) % 140].data.id] = n;
      if (i % 10 < 4) Object.assign(order, { counterSpying: 40, [g.countries[i ^ 1].data.id]: 0.5 }); // neighbours in the list try each other
      delete order[id];
      return order;
    },
  };
  const game = playedGame(testSeed, true, 2, orders);
  const g = game.state;
  let won = 0, caught = 0, both = 0;
  for (let t = 1; t <= 20; t++) {
    const before = { ...g.relations };
    game.play();
    const entries = g.calcLog.entries.filter((e) => e.turn === t);
    const power = new Map<string, number>();
    const counter = new Map<string, number>();
    for (const e of entries) {
      if (e.rule !== 'spyingPayment') continue;
      counter.set(e.subject, e.result.counterMoney * (1 + 0.05 * e.inputs.computing) * (1 - e.inputs.tourismShare / 2));
      for (const [k, n] of Object.entries(e.result)) if (k.startsWith('to.')) power.set(`${e.subject}>${k.slice(3)}`, n * (1 + 0.05 * e.inputs.satellites));
    }
    const drops = new Map<string, number>();
    const tried = entries.filter((e) => e.rule === 'spyingAttempt');
    assert.equal(tried.length, power.size, 'one attempt per spy and target');
    for (const [who, p] of power) {
      const [spy, target] = who.split('>');
      const e = tried.find((x) => x.subject === spy && `success.${target}` in x.result) as CalcEntry;
      const success = p > (counter.get(target) ?? 0) * (1 + 1e-12);
      assert.equal(e.result[`success.${target}`], success ? 1 : 0, `turn ${t} ${who}`);
      const c = get(g, target);
      const report = reportOn(g, spy, target);
      if (success) {
        won++;
        assert.ok(report?.turn === t && report.nationalIncome === c.nationalIncome && report.debt === c.debt);
        for (const [k, n] of Object.entries(report.levels)) assert.equal(n, c.research.level[k as keyof typeof c.research.level] ?? 0, k);
      } else {
        caught++;
        assert.ok(report === null || report.turn === t - 1);
        const pair = [spy, target].sort().join('|');
        if (drops.has(pair)) both++;
        drops.set(pair, (drops.get(pair) ?? 0) + 10);
      }
    }
    for (const pair of new Set([...Object.keys(before), ...Object.keys(g.relations), ...drops.keys()])) {
      const e = entries.find((x) => x.rule === 'relation' && x.changes[0]?.address === `world.relations.${pair}`);
      const step = (before[pair] ?? 0) + 0.2 * ((e?.result.target ?? 0) - (before[pair] ?? 0));
      const expected = Math.max(-100, (Math.abs(step) < 0.1 ? 0 : step) - (drops.get(pair) ?? 0));
      near(g.relations[pair] ?? 0, Math.abs(expected) < 0.1 ? 0 : expected, `turn ${t} ${pair}`);
      assert.equal(e?.result.caught ?? 0, 0 - (drops.get(pair) ?? 0), `turn ${t} ${pair}`);
    }
  }
  assert.ok(won > 300 && caught > 300 && both > 0, `${won} reports, ${caught} caught, ${both} pairs both caught`);
  console.log(`${won} reports, ${caught} caught, ${both} pairs both caught`);
});
