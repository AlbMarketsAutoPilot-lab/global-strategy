// The No spying alliance (Phase 11 step 3, sections 21, 22 and 49).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { allianceStage, type AllianceOrder } from '../src/game/alliances.ts';
import { allianceBetween, allianceCounterSpyingBonus, allyOf } from '../src/game/alliance-terms.ts';
import { setSpyingShares, spyingStage, type SpyingOrder } from '../src/game/spying.ts';
import { reportOn } from '../src/game/knowledge.ts';
import { yearlyReport } from '../src/game/report.ts';
import { areNeighbours } from '../src/game/trade.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a}, expected ${b}`);
const payment = (g: GameState, id: string): CalcEntry | undefined => g.calcLog.entries.filter((e) => e.rule === 'spyingPayment' && e.subject === id && e.turn === g.turn).at(-1);
const run = (g: GameState, orders: Record<string, AllianceOrder>): unknown[] => allianceStage(g, (id) => orders[id] ?? null).map((r) => [r.countryId, r.what, r.refusal]);
const propose: AllianceOrder = { propose: [{ with: 'france', type: 'noSpying' }] };

function money(g: GameState, id: string, amount: number): void {
  const c = get(g, id);
  c.budgetEfficiency = 1;
  c.money = c.budget.spying = amount;
}

/** Spain and France at relation 60, each with 1,000 of spying money. */
function ready(s: Settings = settings): GameState {
  const g = newGame(1, s);
  g.relations['france|spain'] = 60;
  for (const id of ['spain', 'france']) money(g, id, 1000);
  return g;
}

test('it stops the missions of both sides in the turn it starts; their money stays in the reserve', () => {
  const g = ready();
  setSpyingShares(g, get(g, 'spain'), { france: 1 });
  setSpyingShares(g, get(g, 'france'), { spain: 2, peru: 1, actions: 1 });
  const before = calcSnapshot(g);
  assert.deepEqual(run(g, { spain: propose }), [['spain', 'propose', ''], ['france', 'accept', '']]);
  assert.deepEqual([get(g, 'spain').spyingShares, get(g, 'france').spyingShares], [{ actions: 1 }, { actions: 0.75, peru: 0.25 }]);
  spyingStage(g);
  assert.deepEqual([payment(g, 'spain'), get(g, 'spain').money], [undefined, 1000], 'nothing goes to counter-spying instead');
  assert.deepEqual([payment(g, 'france')?.result['to.peru'], get(g, 'france').money], [250, 750]);
  assert.deepEqual(g.calcLog.entries.filter((e) => e.rule === 'spyingAttempt').map((e) => e.note), ['success: peru']);
  assert.deepEqual(checkCalcLog(before, g), []);
  const line = yearlyReport(g, 1, 'france').significant.find((l) => l.address === 'france.spyingShares.actions');
  assert.ok(line?.reasons.some((r) => r.rule === 'allianceAnswer'), 'the yearly report explains it');
});

test('a proposal alone stops nothing, and other types of alliance never do', () => {
  const g = ready();
  setSpyingShares(g, get(g, 'spain'), { france: 1 });
  run(g, { spain: propose, france: {} });
  assert.deepEqual([get(g, 'spain').spyingShares, allianceCounterSpyingBonus(g, 'spain')], [{ france: 1 }, 0]);
  assert.ok(setSpyingShares(g, get(g, 'spain'), { france: 2 }).done);
  const h = ready();
  setSpyingShares(h, get(h, 'spain'), { france: 1 });
  run(h, { spain: { propose: [{ with: 'france', type: 'research' }] } });
  spyingStage(h);
  assert.deepEqual([get(h, 'spain').spyingShares, reportOn(h, 'spain', 'france') !== null], [{ france: 1 }, false], 'caught, but tried');
  assert.equal(h.calcLog.entries.filter((e) => e.rule === 'spyingAttempt').length, 1);
  assert.ok(setSpyingShares(h, get(h, 'spain'), { france: 2 }).done);
});

test('orders against the ally are refused in full, with a reason, on both sides; others are allowed', () => {
  const g = ready();
  run(g, { spain: propose });
  for (const [id, ally] of [['spain', 'france'], ['france', 'spain']]) {
    const c = get(g, id);
    const r = setSpyingShares(g, c, { [ally]: 1, peru: 1 });
    assert.deepEqual([r.done, r.reason, c.spyingShares], [false, `they have a No spying alliance: ${ally}`, {}]);
    assert.ok(setSpyingShares(g, c, { portugal: 1, counterSpying: 1 }).done);
  }
});

test('both get 10% more counter-spying, each on its own money, for 10 turns; nobody else does', () => {
  const g = ready();
  get(g, 'spain').research.level.computing = 2;
  const powers: (number | undefined)[] = [];
  for (let t = 1; t <= 11; t++) {
    g.turn = t;
    money(g, 'spain', 1000); money(g, 'france', 500); money(g, 'peru', 1000);
    run(g, t === 1 ? { spain: propose } : {});
    spyingStage(g);
    powers.push(payment(g, 'spain')?.result.counterSpying);
    assert.equal(payment(g, 'spain')?.inputs.allianceBonus, t <= 10 ? 0.1 : undefined);
    near(payment(g, 'france')?.result.counterSpying as number, t <= 10 ? 550 : 500, `France, turn ${t}`);
    assert.equal(payment(g, 'peru')?.result.counterSpying, 1000);
  }
  powers.forEach((p, i) => near(p as number, i < 10 ? 1210 : 1100, `Spain, turn ${i + 1}`));
});

