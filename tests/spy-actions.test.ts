// What spies do after a success: steal technology and raise unhappiness (Phase 11 step 4, sections 13, 47 and 49).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { type CountryState, type SubBranchKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { allianceStage } from '../src/game/alliances.ts';
import { setSpyingShares, spyingStage, type SpyingOrder } from '../src/game/spying.ts';
import { spyActionStage, type SpyActionOrder, type SpyActionResult } from '../src/game/spy-actions.ts';
import { happinessStage } from '../src/game/happiness.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { position } from '../src/dev/fingerprint.ts';
import { shortenLog } from '../src/dev/planned-turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a}, expected ${b}`);
const last = (g: GameState, rule: string, id: string): CalcEntry => g.calcLog.entries.filter((e) => e.rule === rule && e.subject === id).at(-1) as CalcEntry;
const act = (g: GameState, orders: Record<string, SpyActionOrder>): SpyActionResult[] => spyActionStage(g, (id) => orders[id] ?? null);
const reasons = (r: SpyActionResult[]): string[] => r.map((x) => x.reason);

/** Gives a country this much spying money and its order. */
function give(g: GameState, id: string, amount: number, order: SpyingOrder, efficiency = 1): void {
  const c = get(g, id);
  c.budgetEfficiency = efficiency;
  c.money = c.budget.spying = amount;
  assert.ok(setSpyingShares(g, c, order).done);
}
/** A million people, 500,000 workers and 1,000 of GDP per worker. */
function small(g: GameState, id: string): void {
  const c = get(g, id);
  c.people = { children: 200_000, workingAge: 700_000, elderly: 100_000 };
  c.workers = { unskilled: 500_000, skilled: 0, expert: 0 };
  c.gdp = 500_000_000;
}

/** Turn 6: Spain has succeeded on Peru, France and Chile, which are ahead in robotics; it keeps this much for actions. */
function ready(kept: number, efficiency = 1, s: Settings = settings): GameState {
  const g = newGame(1, s);
  g.turn = 6;
  small(g, 'spain');
  for (const id of ['peru', 'france', 'chile']) {
    get(g, id).research.level = { robotics: 3, land: 2 };
    get(g, id).nationalIncome = 1_000_000;
  }
  give(g, 'spain', kept + 1000, { actions: kept, peru: 400, france: 300, chile: 300 }, efficiency);
  spyingStage(g);
  return g;
}

test('theft: the next level, half the pay of its research, points lost, name and count of levels', () => {
  const g = ready(2_000_000);
  const c = get(g, 'spain');
  c.research.points.robotics = 77;
  c.research.points.mining = 5;
  const calc = calcSnapshot(g);
  const before = [c.money, c.budget.spying, c.science];
  assert.deepEqual(reasons(act(g, { spain: { steal: [{ from: 'peru', subBranch: 'robotics' }] } })), ['']);
  // 500 points × 1,000,000 people ÷ 500,000 × 1,000 of GDP per worker ÷ 2
  assert.deepEqual([c.money, c.budget.spying, c.science], [before[0] - 500_000, before[1] - 500_000, before[2] + 1]);
  assert.deepEqual([c.research.level, c.research.points, c.thefts], [{ robotics: 1 }, { mining: 5 }, { peru: 6 }]);
  assert.deepEqual(get(g, 'peru').research.level, { robotics: 3, land: 2 }, 'the victim loses nothing');
  assert.equal(last(g, 'spyTheft', 'spain').note, `done: robotics level 1 from peru: ${g.discoveries.robotics[0]}`);
  assert.deepEqual(checkCalcLog(calc, g), []);
  assert.ok(reportText(yearlyReport(g, 6, 'spain')).includes('our agents stole robotics level 1 from peru'));
});

test('theft: later levels cost 30% more each; efficiency raises the price and the rest is logged as lost', () => {
  const g = ready(2_000_000, 0.8);
  get(g, 'spain').research.level.robotics = 2;
  const money = get(g, 'spain').money;
  assert.deepEqual(reasons(act(g, { spain: { steal: [{ from: 'peru', subBranch: 'robotics' }] } })), ['']);
  const e = last(g, 'spyTheft', 'spain');
  near(e.result.effective, 845_000, 'level 3 = 500,000 × 1.69');
  assert.equal(money - get(g, 'spain').money, Math.ceil(e.result.effective / 0.8));
  assert.equal(e.result.lost, Math.ceil(e.result.effective / 0.8) - e.result.effective);
  assert.deepEqual(g.ledger.moves.filter((m) => m.calcId === e.id).map((m) => [m.reason, m.department]), [['stolen technology', 'spying'], ['lost to budget efficiency', 'spying']]);
});

