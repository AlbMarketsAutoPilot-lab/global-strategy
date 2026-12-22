import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { settings } from '../src/game/settings.ts';
import { subBranchKeys, type CountryState, type SubBranchKey } from '../src/game/world-turn1.ts';
import { calculate, calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { discoveryName, discoveryNames } from '../src/game/discoveries.ts';
import { newRandomState } from '../src/game/random.ts';
import { gdpPerWorker } from '../src/game/education.ts';
import { publicInvestmentStage } from '../src/game/investment.ts';
import { lastTurnInputs, populationStage } from '../src/game/population.ts';
import { economyStage } from '../src/game/production.ts';
import { nextTurn, stages, type Stage, type StageName } from '../src/game/turn.ts';
import { workforceStage } from '../src/game/workforce.ts';
import {
  levelCost, minimumTurns, openSubBranches, research, researchPoints, scienceShares, scienceShareStage, scienceStage, scientistsPrice, setScienceShares, topSpeed,
} from '../src/game/science.ts';
import { levelOf } from '../src/game/effects.ts';

const near = (a: number, b: number, what = '') => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${what} ${a} ≠ ${b}`);
const setLevel = (g: GameState, c: CountryState, k: SubBranchKey, level: number) =>
  calculate(g, { rule: 'test', section: '47', subject: c.data.id, inputs: {}, result: {},
    sets: [{ address: `${c.data.id}.research.level.${k}`, value: level }, { address: `${c.data.id}.science`, value: c.science + level - levelOf(c, k) }] });
/** Points collected in all levels so far. */
function collected(c: CountryState): number {
  let n = 0;
  for (const k of subBranchKeys) {
    n += c.research.points[k] ?? 0;
    for (let l = 1; l <= levelOf(c, k); l++) n += 500 * 1.3 ** (l - 1);
  }
  return n;
}

test('section 47 table: cost, minimum turns and top speed; level 20 takes at least 150 turns', () => {
  for (const [level, cost, turns, speed] of [[1, 500, 3, 167], [5, 1428, 5, 286], [10, 5302, 7, 757], [15, 19687, 10, 1969], [20, 73096, 12, 6091]]) { // the concept's table shows 73,095: a slip, its formula gives 73,096.01
    assert.deepEqual([Math.round(levelCost(level, settings)), minimumTurns(level, settings), Math.round(topSpeed(level, settings))], [cost, turns, speed]);
  }
  let all = 0;
  for (let l = 1; l <= 20; l++) all += minimumTurns(l, settings);
  assert.equal(all, 150);
  for (const bad of [0, 21, 1.5]) assert.throws(() => levelCost(bad, settings));
});

test('section 47 example, in an open sub-branch: level 5 to 6 takes 8 turns with 240 points and 5 turns with 600', () => {
  for (const [scientists, funding, turns] of [[300, 0.8, 8], [600, 1, 5]]) {
    const g = newGame(1);
    const c = g.countries[0];
    c.people = { children: 0, workingAge: 500_000, elderly: 0 };
    setLevel(g, c, 'mining', 5);
    setScienceShares(g, c, { mining: 1 });
    const points = researchPoints(c, scientists, funding, 1, settings);
    assert.equal(points, scientists * funding);
    let n = 0;
    while (levelOf(c, 'mining') === 5) { research(g, c, points); n++; }
    assert.equal(n, turns);
    assert.equal(c.research.points.mining, undefined); // the next level starts at 0
  }
});

test('with unlimited points every open sub-branch needs exactly its minimum turns, and 150 turns to level 20; then all is wasted', () => {
  const g = newGame(1);
  const c = g.countries[0];
  let next = minimumTurns(1, settings);
  let level = 0;
  for (let t = 1; t <= 150; t++) {
    const found = research(g, c, 1e9);
    if (t === next) {
      level++;
      assert.deepEqual(found.map((d) => [d.subBranch, d.level]), openSubBranches.map((k) => [k, level]));
      if (level < 20) next += minimumTurns(level + 1, settings);
    } else assert.equal(found.length, 0, `turn ${t}`);
  }
  assert.equal(level, 20);
  assert.equal(c.science, 19 * 20);
  research(g, c, 100);
  assert.equal(g.calcLog.entries.at(-1)?.result.wasted, 100);
});

test('points are divided by population ÷ 500,000, and by funding and supply', () => {
  const c = newGame(1).countries[0];
  c.people = { children: 250_000, workingAge: 650_000, elderly: 100_000 };
  assert.equal(researchPoints(c, 1000, 0.5, 0.8, settings), 200);
  assert.equal(researchPoints(c, 1000, 1, 0, settings), 0);
  for (const [n, f, s] of [[-1, 1, 1], [1.5, 1, 1], [1, 1.1, 1], [1, 1, -0.1], [1, NaN, 1]]) assert.throws(() => researchPoints(c, n, f, s, settings));
});

test('points above a top speed go to the other shares in proportion, then equally to the open ones, then are wasted', () => {
  const top = 500 / 3;
  const run = (points: number) => {
    const g = newGame(1);
    setScienceShares(g, g.countries[0], { robotics: 6, medicine: 3, energy: 1 });
    research(g, g.countries[0], points);
    return g.calcLog.entries.at(-1)?.result as Record<string, number>;
  };
  let r = run(100);
  near(r.robotics, 60); near(r.medicine, 30); near(r.energy, 10); assert.equal(r.wasted, 0);
  r = run(300); // robotics full; the other 133.3 split 3 : 1
  near(r.robotics, top); near(r.medicine, 100); near(r.energy, 100 / 3);
  r = run(3 * top + 160); // the three are full; 160 over 16 others
  near(r.energy, top); near(r.wellbeing, 10); near(r.agriculture, 10); assert.equal(r.land, undefined);
  r = run(19 * top + 50);
  near(r.wasted, 50); near(r.used, 19 * top);
});

test('random points and splits: nothing lost or created, no level early, unpaid or skipped, every change logged', () => {
  const g = newGame(3);
  const before = calcSnapshot(g);
  for (const c of g.countries.slice(0, 25)) {
    const since = new Map<SubBranchKey, number>();
    for (let t = 1; t <= 40; t++) {
      const x = (Math.imul(t * 7919 + c.data.population, 2654435761) >>> 0) / 2 ** 32;
      if (t % 9 === 0) setScienceShares(g, c, { [openSubBranches[t % 19]]: 1 + x, [openSubBranches[(t * 5) % 19]]: x });
      const had = collected(c);
      const levels = { ...c.research.level };
      const start = g.calcLog.entries.length;
      const found = research(g, c, x * 6000);
      near(collected(c) - had, g.calcLog.entries[start].result.used, `${c.data.id} ${t}`);
      near(g.calcLog.entries[start].result.used + g.calcLog.entries[start].result.wasted, x * 6000);
      for (const d of found) {
        assert.equal(d.level, (levels[d.subBranch] ?? 0) + 1);
        assert.ok(t - (since.get(d.subBranch) ?? 0) >= 2 + Math.ceil(d.level / 2), `${d.subBranch} ${d.level} too early`);
        since.set(d.subBranch, t);
      }
      let sum = 0;
      for (const k of subBranchKeys) sum += levelOf(c, k);
      assert.equal(c.science, sum);
      for (const k of ['land', 'sea', 'air', 'space'] as const) assert.equal(c.research.points[k], undefined);
    }
  }
  assert.deepEqual(checkCalcLog(before, g), []);
});

test('orders: weights become shares, unnamed ones get nothing, bad ones are refused in full with a reason', () => {
  const g = newGame(1);
  const c = g.countries[0];
  assert.equal(Object.keys(scienceShares(c)).length, 19);
  near(scienceShares(c).robotics as number, 1 / 19);
  const bad: [Record<string, number>, RegExp][] = [
    [{ land: 1 }, /^land is not open until the military phase$/], [{ robotics: 1, space: 0 }, /^space is not open/],
    [{ magic: 1 }, /^unknown sub-branch: magic$/], [{ mining: -1 }, /0 or more/], [{ mining: NaN }, /0 or more/], [{ mining: Infinity }, /0 or more/],
    [{ mining: 1e308, energy: 1e308 }, /too large/], [{}, /no sub-branch any weight/], [{ mining: 0 }, /no sub-branch any weight/],
  ];
  for (const [order, why] of bad) {
    const r = setScienceShares(g, c, order);
    assert.equal(r.done, false);
    assert.match(r.reason, why);
    assert.deepEqual(c.research.share, {});
    assert.match(g.calcLog.entries.at(-1)?.note as string, /^refused: /);
  }
  const results = scienceShareStage(g, (id) => (id === c.data.id ? { agriculture: 2, robotics: 1 } : null));
  assert.equal(results.length, 1);
  assert.deepEqual(c.research.share, { agriculture: 2 / 3, robotics: 1 / 3 });
  setScienceShares(g, c, { robotics: 5 });
  assert.deepEqual(c.research.share, { robotics: 1 });
});

test('discovery names: 7 per sub-branch, all different; II from level 8, III from level 15; announced in the log', () => {
  const all = subBranchKeys.flatMap((k) => discoveryNames[k]);
  assert.equal(all.length, 23 * 7);
  assert.equal(new Set(all).size, all.length);
  const g = newGame(7);
  for (const k of subBranchKeys) assert.deepEqual([...g.discoveries[k]].sort(), [...discoveryNames[k]].sort());
  const names = g.discoveries.medicine;
  assert.deepEqual([1, 7, 8, 14, 15, 20].map((l) => discoveryName(g.discoveries, 'medicine', l)),
    [names[0], names[6], `${names[0]} II`, `${names[6]} II`, `${names[0]} III`, `${names[5]} III`]);
  setLevel(g, g.countries[0], 'medicine', 7);
  setScienceShares(g, g.countries[0], { medicine: 1 });
  let found = research(g, g.countries[0], 1e9);
  while (!found.some((d) => d.subBranch === 'medicine')) found = research(g, g.countries[0], 1e9);
  assert.ok(g.calcLog.entries.some((e) => e.rule === 'discovery' && e.note === `medicine level 8: ${names[0]} II`));
});

test('the seed sets the order of the names; they never touch another stream or a result', () => {
  assert.deepEqual(newGame(7).discoveries, newGame(7).discoveries);
  assert.notDeepEqual(newGame(7).discoveries, newGame(8).discoveries);
  const { discoveries: used, ...others } = newGame(7).random;
  const { discoveries: fresh, ...same } = newRandomState(7);
  assert.notDeepEqual(used, fresh);
  assert.deepEqual(others, same);
  const [a, b] = [newGame(7), newGame(8)];
  for (const g of [a, b]) for (let i = 0; i < 10; i++) research(g, g.countries[0], 5000);
  assert.deepEqual(a.countries[0], b.countries[0]);
});

const setBudget = (g: GameState, id: string, value: number) =>
  calculate(g, { rule: 'test', section: '47', subject: id, inputs: {}, result: {}, sets: [{ address: `${id}.budget.science`, value }] });
/** Spain on turn 2, ready for stage 4: GDP per worker 2,000, scientists and science money as given. */
function lab(scientists: number, money: number, efficiency: number): { g: GameState; c: CountryState } {
  const g = newGame(1);
  const c = g.countries.find((x) => x.data.id === 'spain') as CountryState;
  g.turn = 2;
  c.gdp = (c.workers.unskilled + c.workers.skilled + c.workers.expert) * 2000;
  c.budgetEfficiency = efficiency;
  calculate(g, { rule: 'test', section: '47', subject: 'spain', inputs: {}, result: {}, moves: [
    ...(money > 0 ? [{ from: 'outside.economy.money', to: 'spain.money', amount: money }] : []),
    { from: 'spain.workers.expert.services', to: 'spain.workers.expert.research', amount: scientists }],
  sets: [{ address: 'spain.budget.science', value: money }] });
  return { g, c };
}

test('payment: scientists × GDP per worker ÷ efficiency, the loss apart; less money means less funding; metals lower only the points', () => {
  const scale = (c: CountryState) => (c.people.children + c.people.workingAge + c.people.elderly) / 500_000;
  // With too little money, that for the metals of the 499 scientists it can pay is set aside: 1.25 × 0.499 = 1 unit of rare earths and
  // of lithium, 1.25 × 0.998 = 2 of copper, with transport over 20,038 km to a landlocked country.
  const p = newGame(1).prices as Record<string, number>;
  const aside = Math.ceil((p.rareEarthsT + p.lithiumT + 2 * p.copperKt) * (1 + 0.02 + 0.00001 * 20038 + 0.05));
  for (const [money, metals, spent, funding, supply] of [[9_000_000, Infinity, 2_500_000, 1, 1], [1_250_000, Infinity, 1_250_000 - aside, 0.5 * (1 - aside / 1_250_000), 1], [9_000_000, 250, 2_500_000, 1, 0.25], [0, 1000, 0, 0, 1]]) {
    const { g, c } = lab(1000, money, 0.8);
    assert.equal(scientistsPrice(g, c, 1000), 2_500_000); // 1,000 × 2,000 ÷ 0.8
    scienceStage(g, () => metals);
    const e = g.calcLog.entries.find((x) => x.rule === 'sciencePayment');
    assert.ok(Math.abs((e?.result.funding as number) - funding) < 1e-6); // whole money
    assert.equal(e?.result.supply, supply);
    near(e?.result.points as number, (1000 * (e?.result.funding as number) * supply) / scale(c));
    assert.deepEqual([c.money, c.budget.science], [money - spent, money - spent]);
    const moves = g.ledger.moves.filter((m) => m.department === 'science');
    const arrives = Math.floor(spent * 0.8);
    assert.deepEqual(moves.map((m) => [m.reason, m.amount]), spent === 0 ? [] : [['scientists', arrives], ['lost to budget efficiency', spent - arrives]]);
  }
});

test('without mines there are no metals, nobody becomes a scientist and the science money stays in the reserve', () => {
  const g = newGame(1);
  for (let t = 0; t < 3; t++) nextTurn(g);
  assert.ok(g.countries.every((c) => c.science === 0 && c.jobs.expert.research === 0 && c.budget.science > 0));
  assert.ok(g.ledger.moves.every((m) => m.department !== 'science'));
});

test('scientists that money or metals no longer cover go back to services at once', () => {
  const g = newGame(1);
  stages.taxesAndBudget(g);
  workforceStage(g, undefined, undefined, () => 500);
  const c = g.countries.find((x) => x.data.id === 'spain') as CountryState;
  assert.equal(c.jobs.expert.research, 500);
  const services = c.jobs.expert.services;
  workforceStage(g, undefined, undefined, () => 120);
  assert.equal(c.jobs.expert.research, 120);
  assert.ok(c.jobs.expert.services <= services + 380);
  setBudget(g, 'spain', 0);
  workforceStage(g, undefined, undefined, () => Infinity);
  assert.equal(c.jobs.expert.research, 0);
  for (const bad of [-1, NaN]) assert.throws(() => workforceStage(g, undefined, undefined, () => bad));
});


test('an own order into or out of research is kept that turn, also above half of the experts', () => {
  const g = newGame(1);
  stages.taxesAndBudget(g);
  const by = (id: string) => g.countries.find((x) => x.data.id === id) as CountryState;
  const many = Math.ceil(by('spain').workers.expert * 0.7);
  workforceStage(g, (id) => (id === 'spain' ? [{ level: 'expert', from: 'services', to: 'research', amount: many }]
    : id === 'france' ? [{ level: 'expert', from: 'services', to: 'research', amount: 7 }]
    : id === 'italy' ? [{ level: 'expert', from: 'services', to: 'industry', amount: 7 }] : []), undefined, () => Infinity);
  assert.equal(by('spain').jobs.expert.research, many);
  assert.equal(by('france').jobs.expert.research, 7);
  assert.ok(by('italy').jobs.expert.research > 7); // an order for another sector leaves the default on
  scienceStage(g, () => Infinity);
  const e = g.calcLog.entries.find((x) => x.rule === 'sciencePayment' && x.subject === 'spain');
  assert.ok((e?.result.funding as number) > 0 && (e?.result.funding as number) <= 1);
});

test('20 turns with enough metals: levels rise by the rules, experts, move limit and money are respected, every change logged', () => {
  const g = newGame(1);
  const total = (c: CountryState, place: 'services' | 'research') => c.jobs.unskilled[place] + c.jobs.skilled[place] + c.jobs.expert[place];
  const run: Record<StageName, Stage> = { ...stages,
    workforce: (s) => {
      const services = new Map(s.countries.map((c) => [c.data.id, total(c, 'services')]));
      const from = s.ledger.moves.length;
      workforceStage(s, undefined, undefined, () => Infinity);
      const left = new Map<string, number>();
      for (const m of s.ledger.moves.slice(from)) if (/\.services$/.test(m.from)) { const id = m.from.split('.')[0]; left.set(id, (left.get(id) ?? 0) + m.amount); }
      for (const c of s.countries) {
        const n = c.jobs.expert.research;
        assert.ok(n > 0 && n <= c.workers.expert / 2, `${c.data.id} ${n} scientists`);
        assert.ok((left.get(c.data.id) ?? 0) <= 0.2 * (services.get(c.data.id) as number), `${c.data.id} move limit`);
        assert.ok(c.jobs.skilled.students <= c.jobs.expert.teaching * 20, `${c.data.id} teachers`);
        assert.ok(Math.ceil((n * gdpPerWorker(s, c)) / c.budgetEfficiency) <= c.budget.science, `${c.data.id} money`);
      }
    },
    nationalDevelopment: (s) => {
      economyStage(s);
      const people = new Map(s.countries.map((c) => [c.data.id, c.people.children + c.people.workingAge + c.people.elderly]));
      const from = s.calcLog.entries.length;
      const had = new Map(s.countries.map((c) => [c.data.id, collected(c)]));
      const speed = new Map(s.countries.map((c) => [c.data.id, 1 + 0.05 * levelOf(c, 'artificialIntelligence')])); // before this turn's levels
      const real = scienceStage(s, () => Infinity);
      assert.equal(new Set(real.map((d) => `${d.countryId} ${d.subBranch}`)).size, real.length);
      const wasted = new Map(s.calcLog.entries.slice(from).filter((e) => e.rule === 'research').map((e) => [e.subject, e.result.wasted]));
      for (const c of s.countries) {
        const id = c.data.id;
        near(collected(c) - (had.get(id) as number) + (wasted.get(id) as number), (c.jobs.expert.research * (speed.get(id) as number)) / ((people.get(id) as number) / 500_000), id);
      }
      publicInvestmentStage(s);
      populationStage(s, lastTurnInputs(s));
    } };
  for (let t = 0; t < 20; t++) nextTurn(g, { stages: run });
  assert.ok(g.countries.some((c) => levelOf(c, 'robotics') >= 2));
  assert.ok(g.countries.every((c) => c.science > 0 && c.science % 1 === 0));
});