test('after the end nothing restarts by itself, and a new order is possible from the next turn', () => {
  const g = ready();
  setSpyingShares(g, get(g, 'spain'), { france: 1 });
  run(g, { spain: propose });
  g.turn = 2;
  assert.ok(!setSpyingShares(g, get(g, 'spain'), { france: 1 }).done);
  g.relations['france|spain'] = 39;
  run(g, {});
  assert.equal(allianceBetween(g, 'spain', 'france'), null);
  assert.deepEqual(get(g, 'spain').spyingShares, { actions: 1 });
  g.turn = 3;
  assert.ok(setSpyingShares(g, get(g, 'spain'), { france: 1 }).done);
});

test('one per country, and one alliance per pair; an older report stays valid', () => {
  const g = ready();
  g.relations['portugal|spain'] = 60;
  money(g, 'france', 0);
  setSpyingShares(g, get(g, 'spain'), { france: 1 });
  spyingStage(g);
  g.turn = 2;
  run(g, { spain: propose });
  assert.equal(reportOn(g, 'spain', 'france')?.turn, 1);
  assert.deepEqual(run(g, { spain: { propose: [{ with: 'portugal', type: 'noSpying' }, { with: 'france', type: 'trade' }] } }),
    [['spain', 'propose', 'spain already has a noSpying alliance'], ['spain', 'propose', 'they already have a noSpying alliance']]);
});

test('a wrong bonus stops with an error', () => {
  const g = ready({ ...settings, alliances: { ...settings.alliances, counterSpyingBonus: -0.1 } } as unknown as Settings);
  run(g, { spain: propose });
  assert.throws(() => spyingStage(g), /^Error: alliances\.counterSpyingBonus/);
});

test('20 turns with random alliances and spying: no mission between No spying allies, bonus as a formula written here', () => {
  let near50: [string, string][] = [];
  let refused = 0, stopped = 0, bonuses = 0, toOthers = 0;
  const orders: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    spying: (g) => (id) => { // everyone spies on its neighbours, allies included
      const i = g.countries.findIndex((c) => c.data.id === id);
      if ((g.turn + i) % 3 === 0) return null;
      const order: SpyingOrder = { counterSpying: 3 };
      const all = g.countries.filter((c) => areNeighbours(get(g, id), c));
      for (const c of all.slice(g.turn % 2, 4)) order[c.data.id] = 1;
      return order;
    },
    alliances: (g) => {
      near50 = Object.entries(g.relations).filter(([, r]) => r >= 50).map(([k]) => k.split('|') as [string, string]);
      return (id) => {
        const mine = near50.filter(([a]) => a === id);
        if (g.turn % 7 === 0 && allyOf(g, id, 'noSpying') !== null && id < 'm') return { cancel: [allyOf(g, id, 'noSpying') as string] };
        return mine.length === 0 ? null : { propose: mine.map(([, b], i) => ({ with: b, type: (g.turn + i) % 3 === 0 ? 'research' as const : 'noSpying' as const })), accept: near50.filter(([, b]) => b === id).map(([a]) => a) };
      };
    },
  };
  const game = playedGame(testSeed, true, 2, orders);
  const g = game.state;
  const friends: string[] = []; // some neighbours like each other from the start, so that there are many alliances
  g.countries.forEach((c, i) => g.countries.slice(i + 1).forEach((d) => { if (areNeighbours(c, d) && (i + d.data.id.length) % 4 === 0) friends.push([c.data.id, d.data.id].sort().join('|')); }));
  let pairs = new Set<string>();
  for (let t = 1; t <= 20; t++) {
    const at = (id: string): string[] => [...pairs].filter((p) => p.split('|').includes(id));
    for (const p of friends) g.relations[p] = 70;
    game.play();
    const old = pairs;
    pairs = new Set(Object.entries(g.alliances).filter(([, a]) => a.status === 2 && a.type === 'noSpying').map(([k]) => k));
    const entries = g.calcLog.entries.filter((e) => e.turn === t);
    for (const e of entries) {
      if (e.rule === 'spyingShares' && e.result.refused === 1) {
        assert.match(e.note as string, /they have a No spying alliance: /);
        assert.ok([...old].some((p) => p.split('|').includes(e.subject)));
        refused++;
      }
      if (e.rule === 'allianceAnswer' && e.changes.some((c) => c.address.includes('.spyingShares.'))) stopped++;
      if (e.rule === 'spyingAttempt') {
        const target = (e.note as string).split(': ')[1];
        assert.ok(!pairs.has([e.subject, target].sort().join('|')), `turn ${t}: ${e.subject} spies on its ally ${target}`);
        if (allianceBetween(g, e.subject, target)) toOthers++;
      }
      if (e.rule === 'spyingPayment') {
        const allied = at(e.subject).length > 0;
        near(e.result.counterSpying, e.result.counterMoney * (1 + 0.05 * e.inputs.computing) * (1 - e.inputs.tourismShare / 2) * (allied ? 1.1 : 1), `turn ${t} ${e.subject}`);
        if (allied) bonuses++;
      }
    }
    for (const c of g.countries) {
      assert.ok(at(c.data.id).length <= 1);
      const sum = Object.values(c.spyingShares).reduce((a, b) => a + b, 0);
      if (sum !== 0) near(sum, 1, `shares of ${c.data.id}`);
    }
  }
  const seen = `${refused} refused, ${stopped} starts that stopped missions, ${bonuses} bonuses, ${toOthers} missions on other allies`;
  console.log(seen);
  assert.ok(refused > 50 && stopped > 20 && bonuses > 200 && toOthers > 50, seen);
});