test('research speed does not lower the price', () => {
  const g = ready(2_000_000);
  Object.assign(get(g, 'spain').research.level, { artificialIntelligence: 4 });
  act(g, { spain: { steal: [{ from: 'peru', subBranch: 'robotics' }] } });
  assert.equal(last(g, 'spyTheft', 'spain').result.effective, 500_000);
});

test('one stolen level a turn: the first possible one of the list, each refusal with its reason', () => {
  const g = ready(900_000);
  get(g, 'spain').research.level.mining = 1;
  for (const id of ['peru', 'france']) get(g, id).research.level = { robotics: 3, energy: 1 };
  const steal = [['atlantis', 'robotics'], ['spain', 'robotics'], ['peru', 'magic'], ['peru', 'land'], ['egypt', 'robotics'], ['peru', 'mining'], ['peru', 'medicine'], ['france', 'robotics'], ['peru', 'robotics']]
    .map(([from, k]) => ({ from, subBranch: k as SubBranchKey }));
  const out = act(g, { spain: { steal } });
  assert.deepEqual(reasons(out), ['unknown country: atlantis', 'a country cannot act against itself', 'unknown sub-branch: magic', 'land is not open until the military phase',
    'no successful spying on egypt this turn', 'peru is not ahead in mining', 'peru is not ahead in medicine', '', 'at most 1 stolen level(s) a turn']);
  assert.deepEqual(get(g, 'spain').thefts, { france: 6 });
  assert.equal(g.calcLog.entries.filter((e) => e.rule === 'spyTheft' && (e.note as string).startsWith('refused: ')).length, 8);
});

test('ahead means the level when the spies succeeded, so the order of countries does not matter', () => {
  const g = ready(2_000_000);
  small(g, 'egypt');
  give(g, 'egypt', 2_000_000, { actions: 1, spain: 1 });
  give(g, 'spain', 2_000_000, { actions: 1, peru: 1 });
  get(g, 'spain').budget.spying = 0;
  spyingStage(g);
  get(g, 'spain').budget.spying = 2_000_000;
  // Spain comes before Egypt and steals level 1, but it had none when Egypt's spies succeeded
  const out = act(g, { egypt: { steal: [{ from: 'spain', subBranch: 'robotics' }] }, spain: { steal: [{ from: 'peru', subBranch: 'robotics' }] } });
  assert.deepEqual([out.map((r) => r.countryId), reasons(out)], [['spain', 'egypt'], ['', 'spain is not ahead in robotics']]);
});

test('no theft above the highest level, without enough money kept, or without an own GDP', () => {
  const top = ready(2_000_000);
  get(top, 'spain').research.level.robotics = settings.research.highestLevel;
  const steal = [{ from: 'peru', subBranch: 'robotics' as const }];
  assert.deepEqual(reasons(act(top, { spain: { steal } })), ['robotics is already at the highest level']);
  assert.deepEqual(reasons(act(ready(499_999), { spain: { steal } })), ['it costs 500000, but only 499999 is left for actions']);
  assert.deepEqual(reasons(act(ready(500_000), { spain: { steal } })), ['']);
  assert.deepEqual(reasons(act(ready(624_999, 0.8), { spain: { steal } })), ['it costs 625000, but only 624999 is left for actions']);
  const rich = ready(499_999);
  get(rich, 'spain').money += 1e9;
  get(rich, 'spain').budget.spying += 1e9;
  assert.deepEqual(reasons(act(rich, { spain: { steal, unrest: { peru: 10 } } })), ['it costs 500000, but only 499999 is left for actions', ''], 'other money is not for actions');
  const poor = ready(2_000_000);
  get(poor, 'spain').gdp = 0;
  assert.deepEqual(reasons(act(poor, { spain: { steal } })), ['without its own GDP there is no price']);
});

test('once per target every 5 turns, also with a log of two turns; other targets do not wait', () => {
  const g = ready(2_000_000);
  const c = get(g, 'spain');
  const done: number[] = [];
  for (let t = 6; t <= 17; t++) {
    g.turn = t;
    get(g, 'peru').research.level.robotics = 20;
    give(g, 'spain', 1e9, { actions: 1, peru: 1, france: 1 });
    spyingStage(g);
    const [r] = act(g, { spain: { steal: [{ from: 'peru', subBranch: 'robotics' }] } });
    if (r.done) done.push(t);
    else assert.equal(r.reason, `already stolen from peru on turn ${done.at(-1)}, possible again on turn ${done.at(-1) as number + 5}`);
    if (t === 7) assert.ok(act(g, { spain: { steal: [{ from: 'france', subBranch: 'robotics' }] } })[0].done);
    g.turn = t + 1;
    shortenLog(g, 2);
  }
  assert.deepEqual([done, c.thefts], [[6, 11, 16], { peru: 16, france: 7 }]);
});

