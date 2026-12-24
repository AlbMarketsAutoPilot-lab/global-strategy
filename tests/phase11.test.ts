// Acceptance check of Phase 11 (intelligence, section 49; owner, 23 December 2026): effectiveness depends only on developed capability.
// Single rules: spying, spying-attempts, no-spying, spy-actions and spy-actions-game.test.ts.
// One game of 20 turns with the test plan, played twice. Beside the plan: six systems and different taxes; random splits of the spying money,
// thefts and unrest; No spying, Research and Trade alliances that start and end; sanctions; some countries never give an order, and
// some give impossible ones. A model written here follows it. It takes money, levels, efficiency and tourism from the countries
// themselves, never from the inputs or powers in the log, and says before the stage what every order must do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playedGame, testSeed, type PlayedGame, type TestOrders } from '../src/dev/planned-turn.ts';
import type { AllianceType } from '../src/game/alliance-terms.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry, type CalcSnapshot } from '../src/game/calclog.ts';
import { knownAbout, reportsOf, type SpyReport } from '../src/game/knowledge.ts';
import { snapshot, totalsByKind, type Snapshot } from '../src/game/ledger.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import type { SpyActionOrder } from '../src/game/spy-actions.ts';
import { spyingStage, type SpyingOrder } from '../src/game/spying.ts';
import type { GameState } from '../src/game/state.ts';
import { departmentKeys, subBranchKeys, systemKeys, type CountryState, type SubBranchKey } from '../src/game/world-turn1.ts';
import { world } from './loans-game.ts';

