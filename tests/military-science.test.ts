// The military sciences Land, Sea, Air and Space, and the forces in spy reports (Phase 12 step 2, sections 47 to 49).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { forceKeys, subBranchKeys, type CountryState, type SubBranchKey } from '../src/game/world-turn1.ts';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { research, scienceShares, setScienceShares } from '../src/game/science.ts';
import { setSpyingShares, spyingStage, type SpyingOrder } from '../src/game/spying.ts';
import { spyActionStage } from '../src/game/spy-actions.ts';
import { knownAbout, reportOn } from '../src/game/knowledge.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const WAR = ['land', 'sea', 'air', 'space'] as const;
const CIVIL = subBranchKeys.filter((k) => !(WAR as readonly string[]).includes(k));
const isWar = (k: string): boolean => (WAR as readonly string[]).includes(k);
const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (a: number, b: number, what = ''): void => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a}, expected ${b}`);
const cost = (level: number): number => 500 * 1.3 ** (level - 1);
const speed = (level: number): number => cost(level) / (2 + Math.ceil(level / 2));
const soldiers = (c: CountryState): number => c.jobs.unskilled.military + c.jobs.skilled.military + c.jobs.expert.military;
const top = speed(1);

test('without an order naming them the four get nothing, not even what the others cannot take', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  assert.deepEqual(Object.keys(scienceShares(c)), CIVIL);
  research(g, c, 1e9);
  assert.ok(setScienceShares(g, c, { robotics: 1, land: 0 }).done);
  for (let i = 0; i < 5; i++) research(g, c, 1e9);
  for (const k of WAR) assert.deepEqual([c.research.level[k], c.research.points[k], c.research.share[k]], [undefined, undefined, undefined], k);
  for (const k of CIVIL) assert.ok((c.research.level[k] ?? 0) >= 1, k);
});

test('an order opens only those it names; what they cannot take goes to the civil ones', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  assert.ok(setScienceShares(g, c, { land: 3, air: 1 }).done);
  research(g, c, 100);
  near(c.research.points.land as number, 75); near(c.research.points.air as number, 25);
  research(g, c, 2 * top + 190);
  near(c.research.points.land as number, 75 + top); near(c.research.points.air as number, 25 + top);
  for (const k of CIVIL) near(c.research.points[k] as number, 10, k);
  assert.deepEqual([c.research.points.sea, c.research.points.space], [undefined, undefined]);
  assert.ok(setScienceShares(g, c, { mining: 1 }).done);
  research(g, c, 1e9);
  near(c.research.points.land as number, 75 + top, 'a new order keeps the points and adds none');
});

test('section 47 example: Land from level 5 to 6 takes 8 turns with 240 points and 5 with 600; logged with its name; Sea without a coast', () => {
  for (const [points, turns] of [[240, 8], [600, 5]]) {
    const g = newGame(1);
    const c = g.countries.find((x) => !x.data.coastal) as CountryState;
    assert.equal(c.data.coastal, false);
    for (const k of ['land', 'sea'] as const) {
      c.research.level = { [k]: 5 };
      c.science = 5;
      const before = calcSnapshot(g);
      assert.ok(setScienceShares(g, c, { [k]: 1 }).done);
      let n = 0;
      while (c.research.level[k] === 5 && n < 20) { research(g, c, points); n++; }
      assert.equal(n, turns);
      assert.ok(g.calcLog.entries.some((e) => e.rule === 'discovery' && e.note === `${k} level 6: ${g.discoveries[k][5]}`));
      assert.ok(reportText(yearlyReport(g, g.turn, c.data.id)).includes(`military science levels: ${k} 6`));
      assert.deepEqual(checkCalcLog(before, g), []);
    }
  }
});

test('a spy report shows the five forces and the soldiers, the yearly report too; others see nothing', () => {
  const g = newGame(1);
  const [spain, peru] = [get(g, 'spain'), get(g, 'peru')];
  peru.forces = { ground: 40, bombers: 0, drones: 7, airDefence: 3, destroyers: 2, battleships: 0, carriers: 0 };
  peru.jobs.unskilled.military = 400; peru.jobs.skilled.military = 30; peru.jobs.expert.military = 5;
  peru.research.level = { land: 4 };
  assert.equal(knownAbout(g, 'spain', 'peru').report, null);
  spain.money = spain.budget.spying = 1000;
  assert.ok(setSpyingShares(g, spain, { peru: 1 }).done);
  spyingStage(g);
  const r = reportOn(g, 'spain', 'peru');
  assert.deepEqual([r?.forces, r?.soldiers, r?.levels.land, r?.levels.sea], [{ ground: 40, bombers: 0, drones: 7, airDefence: 3, destroyers: 2, battleships: 0, carriers: 0 }, 435, 4, 0]);
  assert.ok(reportText(yearlyReport(g, 1, 'spain')).some((l) => l.startsWith('spy report on peru') && l.endsWith('science levels: land 4; forces: ground 40, drones 7, airDefence 3, destroyers 2; soldiers 435')));
  assert.ok(!reportText(yearlyReport(g, 1, 'chile')).join().includes('435'));
  assert.deepEqual([knownAbout(g, 'peru', 'peru').report?.soldiers, knownAbout(g, 'chile', 'peru').report], [435, null]);
  assert.ok(!('forces' in knownAbout(g, 'chile', 'peru').public || 'soldiers' in knownAbout(g, 'chile', 'peru').public));
});

test('each of the four can be stolen without a research order; the price is the usual one', () => {
  for (const k of WAR) {
    const g = newGame(1);
    const c = get(g, 'spain');
    c.people = { children: 200_000, workingAge: 700_000, elderly: 100_000 };
    c.workers = { unskilled: 500_000, skilled: 0, expert: 0 };
    c.gdp = 500_000_000;
    c.budgetEfficiency = 1;
    c.money = c.budget.spying = 1_000_000;
    get(g, 'peru').research.level = { [k]: 2 };
    g.turn = 2;
    assert.ok(setSpyingShares(g, c, { actions: 9, peru: 1 }).done);
    spyingStage(g);
    const other = WAR.find((x) => x !== k) as SubBranchKey;
    const out = spyActionStage(g, (id) => (id === 'spain' ? { steal: [{ from: 'peru', subBranch: other }, { from: 'peru', subBranch: k }] } : null));
    assert.deepEqual(out.map((x) => x.reason), [`peru is not ahead in ${other}`, '']);
    assert.deepEqual([c.research.level, c.science], [{ [k]: 1 }, 1]);
    assert.equal(g.calcLog.entries.at(-1)?.result.effective, 500_000);
    assert.ok(reportText(yearlyReport(g, 2, 'spain')).includes(`our agents stole ${k} level 1 from peru`));
  }
});

test('20 turns with random orders for science, armies and thefts follow a model written here', () => {
  const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299709) % 10007) / 10007;
  const seen = { war: 0, civilOnly: 0, warLevels: 0, stolenWar: 0, stolenCivil: 0, reports: 0, reportsWithForces: 0, overflow: 0 };
  const weights = new Map<string, [SubBranchKey, number][]>();
  const model = new Map<string, { level: Map<string, number>; points: Map<string, number> }>();
  const place = (g: GameState, id: string): number => g.countries.findIndex((c) => c.data.id === id);
  /** Points by weight, each at most its room: one common factor, found by halving. */
  const share = (points: number, takers: [string, number, number][]): Map<string, number> => {
    const room = takers.reduce((n, [, , r]) => n + r, 0);
    if (points >= room) return new Map(takers.map(([k, , r]) => [k, r]));
    let [low, high] = [0, 1e12];
    for (let i = 0; i < 200; i++) {
      const mid = (low + high) / 2;
      if (takers.reduce((n, [, w, r]) => n + Math.min(r, w * mid), 0) < points) low = mid; else high = mid;
    }
    return new Map(takers.map(([k, w, r]) => [k, Math.min(r, w * high)]));
  };
  const orders: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    defence: (g) => (id) => (g.turn === 2 && place(g, id) % 3 === 1 ? 0.05 : null),
    science: (g) => (id) => {
      const i = place(g, id);
      if (i % 3 === 0 || !(g.turn === 1 + (i % 4) || pick(g.turn, i, 1) < 0.08)) return null;
      const order: Partial<Record<SubBranchKey, number>> = { robotics: 1 };
      if (i % 3 === 1) for (const [n, k] of WAR.entries()) if (pick(g.turn, i, 2 + n) < 0.6) order[k] = 1 + Math.floor(4 * pick(g.turn, i, 7 + n));
      if (pick(g.turn, i, 12) < 0.5) order.medicine = 2;
      weights.set(id, Object.entries(order) as [SubBranchKey, number][]);
      return order;
    },
    spying: (g) => (id) => {
      const i = place(g, id);
      if (i % 5 !== 0 || g.turn < 6) return i % 5 === 0 ? null : ({ counterSpying: 0.001, actions: 1 } as SpyingOrder);
      return { actions: 6, ...Object.fromEntries([1, 2, 3].map((k) => [g.countries[(i + 1 + 3 * k + g.turn) % 140].data.id, 1])) };
    },
    spyActions: (g) => (id) => (place(g, id) % 5 !== 0 ? null
      : { steal: Object.keys(get(g, id).spyingShares).filter((k) => k !== 'actions' && k !== 'counterSpying').flatMap((from) => [...WAR, 'robotics' as const].map((subBranch) => ({ from, subBranch }))) }),
    afterSpyActions: (g, results) => {
      const now = g.calcLog.entries.filter((e) => e.turn === g.turn);
      for (const c of g.countries) {
        const id = c.data.id;
        const m = model.get(id) ?? { level: new Map(), points: new Map() };
        model.set(id, m);
        const done = now.filter((e) => e.rule === 'research' && e.subject === id);
        assert.ok(done.length <= 1);
        const points = done[0]?.inputs.points ?? 0;
        if (points > 0) {
          const room = (k: string): number => { const l = (m.level.get(k) ?? 0) + 1; return Math.min(speed(l), cost(l) - (m.points.get(k) ?? 0)); };
          const w = weights.get(id) ?? CIVIL.map((k): [SubBranchKey, number] => [k, 1]);
          const first = share(points, w.map(([k, n]) => [k, n, room(k)]));
          const left = Math.max(0, points - [...first.values()].reduce((a, b) => a + b, 0));
          const rest = share(left, CIVIL.filter((k) => !first.has(k)).map((k) => [k, 1, room(k)]));
          if (left > 1) seen.overflow++;
          if (w.some(([k]) => isWar(k))) seen.war++; else seen.civilOnly++;
          for (const [k, n] of [...first, ...rest]) {
            const l = (m.level.get(k) ?? 0) + 1;
            const total = (m.points.get(k) ?? 0) + n;
            if (total >= cost(l) * (1 - 1e-7)) { m.level.set(k, l); m.points.set(k, 0); if (isWar(k)) seen.warLevels++; } else m.points.set(k, total);
          }
        }
      }
      for (const r of results) {
        if (r.what !== 'steal' || !r.done) continue;
        const k = (now.find((e) => e.id === r.calcId)?.note as string).split(' ')[1];
        const m = model.get(r.countryId) as { level: Map<string, number>; points: Map<string, number> };
        m.level.set(k, (m.level.get(k) ?? 0) + 1); m.points.set(k, 0);
        if (isWar(k)) seen.stolenWar++; else seen.stolenCivil++;
      }
      for (const c of g.countries) {
        const m = model.get(c.data.id) as { level: Map<string, number>; points: Map<string, number> };
        let all = 0;
        for (const k of subBranchKeys) {
          all += m.level.get(k) ?? 0;
          assert.equal(c.research.level[k] ?? 0, m.level.get(k) ?? 0, `turn ${g.turn} ${c.data.id} ${k}`);
          near(c.research.points[k] ?? 0, m.points.get(k) ?? 0, `turn ${g.turn} ${c.data.id} ${k}`);
        }
        assert.equal(c.science, all);
      }
      for (const e of now) {
        if (e.rule !== 'spyingAttempt' || !(e.note as string).startsWith('success')) continue;
        const target = (e.note as string).split(': ')[1];
        const c = get(g, target);
        const r = knownAbout(g, e.subject, target).report;
        assert.ok(r !== null);
        for (const k of forceKeys) assert.equal(r.forces[k], c.forces[k], `${target} ${k}`);
        assert.equal(r.soldiers, soldiers(c));
        seen.reports++;
        if (c.military > 0) seen.reportsWithForces++;
      }
    },
  };
  const game = playedGame(testSeed, true, 2, orders);
  for (let t = 0; t < 20; t++) game.play();
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 0, `never seen: ${k} ${JSON.stringify(seen)}`);
  console.log(JSON.stringify(seen));
});