test('unrest: 1,000 × money ÷ national income, taken from this turn\'s happiness only', () => {
  const g = ready(100_000);
  happinessStage(g);
  const normal = get(g, 'peru').happiness;
  const money = get(g, 'spain').money;
  assert.deepEqual(reasons(act(g, { spain: { unrest: { peru: 6, france: 2.5 } } })), ['', '']);
  assert.equal(money - get(g, 'spain').money, 6000 + 2500);
  happinessStage(g);
  near(get(g, 'peru').happiness, normal - 6, 'Peru');
  assert.equal(last(g, 'happiness', 'peru').inputs.foreignAgents, 6);
  assert.equal(last(g, 'happiness', 'chile').inputs.foreignAgents, undefined);
  g.turn = 7;
  happinessStage(g);
  near(get(g, 'peru').happiness, normal, 'Peru a turn later');
});

test('unrest comes after the food cap, and happiness never falls below −100', () => {
  const g = ready(100_000);
  const peru = get(g, 'peru');
  peru.food.shortage = 0.02;
  peru.research.level.wellbeing = 20;
  peru.gdp = 1e12;
  happinessStage(g);
  assert.ok(last(g, 'happiness', 'peru').result.uncapped > 0 && peru.happiness === 0);
  act(g, { spain: { unrest: { peru: 4 } } });
  happinessStage(g);
  assert.equal(peru.happiness, -4);
  const low = ready(1e9, 1, { ...settings, spying: { ...settings.spying, highestUnrest: 100 } } as unknown as Settings);
  Object.assign(get(low, 'peru'), { unemploymentRate: 1, taxRate: 1 });
  get(low, 'peru').food.shortage = 1;
  act(low, { spain: { unrest: { peru: 100 } } });
  happinessStage(low);
  assert.equal(get(low, 'peru').happiness, -100);
});

test('unrest: with too little money all targets are cut alike, after the thefts are paid', () => {
  const g = ready(505_000);
  act(g, { spain: { unrest: { peru: 10, france: 5 }, steal: [{ from: 'peru', subBranch: 'robotics' }] } });
  const e = last(g, 'spyUnrest', 'spain');
  assert.deepEqual([e.inputs.left, e.result['money.peru'], e.result['money.france'], e.result.effective], [5000, 3333, 1666, 4999]);
  near(e.result['points.peru'], 3.333, 'points');
  const h = ready(5000, 0.8);
  act(h, { spain: { unrest: { peru: 10 } } });
  const f = last(h, 'spyUnrest', 'spain').result;
  assert.deepEqual([f.effective, f.lost, f['points.peru']], [4000, 1000, 4], 'efficiency');
});

test('unrest: at most 10 points on one victim from all spies, all cut alike; the money saved stays in the reserve', () => {
  const g = ready(100_000);
  for (const [id, order] of [['egypt', { actions: 9, peru: 1 }], ['india', { actions: 9, peru: 1, france: 1 }]] as const) give(g, id, 110_000, order);
  g.calcLog.entries = g.calcLog.entries.filter((e) => e.rule !== 'spyingPayment' && e.rule !== 'spyingAttempt');
  give(g, 'spain', 110_000, { actions: 9, peru: 1 });
  spyingStage(g);
  const before = ['spain', 'egypt', 'india'].map((id) => get(g, id).money);
  act(g, { spain: { unrest: { peru: 10 } }, egypt: { unrest: { peru: 4 } }, india: { unrest: { peru: 6, france: 8 } } });
  assert.deepEqual(['spain', 'egypt', 'india'].map((id, i) => before[i] - get(g, id).money), [5000, 2000, 3000 + 8000]);
  happinessStage(g);
  near(last(g, 'happiness', 'peru').inputs.foreignAgents, 10, 'Peru');
  near(last(g, 'happiness', 'france').inputs.foreignAgents, 8, 'France');
});