const TURNS = 20;
/** The sub-branches that the thieves of this game order; the military ones are in military-science.test.ts. */
const open = subBranchKeys.filter((k) => !['land', 'sea', 'air', 'space'].includes(k));
const pairOf = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a}, expected ${b}`);
/** Down to whole units; only the error of a decimal number itself is forgiven. */
const down = (x: number): number => Math.floor(x + Math.max(1e-9, x * 8.8e-16));
/** Prices of actions: up to whole units, but a rest below a billionth of the amount does not count (roundUp in use.ts). */
const price = (x: number): number => (x - down(x) <= 1e-9 * Math.max(1, x) ? down(x) : down(x) + 1);
const neighbours = (c: CountryState): string[] => [...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id);
/** The log of one turn, read from the end, because the whole log is kept. */
function entriesOf(g: GameState, t: number): CalcEntry[] {
  const { entries } = g.calcLog;
  let from = entries.length;
  while (from > 0 && entries[from - 1].turn >= t) from--;
  return entries.slice(from).filter((e) => e.turn === t);
}
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
/** A number from 0 to 1 that depends only on turn, country and k, so it does not matter who asks first. */
function dice(t: number, i: number, k: number): number {
  let h = Math.imul(t + 11, 374761393) ^ Math.imul(i + 7, 668265263) ^ Math.imul(k + 3, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** What the model knows of a country just before the spies are paid. */
interface Before { money: number; budget: number; efficiency: number; income: number; people: number; perWorker: number; levels: Partial<Record<SubBranchKey, number>>; report: Omit<SpyReport, 'target' | 'turn'> }
interface Run {
  game: PlayedGame;
  start: { ledger: Snapshot; calc: CalcSnapshot };
  stats: Record<string, number>;
  reasons: Set<string>;
  refusedIds: { id: number; turn: number; country: string; reason: string }[];
}

function mixedGame(check: boolean): Run {
  const stats: Record<string, number> = {};
  const count = (k: string, n = 1): void => { stats[k] = (stats[k] ?? 0) + n; };
  const reasons = new Set<string>();
  const refusedIds: Run['refusedIds'] = [];
  const ids: string[] = [];
  const place = (id: string): number => ids.indexOf(id);
  const silent = (i: number): boolean => i % 6 === 1;
  const wrong = (i: number): boolean => i % 10 === 3;
  const country = (g: GameState, id: string): CountryState => g.countries[place(id)];

  // Random orders.
  const target = (g: GameState, i: number, k: number): string => {
    const close = neighbours(g.countries[i]);
    const x = dice(g.turn, i, k + 50);
    return k % 2 === 0 && close.length > 0 ? close[Math.floor(x * close.length)] : ids[Math.floor(x * 140)];
  };
  function splitOrder(g: GameState, id: string): SpyingOrder | null {
    const i = place(id);
    const t = g.turn;
    if (silent(i)) return null;
    if (wrong(i) && t % 4 !== 0) {
      const other = ids[(i + 1) % 140];
      return [{ [id]: 1 }, { [other]: 1, atlantis: 1 }, { counterSpying: 1, [other]: -1 }, { actions: NaN }, { counterSpying: 1e308, actions: 1e308 }, { counterSpying: 0 }, {}][(t + i) % 7];
    }
    if ((t + i) % 3 !== 0 && t !== 1) return null;
    const order: SpyingOrder = { counterSpying: Math.floor(4 * dice(t, i, 1)), actions: Math.floor(6 * dice(t, i, 2)) };
    for (let k = 0; k < 1 + 4 * dice(t, i, 3); k++) order[target(g, i, k)] = 0.25 + 2 * dice(t, i, 10 + k);
    delete order[id];
    if (Object.keys(order).length === 2) order.counterSpying = 1;
    return order;
  }
  function actionOrder(g: GameState, id: string): SpyActionOrder | null {
    const i = place(id);
    const t = g.turn;
    if (silent(i) || i % 7 === 5) return null;
    const spied = Object.keys(country(g, id).spyingShares).filter((k) => k !== 'actions' && k !== 'counterSpying');
    const steal: SpyActionOrder['steal'] = i % 3 === 0 ? [] : spied.flatMap((from) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ from, subBranch: open[Math.floor(dice(t, i, 60 + k) * open.length)] })));
    const unrest: Record<string, number> = i % 3 === 1 ? {} : Object.fromEntries(spied.map((k, n) => [k, 0.1 + 9.9 * dice(t, i, 30 + n)]));
    if (wrong(i)) {
      steal.push({ from: id, subBranch: 'robotics' }, { from: 'atlantis', subBranch: 'robotics' });
      if (spied.length > 0) steal.push({ from: spied[0], subBranch: 'alchemy' as SubBranchKey }, { from: spied[0], subBranch: 'space' });
      steal.push({ from: ids[(i + t) % 140], subBranch: 'medicine' });
      Object.assign(unrest, { [id]: 5, atlantis: 5, [ids[(i + 2) % 140]]: 0, [ids[(i + 4) % 140]]: 10.5, [ids[(i + 5) % 140]]: NaN, [ids[(i + t) % 140]]: 3 });
    }
    return { steal, unrest };
  }

  // The model.
  const shares = new Map<string, Record<string, number>>();
  const tourism = new Map<string, number>(); // last turn's share of GDP
  const thefts = new Map<string, number>();
  const reports = new Map<string, SpyReport>(); // spy>target
  const allies = (g: GameState, a: string, b: string): AllianceType | null => { const x = g.alliances[pairOf(a, b)]; return x?.status === 2 ? x.type : null; };
  let before = new Map<string, Before>();
  let after = new Map<string, { money: number; levels: Partial<Record<SubBranchKey, number>> }>();
  let expected: string[] = [];
  let splits: string[] = [];
  let hadNoSpying = new Set<string>();
  let caught = new Map<string, string[]>(); // pair → spies
  let unrestOn = new Map<string, number>();
  let done: { stolen: { spy: string; from: string; subBranch: SubBranchKey; level: number }[]; stirred: { spy: string; target: string; points: number }[] } = { stolen: [], stirred: [] };
  let tried: { spy: string; target: string; success: boolean }[] = [];
  const noSpying = (g: GameState): Set<string> => new Set(Object.entries(g.alliances).filter(([, a]) => a.status === 2 && a.type === 'noSpying').map(([k]) => k));

  function modelSplit(g: GameState, id: string, order: SpyingOrder): void {
    let reason = '';
    let total = 0;
    for (const [k, v] of Object.entries(order)) {
      const use = k === 'counterSpying' || k === 'actions';
      if (k === id) reason = 'a country cannot spy on itself';
      else if (!use && place(k) < 0) reason = `unknown country: ${k}`;
      else if (!use && allies(g, id, k) === 'noSpying') reason = `they have a No spying alliance: ${k}`;
      else if (!(v >= 0 && v < Infinity)) reason = `the weight of ${k} must be 0 or more: ${v}`;
      if (reason !== '') break;
      total += v;
    }
    if (reason === '' && total === Infinity) reason = 'the weights are too large';
    if (reason === '' && total === 0) reason = 'the order gives nothing any weight';
    if (reason === '') shares.set(id, Object.fromEntries(Object.entries(order).filter(([, v]) => v > 0).map(([k, v]) => [k, v / total])));
    splits.push(`${id}: ${reason}`);
  }

  /** After the alliances, before the spies: a new No spying alliance stops the missions of both; then a picture of every country. */
  function picture(g: GameState): void {
    for (const pair of noSpying(g)) {
      const [a, b] = pair.split('|');
      for (const [x, y] of [[a, b], [b, a]]) {
        const s = shares.get(x) ?? {};
        if ((s[y] ?? 0) === 0) continue;
        assert.ok(!hadNoSpying.has(pair), `${x} still spied on its ally ${y}`);
        s.actions = (s.actions ?? 0) + s[y];
        delete s[y];
        count('missions stopped');
      }
    }
    before = new Map(g.countries.map((c) => [c.data.id, { money: c.money, budget: c.budget.spying, efficiency: c.budgetEfficiency, income: c.nationalIncome, people: people(c),
      perWorker: c.gdp / (c.workers.unskilled + c.workers.skilled + c.workers.expert), levels: { ...c.research.level },
      report: { nationalIncome: c.nationalIncome, money: c.money, debt: c.debt, happiness: c.happiness, departmentShares: { ...c.departmentShares },
        levels: Object.fromEntries(subBranchKeys.map((k) => [k, c.research.level[k] ?? 0])) as Record<SubBranchKey, number>,
        forces: { ...c.forces }, soldiers: c.jobs.unskilled.military + c.jobs.skilled.military + c.jobs.expert.military, satellites: c.milSatellites, warPlan: null, attack: {} } }]));
  }

  /** The attempts and the actions of the whole world, worked out before the actions happen. */
  function follow(g: GameState, orders: Map<string, SpyActionOrder>): void {
    const t = g.turn;
    const now = new Map<string, { counter: number; kept: number; left: number; powers: Map<string, number>; money: number }>();
    for (const [id, b] of before) {
      const s = shares.get(id) ?? { counterSpying: 1 };
      const has = (k: string): number => down(b.budget * (s[k] ?? 0) * b.efficiency);
      const kept = down(b.budget * (s.actions ?? 0));
      const spies = Object.keys(s).filter((k) => k !== 'counterSpying' && k !== 'actions' && has(k) > 0);
      const effective = has('counterSpying') + spies.reduce((n, k) => n + has(k), 0);
      const paid = effective === 0 ? 0 : Math.min(b.budget - kept, Math.ceil(effective / b.efficiency));
      const guarded = [...noSpying(g)].some((p) => p.split('|').includes(id));
      if (guarded && has('counterSpying') > 0) count('alliance bonus');
      if ((tourism.get(id) ?? 0) > 0) count('tourism counts');
      if (b.efficiency < 1) count('efficiency below 100%');
      now.set(id, { counter: has('counterSpying') * (1 + 0.05 * (b.levels.computing ?? 0)) * (1 - (tourism.get(id) ?? 0) / 2) * (guarded ? 1.1 : 1),
        kept, left: effective === 0 ? 0 : kept, powers: new Map(spies.map((k) => [k, has(k) * (1 + 0.05 * (b.levels.satellites ?? 0))])), money: b.money - paid });
      assert.equal(country(g, id).money, b.money - paid, `turn ${t}: money of ${id} after paying its spies`);
    }
    tried = [];
    caught = new Map();
    const won = new Set<string>();
    for (const [spy, x] of now) for (const [k, power] of x.powers) {
      const success = power > (now.get(k) as { counter: number }).counter;
      tried.push({ spy, target: k, success });
      if (success) { won.add(`${spy}>${k}`); reports.set(`${spy}>${k}`, { target: k, turn: t, ...(before.get(k) as Before).report, money: (now.get(k) as { money: number }).money }); count('successes'); } else {
        caught.set(pairOf(spy, k), [...(caught.get(pairOf(spy, k)) ?? []), spy]);
        count('caught');
      }
      if (allies(g, spy, k) !== null) count('spied on another ally');
      if (g.sanctions[`${spy}|${k}`] !== undefined || g.sanctions[`${k}|${spy}`] !== undefined) count('spied across a sanction');
    }
    const log = entriesOf(g, t);
    const logged = log.filter((e) => e.rule === 'spyingAttempt').map((e) => `${e.subject} ${e.note}`);
    assert.deepEqual(logged.sort(), tried.map((a) => `${a.spy} ${a.success ? 'success' : 'caught'}: ${a.target}`).sort(), `turn ${t}: attempts`);
    for (const e of log) {
      if (e.rule !== 'spyingPayment') continue;
      const x = now.get(e.subject) as { counter: number; powers: Map<string, number> };
      near(e.result.counterSpying, x.counter, `turn ${t}: counter-spying of ${e.subject}`);
      for (const [k, p] of x.powers) near(e.result[`power.${k}`], p, `turn ${t}: ${e.subject} on ${k}`);
    }

    // Actions: thefts first, then unrest.
    expected = [];
    done = { stolen: [], stirred: [] };
    unrestOn = new Map();
    after = new Map([...before].map(([id, b]) => [id, { money: (now.get(id) as { money: number }).money, levels: { ...b.levels } }]));
    const plans: { id: string; left: number; money: Map<string, number> }[] = [];
    for (const [id, order] of orders) {
      const b = before.get(id) as Before;
      const own = after.get(id) as { money: number; levels: Partial<Record<SubBranchKey, number>> };
      let left = (now.get(id) as { left: number }).left;
      let stolen = 0;
      for (const { from, subBranch: k } of order.steal ?? []) {
        const level = (own.levels[k] ?? 0) + 1;
        const effective = price((0.5 * 500 * 1.3 ** (level - 1) * b.people * b.perWorker) / 500_000);
        const paid = price(effective / b.efficiency);
        const last = thefts.get(`${id}>${from}`);
        const reason = from === id ? 'a country cannot act against itself' : place(from) < 0 ? `unknown country: ${from}`
          : !(subBranchKeys as readonly string[]).includes(k) ? `unknown sub-branch: ${k}`
          : !won.has(`${id}>${from}`) ? `no successful spying on ${from} this turn` : stolen > 0 ? 'at most 1 stolen level(s) a turn'
          : last !== undefined && t < last + 5 ? `already stolen from ${from} on turn ${last}, possible again on turn ${last + 5}`
          : ((before.get(from) as Before).levels[k] ?? 0) < level ? `${from} is not ahead in ${k}`
          : paid > left ? `it costs ${paid}, but only ${left} is left for actions` : '';
        expected.push(`${id} steal ${from}: ${reason}`);
        if (reason !== '') continue;
        left -= paid;
        own.money -= paid;
        own.levels[k] = level;
        thefts.set(`${id}>${from}`, t);
        done.stolen.push({ spy: id, from, subBranch: k, level });
        stolen++;
        count('stolen');
      }
      const money = new Map<string, number>();
      for (const [k, points] of Object.entries(order.unrest ?? {})) {
        const reason = k === id ? 'a country cannot act against itself' : place(k) < 0 ? `unknown country: ${k}` : !(points > 0 && points <= 10) ? `the points must be above 0 and at most 10: ${points}`
          : !won.has(`${id}>${k}`) ? `no successful spying on ${k} this turn` : left === 0 ? 'no money is left for actions' : '';
        expected.push(`${id} unrest ${k}: ${reason}`);
        if (reason === '') money.set(k, down((points * (before.get(k) as Before).income) / 1000));
      }
      const all = [...money.values()].reduce((x, y) => x + y, 0);
      const has = down(left * b.efficiency);
      if (all > has) { for (const [k, n] of money) money.set(k, down((n * has) / all)); count('unrest cut for money'); }
      plans.push({ id, left, money });
    }
    const points = (k: string, n: number): number => (1000 * n) / (before.get(k) as Before).income;
    const wanted = new Map<string, number>();
    for (const p of plans) for (const [k, n] of p.money) wanted.set(k, (wanted.get(k) ?? 0) + points(k, n));
    for (const { id, left, money } of plans) {
      let effective = 0;
      for (const [k, n] of money) {
        const all = wanted.get(k) as number;
        const spent = all > 10 ? down((n * 10) / all) : n;
        if (all > 10) count('unrest cut at 10 points');
        effective += spent;
        unrestOn.set(k, (unrestOn.get(k) ?? 0) + points(k, spent));
        if (spent > 0) { done.stirred.push({ spy: id, target: k, points: points(k, spent) }); count('unrest'); }
      }
      (after.get(id) as { money: number }).money -= Math.min(left, price(effective / (before.get(id) as Before).efficiency));
    }
    for (const n of unrestOn.values()) assert.ok(n <= 10 + 1e-9);
  }

  /** Reports: exactly those of this turn and the last, the newest on each target. */
  function checkReports(g: GameState): void {
    const t = g.turn;
    const valid = new Map<string, Map<string, SpyReport>>(ids.map((id) => [id, new Map()]));
    for (const [key, r] of reports) if (r.turn >= t - 1) { const [spy, on] = key.split('>'); (valid.get(spy) as Map<string, SpyReport>).set(on, r); if (r.turn < t) count('reports of last year'); }
    for (const id of ids) {
      const has = reportsOf(g, id);
      const should = valid.get(id) as Map<string, SpyReport>;
      assert.deepEqual([...has.keys()].sort(), [...should.keys()].sort(), `turn ${t}: reports of ${id}`);
      for (const [k, r] of should) assert.deepEqual(has.get(k), r, `turn ${t}: report of ${id} on ${k}`);
    }
  }

  let given = new Map<string, SpyActionOrder>();
  const orders: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    rules: (g) => (id) => (g.turn === 1 ? { taxRate: 0.12 + 0.16 * dice(1, place(id), 5) } : {}),
    science: (g) => (id) => {
      const i = place(id);
      return g.turn !== 2 || silent(i) || i % 2 === 0 ? null : { [['satellites', 'computing', 'robotics', 'medicine', 'services'][i % 5]]: 3, satellites: 1, computing: 1 };
    },
    spying: (g) => {
      splits = [];
      hadNoSpying = noSpying(g);
      return (id) => {
        const order = splitOrder(g, id);
        if (check && order !== null) modelSplit(g, id, order);
        return order;
      };
    },
    sanctions: (g) => {
      // Some neighbours become friends at once, so that there are alliances from turn 2; the change is logged like any other.
      if (g.turn % 5 === 2) g.countries.forEach((c, i) => neighbours(c).forEach((b, n) => {
        if (c.data.id < b && (i + n) % 3 === 0) calculate(g, { rule: 'testRelation', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address: `world.relations.${c.data.id}|${b}`, value: 65 }] });
      }));
      return (id) => {
        const i = place(id);
        if (i % 5 !== 4) return null;
        const at = Object.keys(country(g, id).spyingShares).filter((k) => k !== 'counterSpying' && k !== 'actions').at(-1) ?? ids[(i + g.turn) % 140];
        return g.turn % 4 === 1 && at !== id ? { impose: [at] } : g.turn % 4 === 3 ? { lift: Object.values(g.sanctions).filter((x) => x.by === id).map((x) => x.target) } : null;
      };
    },
    alliances: (g) => (id) => {
      const i = place(id);
      if (silent(i)) return null;
      const good = neighbours(country(g, id)).filter((b) => (g.relations[pairOf(id, b)] ?? 0) >= 50 && g.alliances[pairOf(id, b)] === undefined);
      const mine = Object.keys(g.alliances).filter((k) => k.split('|').includes(id));
      return { propose: good.filter((b) => id < b).map((b, n) => ({ with: b, type: (['noSpying', 'noSpying', 'research', 'trade'] as const)[(i + n) % 4] })),
        accept: good.filter((b) => b < id), cancel: dice(g.turn, i, 7) < 0.08 ? mine.slice(0, 1).map((k) => k.split('|').find((x) => x !== id) as string) : [] };
    },
    afterAlliances: (g) => { if (check) picture(g); },
    spyActions: (g) => {
      given = new Map(ids.flatMap((id) => { const o = actionOrder(g, id); return o === null ? [] : [[id, o] as [string, SpyActionOrder]]; }));
      if (check) follow(g, given);
      return (id) => given.get(id) ?? null;
    },
    afterSpyActions: (g, results) => {
      if (!check) return;
      assert.deepEqual(results.map((r) => `${r.countryId} ${r.what} ${r.target}: ${r.reason}`).sort(), expected.sort(), `turn ${g.turn}: actions`);
      for (const r of results) if (!r.done) { reasons.add(kind(r.reason)); refusedIds.push({ id: r.calcId, turn: g.turn, country: r.countryId, reason: r.reason }); }
      checkReports(g);
      for (const c of g.countries) {
        const x = after.get(c.data.id) as { money: number; levels: Partial<Record<SubBranchKey, number>> };
        assert.equal(c.money, x.money, `turn ${g.turn}: money of ${c.data.id} after the actions`);
        assert.deepEqual(c.research.level, x.levels, `turn ${g.turn}: levels of ${c.data.id}`);
      }
    },
  };
  const kind = (reason: string): string => reason.replace(/\d[\d.]*|NaN/g, '#').replace(/(spying on|stolen from) \S+/, '$1 X').replace(/^\S+ is not ahead in \S+/, 'X is not ahead in Y').replace(/alliance: .*/, 'alliance: X').replace(/weight of \S+/, 'weight of X');

  const game = playedGame(testSeed, true, null, orders);
  const g = game.state;
  ids.push(...g.countries.map((c) => c.data.id));
  g.countries.forEach((c, i) => { c.system = systemKeys[i % systemKeys.length]; });
  const start = { ledger: snapshot(g), calc: calcSnapshot(g) };

  function checkYear(): void {
    const t = g.turn - 1; // the turn just played
    const entries = entriesOf(g, t);
    // Orders for the split, each as the model said, and the shares that stand.
    const split = entries.filter((e) => e.rule === 'spyingShares');
    assert.deepEqual(split.map((e) => `${e.subject}: ${e.result.refused === 1 ? 'refused' : ''}`), splits.map((x) => x.replace(/: .+/, ': refused')), `turn ${t}: splits`);
    split.forEach((e, n) => {
      const reason = splits[n].slice(e.subject.length + 2);
      if (reason === '') return;
      reasons.add(kind(reason));
      refusedIds.push({ id: e.id, turn: t, country: e.subject, reason });
    });
    for (const c of g.countries) {
      const s = shares.get(c.data.id) ?? {};
      for (const k of new Set([...Object.keys(s), ...Object.keys(c.spyingShares)])) near(c.spyingShares[k] ?? 0, s[k] ?? 0, `turn ${t}: share of ${c.data.id} for ${k}`);
      for (const [from, turn] of Object.entries(c.thefts)) assert.equal(turn, thefts.get(`${c.data.id}>${from}`));
    }
    // Relations: the normal step, then 10 for every caught spy; nothing for a success.
    const targets = new Map<string, CalcEntry>();
    for (const e of entries) if (e.rule === 'relation') targets.set((e.note as string).replace(' and ', '|'), e);
    for (const pair of new Set([...relations.keys(), ...targets.keys(), ...caught.keys(), ...Object.keys(g.relations)])) {
      const e = targets.get(pair);
      const [a, b] = pair.split('|');
      const barred = g.sanctions[`${a}|${b}`] !== undefined || g.sanctions[`${b}|${a}`] !== undefined;
      const aim = e === undefined ? 0 : e.result.diplomacy + e.result.trade - (barred ? 50 : 0);
      const old = relations.get(pair) ?? 0;
      const small = (x: number): number => (Math.abs(x) < 0.1 ? 0 : x);
      const spies = caught.get(pair) ?? [];
      near(g.relations[pair] ?? 0, small(Math.max(-100, small(old + 0.2 * (aim - old)) - 10 * spies.length)), `turn ${t}: relation ${pair}`);
      if (spies.length === 2) count('both caught');
      if (spies.length > 0 && barred) count('caught across a sanction');
    }
    // Unrest in this year's happiness only.
    for (const e of entries) {
      if (e.rule !== 'happiness') continue;
      const lost = unrestOn.get(e.subject) ?? 0;
      near(e.inputs.foreignAgents ?? 0, lost, `turn ${t}: unrest in ${e.subject}`);
      near(country(g, e.subject).happiness, Math.max(-100, (e.inputs.foodShortage >= 0.01 ? Math.min(0, e.result.uncapped) : e.result.uncapped) - lost), `turn ${t}: happiness of ${e.subject}`);
    }
    checkReports(g);
    // The yearly report of every country says what its own spies did and whom it caught, and never who succeeded against it.
    if (t % 5 !== 0) return;
    for (const id of ids) {
      const r = yearlyReport(g, t, id);
      assert.deepEqual(r.spying.reports.map((x) => x.target).sort(), tried.filter((x) => x.spy === id && x.success).map((x) => x.target).sort());
      assert.deepEqual([...r.spying.caughtBy].sort(), tried.filter((x) => x.spy === id && !x.success).map((x) => x.target).sort());
      assert.deepEqual([...r.spying.caught].sort(), tried.filter((x) => x.target === id && !x.success).map((x) => x.spy).sort());
      assert.deepEqual(r.spying.stolen, done.stolen.filter((x) => x.spy === id).map(({ from, subBranch, level }) => ({ from, subBranch, level })));
      assert.deepEqual(r.spying.stirred.map((x) => x.target).sort(), done.stirred.filter((x) => x.spy === id).map((x) => x.target).sort());
      near(r.spying.unrest, unrestOn.get(id) ?? 0, `unrest in the report of ${id}`);
      if (tried.some((x) => x.spy === id)) continue;
      const text = reportText(r).filter((line) => /spy|spies|agents|stole/.test(line) && !line.startsWith('we caught spies of'));
      for (const x of tried) if (x.target === id && x.success) { assert.ok(!text.join('\n').includes(x.spy), `${id} learns of ${x.spy}`); count('secret successes checked'); }
    }
  }

  let relations = new Map<string, number>();
  const inner = orders.sanctions as NonNullable<TestOrders['sanctions']>;
  orders.sanctions = (s) => { const f = inner(s); relations = new Map(Object.entries(s.relations)); return f; }; // R before stage 9, friends included
  return {
    start, stats, reasons, refusedIds,
    game: { state: g, play: () => {
      game.play();
      if (check) checkYear();
      for (const c of g.countries) tourism.set(c.data.id, c.gdp > 0 ? c.output.tourism / c.gdp : 0);
    } },
  };
}

const mixed = mixedGame(true);
const again = mixedGame(false);

test('the mixed game: every power, attempt, relation, report, theft, unrest and payment is what the model said', (t) => {
  for (let turn = 1; turn <= TURNS; turn++) mixed.game.play();
  t.diagnostic(`turn ${TURNS}: GDP and reserve ${world(mixed.game.state).join(' / ')}; ${JSON.stringify(mixed.stats)}`);
  const least: Record<string, number> = { successes: 1000, caught: 1000, 'both caught': 10, stolen: 30, unrest: 300, 'unrest cut for money': 50, 'unrest cut at 10 points': 20, 'missions stopped': 5, 'alliance bonus': 100, 'tourism counts': 100,
    'efficiency below 100%': 100, 'spied on another ally': 5, 'spied across a sanction': 5, 'caught across a sanction': 3, 'reports of last year': 100, 'secret successes checked': 20 };
  for (const [k, n] of Object.entries(least)) assert.ok((mixed.stats[k] ?? 0) >= n, `${k}: ${mixed.stats[k] ?? 0}`);
});

test('the game played twice with one seed is identical, both logs included', () => {
  for (let turn = 1; turn <= TURNS; turn++) again.game.play();
  const [g, h] = [mixed.game.state, again.game.state];
  assert.ok(JSON.stringify({ ...h, ledger: 0, calcLog: 0 }) === JSON.stringify({ ...g, ledger: 0, calcLog: 0 }));
  assert.ok(JSON.stringify(h.ledger) === JSON.stringify(g.ledger));
  assert.equal(h.calcLog.entries.length, g.calcLog.entries.length);
  for (let i = 0; i < g.calcLog.entries.length; i++) if (JSON.stringify(h.calcLog.entries[i]) !== JSON.stringify(g.calcLog.entries[i])) assert.fail(`calculation ${i} differs`);
});

test('impossible orders are refused with a logged reason and change nothing', (t) => {
  const entries = new Map(mixed.game.state.calcLog.entries.map((e) => [e.id, e]));
  for (const { id, turn, country, reason } of mixed.refusedIds) {
    const e = entries.get(id);
    assert.ok(e !== undefined && e.turn === turn && e.subject === country && e.result.refused === 1, reason);
    assert.ok(e.note?.startsWith('refused: ') && e.note.endsWith(reason), `${e.note}, expected ${reason}`);
    assert.deepEqual([e.moveIds.length, e.changes.length], [0, 0], reason);
  }
  t.diagnostic(`${mixed.refusedIds.length} refused, ${mixed.reasons.size} kinds: ${[...mixed.reasons].sort().join('; ')}`);
  assert.ok(mixed.reasons.size >= 16, `${mixed.reasons.size} kinds`);
});

test('totals balance and every change is logged', () => {
  assert.deepEqual(totalsByKind(snapshot(mixed.game.state)), totalsByKind(mixed.start.ledger));
  assert.deepEqual(checkCalcLog(mixed.start.calc, mixed.game.state), []);
});

test('without a report only public data is known, and it holds nothing secret', () => {
  const g = mixed.game.state;
  let hidden = 0;
  for (const viewer of g.countries.slice(0, 20)) for (const c of g.countries) {
    const known = knownAbout(g, viewer.data.id, c.data.id);
    assert.deepEqual(Object.keys(known.public).sort(), ['alliances', 'bordersClosed', 'gdp', 'peaces', 'population', 'relations', 'sanctionedBy', 'sanctions', 'system', 'taxRate', 'tradeAgreements', 'wars']);
    if (viewer !== c && !reportsOf(g, viewer.data.id).has(c.data.id)) { assert.equal(known.report, null); hidden++; }
  }
  assert.ok(hidden > 1000);
});

// Only developed capability counts: the next turn's spying, repeated with one thing changed at a time.
interface Outcome { powers: Record<string, number>; counters: Record<string, number>; won: Record<string, number> }

/** The position after the mixed game, ready for the spying of the next turn: every country has 1% of its income for it and spies on five others. */
function ready(): GameState {
  const { state } = mixed.game;
  const g = structuredClone({ ...state, ledger: { ...state.ledger, moves: [] }, calcLog: { ...state.calcLog, entries: state.calcLog.entries.filter((e) => e.turn === state.turn - 1) } });
  g.alliances = {};
  g.sanctions = {};
  g.countries.forEach((c, i) => {
    c.budget.spying = Math.floor(c.nationalIncome * 0.01);
    c.budgetEfficiency = 0.9;
    c.research.level = { ...c.research.level, satellites: i % 5, computing: (i * 3) % 7 };
    c.spyingShares = { counterSpying: 0.5, ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [g.countries[(i + n * 9) % 140].data.id, 0.1])) };
  });
  return g;
}

function outcome(g: GameState): Outcome {
  const out: Outcome = { powers: {}, counters: {}, won: {} };
  spyingStage(g);
  for (const e of g.calcLog.entries) {
    if (e.turn !== g.turn) continue;
    for (const [k, n] of Object.entries(e.result)) {
      if (e.rule === 'spyingPayment' && k.startsWith('power.')) out.powers[`${e.subject}>${k.slice(6)}`] = n;
      if (e.rule === 'spyingPayment' && k === 'counterSpying') out.counters[e.subject] = n;
      if (e.rule === 'spyingAttempt' && k.startsWith('success.')) out.won[`${e.subject}>${k.slice(8)}`] = n;
    }
  }
  assert.equal(Object.keys(out.won).length, 700);
  for (const [k, p] of Object.entries(out.powers)) assert.equal(out.won[k], p > out.counters[k.split('>')[1]] ? 1 : 0, k);
  return out;
}
const sorted = (o: Outcome): unknown => Object.values(o).map((x) => Object.entries(x as Record<string, number>).sort(([a], [b]) => (a < b ? -1 : 1)));

test('no luck and no bonus for size: nothing but the five parts of the formula changes a power or a result', () => {
  const base = outcome(ready());
  const wins = Object.values(base.won).reduce((a, b) => a + b, 0);
  assert.ok(wins > 100 && wins < 600, `${wins} of 700 succeed`);
  const each = (f: (c: CountryState, i: number) => void) => (g: GameState): void => g.countries.forEach(f);
  const some = (i: number): number => [0.01, 0.5, 3, 100][i % 4];
  const changes: Record<string, (g: GameState) => void> = {
    'the same again': () => {},
    seed: (g) => { g.seed = 987654321; },
    population: each((c, i) => { for (const k of ['children', 'workingAge', 'elderly'] as const) c.people[k] = Math.round(c.people[k] * some(i)); }),
    workers: each((c, i) => { for (const k of ['unskilled', 'skilled', 'expert'] as const) c.workers[k] = Math.round(c.workers[k] * some(i)); }),
    GDP: each((c, i) => { c.gdp *= some(i); }),
    'national income, reserve and debt': each((c, i) => { c.nationalIncome *= some(i); c.money = Math.round(c.money * some(i)) + c.budget.spying; c.debt = i * 1e6; }),
    system: each((c, i) => { c.system = systemKeys[(i * 5 + 1) % systemKeys.length]; }),
    'tax rate and other departments': each((c, i) => { c.taxRate = 0.05 + (i % 10) / 50; for (const k of departmentKeys) if (k !== 'spying') c.budget[k] = i; }),
    'happiness and revolts': each((c, i) => { c.happiness = (i % 200) - 100; c.revolt = i % 3; }),
    'services and infrastructure': each((c, i) => { c.servicesPerPerson = i * 10; }),
    'other science': each((c, i) => { for (const k of subBranchKeys) if (k !== 'satellites' && k !== 'computing') c.research.level[k] = i % 21; c.science = i; }),
    'past thefts': each((c, i) => { c.thefts = { spain: i % 20 }; delete c.thefts[c.data.id]; }),
    relations: (g) => { g.countries.forEach((c, i) => g.countries.slice(i + 1).forEach((d, n) => { g.relations[pairOf(c.data.id, d.data.id)] = ((i * n) % 201) - 100; })); },
    sanctions: (g) => { for (const k of Object.keys(base.won)) { const [by, target] = k.split('>'); g.sanctions[`${by}|${target}`] = { by, target, sinceTurn: 1, status: 1 }; } },
    'Research and Trade alliances': (g) => { Object.keys(base.won).filter((_, n) => n % 5 === 0).forEach((k, n) => { const [a, b] = k.split('>'); g.alliances[pairOf(a, b)] = { by: a, turn: 1, type: n % 2 === 0 ? 'research' : 'trade', status: 2, ends: 99, renewal: 0 } as unknown as GameState['alliances'][string]; }); },
    'the order of the countries': (g) => { g.countries.reverse(); },
  };
  for (const [what, change] of Object.entries(changes)) {
    const g = ready();
    const old = JSON.stringify(g);
    change(g);
    if (what !== 'the same again') assert.ok(JSON.stringify(g) !== old, `${what} was changed`);
    assert.deepEqual(sorted(outcome(g)), sorted(base), what);
  }
});

test('the smallest and the largest country with the same capability are equally strong', () => {
  const g = ready();
  g.calcLog.entries = [];
  for (const c of g.countries) { c.budget.spying = 1_000_000; c.money = 1_000_000; c.research.level = { satellites: 2, computing: 3 }; }
  const o = outcome(g);
  const sizes = g.countries.map(people);
  assert.ok(Math.max(...sizes) > 100 * Math.min(...sizes));
  assert.deepEqual([new Set(Object.values(o.powers)).size, new Set(Object.values(o.counters)).size, new Set(Object.values(o.won)).size], [1, 1, 1]);
  near(Object.values(o.powers)[0], 90_000 * 1.1, 'power');
  near(Object.values(o.counters)[0], 450_000 * 1.15, 'counter-spying');
});

test('money, efficiency, the two sciences, tourism and a No spying alliance change the powers exactly by the formula', () => {
  const base = outcome(ready());
  const start = ready();
  const level = (id: string, k: SubBranchKey): number => (start.countries.find((c) => c.data.id === id) as CountryState).research.level[k] ?? 0;
  const inTourism = (g: GameState, id: string): number => { const e = g.calcLog.entries.find((x) => x.rule === 'gdp' && x.turn === g.turn - 1 && x.subject === id) as CalcEntry; return (e.result.tourism ?? 0) / e.result.gdp; };
  const all = (f: (c: CountryState) => void) => (g: GameState): void => g.countries.forEach(f);
  const one = (): number => 1;
  const members = new Set<string>();
  const cases: { what: string; change: (g: GameState) => void; power: (spy: string) => number; counter: (id: string) => number; whole?: boolean }[] = [
    { what: 'money × 3', change: all((c) => { c.budget.spying *= 3; c.money += c.budget.spying; }), power: () => 3, counter: () => 3, whole: true },
    { what: 'efficiency 90% → 80%', change: all((c) => { c.budgetEfficiency = 0.8; }), power: () => 8 / 9, counter: () => 8 / 9, whole: true },
    { what: 'satellites + 4', change: all((c) => { c.research.level.satellites = (c.research.level.satellites ?? 0) + 4; }), power: (id) => (1 + 0.05 * (level(id, 'satellites') + 4)) / (1 + 0.05 * level(id, 'satellites')), counter: one },
    { what: 'computing + 4', change: all((c) => { c.research.level.computing = (c.research.level.computing ?? 0) + 4; }), power: one, counter: (id) => (1 + 0.05 * (level(id, 'computing') + 4)) / (1 + 0.05 * level(id, 'computing')) },
    { what: 'tourism 40% of GDP', change: (g) => { for (const e of g.calcLog.entries) if (e.rule === 'gdp' && e.turn === g.turn - 1) e.result.tourism = 0.4 * e.result.gdp; }, power: one, counter: (id) => 0.8 / (1 - inTourism(start, id) / 2) },
    { what: 'No spying alliances', change: (g) => { // with a country nobody of the pair spies on
      g.countries.forEach((c, i) => { if (i % 2 !== 0) return; const d = g.countries[i + 1].data.id; members.add(c.data.id).add(d); g.alliances[pairOf(c.data.id, d)] = { by: d, turn: 1, type: 'noSpying', status: 2, ends: 99, renewal: 0 } as unknown as GameState['alliances'][string]; });
    }, power: one, counter: (id) => (members.has(id) ? 1.1 : 1) },
  ];
  for (const x of cases) {
    const g = ready();
    x.change(g);
    const o = outcome(g);
    // Money is paid in whole units, so more or less money can differ from the formula by the size of one unit.
    const same = (a: number, b: number, what: string): void => (x.whole ? assert.ok(Math.abs(a - b) <= 8, `${what}: ${a}, expected ${b}`) : near(a, b, what));
    for (const [k, p] of Object.entries(o.powers)) same(p, base.powers[k] * x.power(k.split('>')[0]), `${x.what}: power ${k}`);
    for (const [k, p] of Object.entries(o.counters)) same(p, base.counters[k] * x.counter(k), `${x.what}: counter-spying of ${k}`);
    if (!x.whole) assert.notDeepEqual(o.won, base.won, `${x.what} changes some results`);
  }
});