test('unrest: refused orders, each with its reason, and nothing else happens', () => {
  const g = ready(1000);
  get(g, 'france').nationalIncome = 0;
  g.calcLog.entries = g.calcLog.entries.filter((e) => e.rule !== 'spyingPayment' && e.rule !== 'spyingAttempt');
  give(g, 'spain', 2000, { actions: 1, peru: 1, france: 1 });
  spyingStage(g);
  const before = position(g).replace(/"calcLog":\d+/, '');
  const out = act(g, { spain: { unrest: { atlantis: 1, spain: 1, peru: 0, france: 5, chile: 5 } }, india: { unrest: { peru: 10.5 } }, egypt: { unrest: { peru: Number.NaN } } });
  assert.deepEqual(reasons(out), ['unknown country: atlantis', 'a country cannot act against itself', 'the points must be above 0 and at most 10: 0', 'france has no national income',
    'no successful spying on chile this turn', 'the points must be above 0 and at most 10: 10.5', 'the points must be above 0 and at most 10: NaN']);
  assert.equal(position(g).replace(/"calcLog":\d+/, ''), before);
  const none = ready(0);
  assert.deepEqual(reasons(act(none, { spain: { unrest: { peru: 5 } } })), ['no money is left for actions']);
});

test('caught spies can do nothing, and a success of last turn does not count', () => {
  const g = ready(100_000);
  g.turn = 7;
  give(g, 'peru', 1e6, { counterSpying: 1 });
  give(g, 'spain', 100_000, { actions: 1, peru: 1 });
  spyingStage(g);
  const why = 'no successful spying on peru this turn';
  assert.deepEqual(reasons(act(g, { spain: { steal: [{ from: 'peru', subBranch: 'robotics' }], unrest: { peru: 5 } } })), [why, why]);
  assert.deepEqual(reasons(act(g, { spain: { unrest: { france: 5 } } })), ['no successful spying on france this turn']);
});

test('money for actions is no spying power and stays in the reserve without an order, also after a No spying alliance', () => {
  const g = ready(1_000_000);
  assert.equal(last(g, 'spyingPayment', 'spain').result['power.peru'], 400);
  assert.deepEqual([act(g, {}), get(g, 'spain').money], [[], 1_000_000]);
  const h = newGame(1);
  h.relations['france|spain'] = 60;
  give(h, 'spain', 1000, { france: 1, peru: 1 });
  get(h, 'peru').nationalIncome = 100_000;
  allianceStage(h, (id) => (id === 'spain' ? { propose: [{ with: 'france', type: 'noSpying' }] } : null));
  spyingStage(h);
  assert.deepEqual([get(h, 'spain').spyingShares, get(h, 'spain').money], [{ actions: 0.5, peru: 0.5 }, 500]);
  act(h, {});
  assert.equal(get(h, 'spain').money, 500);
  assert.deepEqual(reasons(act(h, { spain: { unrest: { france: 5, peru: 5 } } })), ['no successful spying on france this turn', '']);
  assert.equal(get(h, 'spain').money, 0);
});

test('a victim of unrest sees the points and no name; a victim of theft sees nothing', () => {
  const g = ready(1_000_000);
  act(g, { spain: { steal: [{ from: 'france', subBranch: 'robotics' }], unrest: { peru: 6 } } });
  happinessStage(g);
  const [spain, peru, france] = ['spain', 'peru', 'france'].map((id) => yearlyReport(g, 6, id));
  assert.deepEqual([spain.spying.stolen, spain.spying.stirred, spain.spying.unrest], [[{ from: 'france', subBranch: 'robotics', level: 1 }], [{ target: 'peru', points: 6 }], 0]);
  assert.ok(reportText(spain).includes('our agents raised unhappiness in peru: −6 happiness'));
  assert.deepEqual(peru.spying, { reports: [], caughtBy: [], caught: [], stolen: [], stirred: [], unrest: 6 });
  assert.ok(reportText(peru).includes('unrest from foreign agents: −6 happiness'));
  assert.deepEqual(france.spying, { reports: [], caughtBy: [], caught: [], stolen: [], stirred: [], unrest: 0 });
  for (const r of [peru, france]) assert.ok(!JSON.stringify(r).includes('spain') && !reportText(r).join().includes('spain'));
  assert.ok(!reportText(france).join().includes('foreign agents'));
});

test('wrong settings stop with an error', () => {
  for (const wrong of [{ unrestPerBudget: 0 }, { highestUnrest: 101 }, { theftPriceShare: -1 }, { turnsBetweenThefts: 0 }, { theftsPerTurn: 0.5 }]) {
    const g = newGame(1, { ...settings, spying: { ...settings.spying, ...wrong } } as unknown as Settings);
    assert.throws(() => spyActionStage(g), new RegExp(`^Error: spying\\.${Object.keys(wrong)[0]}`));
  }
});
