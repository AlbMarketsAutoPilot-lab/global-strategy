// The Military alliance, the duty to defend and wars with several enemies (Phase 12 step 9, sections 21 to 23 and 48), rule by rule.
// Whole games with many of them against separate models: wars-game.test.ts and atomic-bombs-game.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allyOf, type AllianceType } from '../src/game/alliance-terms.ts';
import { allianceStage } from '../src/game/alliances.ts';
import { calculate } from '../src/game/calclog.ts';
import { conquestStage } from '../src/game/conquest.ts';
import { defenceEmergencies, defenceReports, partAt } from '../src/game/generals.ts';
import { partnerTroops, publicData, reportOn, secretNumbers } from '../src/game/knowledge.ts';
import { makePeace, peaceStage } from '../src/game/peace.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { relationsStage } from '../src/game/relations.ts';
import { blocked } from '../src/game/sanctions.ts';
import { research } from '../src/game/science.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { newGame, type GameState, type War } from '../src/game/state.ts';
import { armySplit, firstDigit, frontsOf, lastStand, unitsAt } from '../src/game/war-terms.ts';
import { needOf, oilNextYear } from '../src/game/supplies.ts';
import { battleStage, declareStage, warOrderStage, type WarOrder } from '../src/game/wars.ts';
import type { CountryState, ForceKey } from '../src/game/world-turn1.ts';
import { playerView, warViews } from '../src/page/view.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (x: number, y: number, what = ''): void => assert.ok(Math.abs(x - y) < 1e-9 * Math.max(1, Math.abs(y)), `${what}: ${x}, expected ${y}`);
const each = { ground: 10, bombers: 3, drones: 3, airDefence: 3, destroyers: 3, battleships: 6, carriers: 6 };
const pairOf = (a: string, b: string): string => [a, b].sort().join('|');

function arm(c: CountryState, forces: Partial<Record<ForceKey, number>>): void {
  Object.assign(c.forces, { ground: 0, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 }, forces);
  c.military = Object.values(c.forces).reduce((n, x) => n + x, 0);
  const need = Object.entries(c.forces).reduce((n, [k, x]) => n + x * each[k as ForceKey], 0);
  c.jobs.unskilled.services -= need - c.jobs.unskilled.military;
  c.jobs.unskilled.military = need;
}
function ally(g: GameState, a: string, b: string, type: AllianceType = 'military'): void {
  g.alliances[pairOf(a, b)] = { type, status: 2, proposedBy: a, proposedTurn: g.turn, ends: 99, renewal: 0 };
  const [x, y] = pairOf(a, b).split('|');
  g.relations[`${x}|${y}`] = 60;
}
const declare = (g: GameState, from: string, to: string): string => declareStage(g, (id) => (id === from ? to : null))[0].refusal;
const warOf = (g: GameState, a: string, d: string): War => g.wars[`${a}|${d}`];
const order = (g: GameState, plans: Record<string, WarOrder>): Record<string, string> => Object.fromEntries(warOrderStage(g, (id) => plans[id] ?? null).map((r) => [r.countryId, r.refusal]));
/** The military ally has said yes to this attack last year (step 9c). */
function agreed(g: GameState, asker: string, target: string): void {
  const by = allyOf(g, asker, 'military') as string;
  g.warQuestions[`${asker}|${by}`] = { asker, ally: by, target, askedTurn: g.turn - 1, answeredTurn: g.turn - 1, status: 2 };
}
/** The game lets only one country attack another at a time (step 9b). These tests let several, so that a country has many fronts. */
const several = { ...settings, war: { ...settings.war, attackersAtOnce: 9 } } as unknown as Settings;
/** Peru attacks Chile, whose military ally is Argentina, and it is the start of turn 12. */
function helped(forces: Record<string, Partial<Record<ForceKey, number>>> = { peru: { ground: 6000 }, chile: { ground: 3000 }, argentina: { ground: 4000 } }): GameState {
  const g = newGame(1, several);
  g.turn = 11;
  ally(g, 'chile', 'argentina');
  assert.equal(declare(g, 'peru', 'chile'), '');
  g.turn = 12;
  for (const [id, f] of Object.entries(forces)) arm(get(g, id), f);
  for (const c of g.countries) c.stocks.oilKbd = 1e9;
  return g;
}

test('a military ally that is ahead adds half of the points a country itself spends on that military science, until it has caught up', () => {
  const points = (set: (g: GameState) => void, share: Record<string, number> = { land: 1, sea: 1 }): Record<string, number> => {
    const g = newGame(1);
    get(g, 'chile').research.share = { ...share };
    set(g);
    research(g, get(g, 'chile'), 20);
    return g.calcLog.entries.find((e) => e.rule === 'research')?.result as Record<string, number>;
  };
  const sum = (share: Record<string, number>): Record<string, number> => { const n = Object.values(share).reduce((x, y) => x + y, 0); return Object.fromEntries(Object.entries(share).map(([k, v]) => [k, v / n])); };
  const half = sum({ land: 1, sea: 1 });
  const alone = points(() => {}, half);
  near(alone.land, alone.sea);
  const ahead = (level: Record<string, number>, type: AllianceType = 'military') => (g: GameState) => { ally(g, 'chile', 'argentina', type); Object.assign(get(g, 'argentina').research.level, level); };
  const one = points(ahead({ land: 3 }), half);
  near(one.land, alone.land * 1.5, 'land'); near(one.sea, alone.sea, 'sea: the ally is not ahead'); near(one.fromAlly, alone.land / 2);
  assert.deepEqual(points(ahead({ land: 3 }, 'research'), half), alone, 'only a Military alliance');
  assert.deepEqual(points((g) => { ahead({ land: 3 })(g); get(g, 'chile').research.level.land = 3; }, half).fromAlly, undefined, 'it has caught up');
  assert.equal(points(ahead({ agriculture: 5 }), { agriculture: 1 }).fromAlly, undefined, 'civil sciences get nothing');
  assert.equal(points(ahead({ land: 3 }), { sea: 1 }).land, undefined, 'nothing without own points');
  // At the top speed the extra points take the place of own ones, which go to the other sciences.
  const g = newGame(1);
  ahead({ land: 3 })(g);
  get(g, 'chile').research.share = { ...half };
  research(g, get(g, 'chile'), 100_000);
  const lone = newGame(1);
  get(lone, 'chile').research.share = { ...half };
  research(lone, get(lone, 'chile'), 100_000);
  const [x, y] = [g, lone].map((s) => s.calcLog.entries.find((e) => e.rule === 'research')?.result as Record<string, number>);
  near(x.land, y.land, 'never faster than the top speed');
});

test('the duty to defend: the military ally joins at once, only if the alliance was in force; other allies do not', () => {
  const g = helped();
  assert.deepEqual([warOf(g, 'peru', 'chile').helper, warOf(g, 'peru', 'chile').helping], ['argentina', 1]);
  assert.equal(g.calcLog.entries.filter((e) => e.rule === 'warJoined').length, 1);
  assert.ok(blocked(g, get(g, 'peru'), get(g, 'argentina')), 'no trade between the attacker and the helper');
  assert.equal(declare(g, 'argentina', 'chile'), 'they are allies: the alliance must end first');
  relationsStage(g);
  assert.ok((g.relations['argentina|peru'] ?? 0) < 0, 'the attacker and the helper are enemies too');
  // The help goes on when the alliance is over, and the two still cannot turn on each other.
  delete g.alliances['argentina|chile'];
  assert.equal(declare(g, 'argentina', 'chile'), 'they fight side by side in a war');
  assert.equal(declare(g, 'chile', 'argentina'), 'they fight side by side in a war');
  assert.deepEqual(frontsOf(g, 'argentina').map((f) => [f.side, f.key]), [[2, 'peru|chile']]);

  for (const [type, status] of [['trade', 2], ['research', 2], ['noSpying', 2], ['military', 1]] as const) {
    const h = newGame(1);
    h.turn = 11;
    ally(h, 'chile', 'argentina', type);
    h.alliances['argentina|chile'].status = status;
    declare(h, 'peru', 'chile');
    assert.equal(warOf(h, 'peru', 'chile').helping, 0, `${type} ${status}`);
    // An alliance agreed during a war does not count for that war.
    h.alliances['argentina|chile'].status = 2; h.alliances['argentina|chile'].type = 'military';
    allianceStage(h);
    assert.equal(frontsOf(h, 'argentina').length, 0);
  }
  // The helper's own military ally is not called.
  const h = newGame(1);
  h.turn = 11;
  ally(h, 'chile', 'argentina');
  assert.equal(declare(h, 'bolivia', 'peru'), '');
  assert.equal(declare(h, 'peru', 'chile'), '', 'an attacked country may declare a war of its own');
  assert.equal(declare(h, 'peru', 'ecuador'), 'a country can lead only 1 war of its own at a time');
  agreed(h, 'argentina', 'bolivia');
  assert.equal(declare(h, 'argentina', 'bolivia'), '', 'a helper may declare its own war');
});

test('an ally that attacks another ally of mine loses its alliance with me, whatever the types, except a Military alliance; an old peace ends when a helper joins', () => {
  const g = newGame(1);
  g.turn = 11;
  ally(g, 'chile', 'argentina', 'trade');
  ally(g, 'peru', 'bolivia', 'trade');
  ally(g, 'chile', 'bolivia', 'research');
  assert.equal(declare(g, 'peru', 'chile'), '');
  assert.deepEqual(Object.keys(g.alliances).sort(), ['argentina|chile', 'bolivia|chile']);
  assert.equal(warOf(g, 'peru', 'chile').helping, 0, 'only a Military alliance calls');
  const h = newGame(1);
  h.turn = 11;
  ally(h, 'chile', 'argentina');
  h.peaces['peru|argentina'] = { first: 'peru', second: 'argentina', tribute: 1, sinceTurn: 9, left: 8, missed: 2 };
  assert.equal(declare(h, 'peru', 'chile'), '');
  assert.deepEqual(h.peaces, {});
});

test('the split: by the armies of the enemies in round numbers, or by order; ships only across the sea; at least half of a helper', () => {
  assert.deepEqual([0, 7, 14, 15, 149, 151, 2500, 9600].map(firstDigit), [0, 7, 10, 20, 100, 200, 3000, 10000]);
  const g = helped({ peru: { ground: 6000 }, chile: { ground: 3000 }, argentina: { ground: 4000, bombers: 100 }, bolivia: { ground: 2100 } });
  near(armySplit(g, 'argentina')['peru|chile'], 0.5, 'a mere helper');
  assert.deepEqual(armySplit(g, 'peru'), {}, 'one front of its own');
  assert.equal(declare(g, 'bolivia', 'chile'), '');
  const split = armySplit(g, 'chile');
  near(split.peru, 6000 / 8000); near(split.bolivia, 2000 / 8000);
  agreed(g, 'argentina', 'bolivia');
  assert.equal(declare(g, 'argentina', 'bolivia'), '', 'now the helper has a war of its own');
  // It helps Chile against both, Bolivia's army counts at each of its fronts; no least share any more.
  const three = armySplit(g, 'argentina');
  near(three.bolivia, 0.2); near(three['bolivia|chile'], 0.2); near(three['peru|chile'], 0.6);
  near(armySplit(g, 'argentina', { bolivia: 0.9 })['peru|chile'], 0.075);
  assert.equal(order(g, { chile: { plan: 'strongDefence', fronts: { peru: { army: 0.9 } } } }).chile, '');
  const at = (id: string, key: string) => unitsAt(g, id, { ...get(g, id).forces }, frontsOf(g, id).find((f) => f.key === key) as never);
  assert.deepEqual([at('chile', 'peru').ground, at('chile', 'bolivia').ground, at('chile', 'argentina|bolivia').ground], [2700, 150, 150], 'Chile also fights beside Argentina against Bolivia');
  // Ships go to the war across the sea in full.
  const [a, b] = (() => { const s = newGame(1, several); const c = s.countries.find((x) => x.data.coastal && x.landNeighbours.length > 0 && x.seaNeighbours.length > 0) as CountryState; return [c, s]; })();
  b.turn = 11;
  const [land, sea] = [a.landNeighbours[0].id, a.seaNeighbours[0].id];
  assert.equal(declare(b, land, a.data.id), ''); assert.equal(declare(b, sea, a.data.id), '');
  const units = { ground: 100, bombers: 0, drones: 0, airDefence: 0, destroyers: 40, battleships: 0, carriers: 0 };
  const parts = Object.fromEntries(frontsOf(b, a.data.id).map((f) => [f.key, unitsAt(b, a.data.id, units, f, { [land]: 0.75, [sea]: 0.25 })]));
  assert.deepEqual([parts[land].ground, parts[land].destroyers, parts[sea].ground, parts[sea].destroyers], [75, 0, 25, 40]);
});

test('orders for single fronts: a plan and a part of the army each; what is impossible is refused with a reason', () => {
  const g = helped({ peru: { ground: 6000 }, chile: { ground: 3000 }, argentina: { ground: 4000, bombers: 10 }, bolivia: { ground: 2000 } });
  assert.equal(declare(g, 'bolivia', 'chile'), '');
  const say = (id: string, o: WarOrder): string => order(g, { [id]: o })[id];
  const plan = 'strongDefence' as const;
  assert.equal(say('chile', { plan, fronts: { bolivia: { plan: 'fastAttack' } } }), '');
  assert.equal(say('chile', { plan, fronts: { brazil: { army: 0.5 } } }), 'there is no front brazil');
  assert.equal(say('chile', { plan, fronts: { peru: { army: 0.7 }, bolivia: { army: 0.4 } } }), 'the shares of the army at all fronts are more than 1 together');
  assert.equal(say('chile', { plan, fronts: { peru: { army: 0 }, bolivia: { army: 0 } } }), 'the army must fight somewhere');
  assert.equal(say('chile', { plan, fronts: { peru: { army: 0.1 }, bolivia: { army: 0.1 } } }), '', 'a country with a war of its own has no least part');
  assert.equal(say('chile', { plan, spaceAttack: 0, bombs: { peru: 1 } }), 'only 0 atomic bombs are there');
  Object.assign(get(g, 'chile'), { atomicBombs: 2 }); arm(get(g, 'chile'), { ground: 3000, bombers: 5 });
  assert.equal(say('chile', { plan, bombs: 1 }), 'the order must say which enemy');
  assert.equal(say('chile', { plan, bombs: { argentina: 1 } }), 'argentina is no enemy');
  assert.equal(say('chile', { plan, bombs: { peru: 1, bolivia: 2 } }), 'only 2 atomic bombs are there');
  assert.equal(say('argentina', { plan, fronts: { 'peru|chile': { army: 0.3 }, 'bolivia|chile': { army: 0.19 } } }), 'whoever fights beside an ally must send at least 50% of its forces');
  assert.equal(say('argentina', { plan, fronts: { 'peru|chile': { attack: { ground: 1.1 } } } }), 'the share of ground that attacks must be from 0 to 1: 1.1');
  assert.equal(say('argentina', { plan, fronts: { 'peru|chile': { plan: 'fastAttack' } } }), 'chile chooses the plan of its war');
  assert.equal(say('argentina', { plan, fronts: { 'peru|chile': { army: 1 } } }), '');
});

test('helper troops: only half of them, no bonus at home, they cross the border only by order; without an army it is still in the war', () => {
  const fightIt = (plans: Record<string, WarOrder>, forces?: Parameters<typeof helped>[0]) => {
    const g = helped(forces);
    for (const r of Object.values(order(g, plans))) assert.equal(r, '');
    battleStage(g);
    const of = (id: string) => g.calcLog.entries.find((e) => e.rule === 'battleLosses' && e.subject === id);
    return { g, of, front: warOf(g, 'peru', 'chile').front };
  };
  const attack = { peru: { plan: 'fastAttack' as const } };
  const alone = fightIt(attack, { peru: { ground: 6000 }, chile: { ground: 3000 } });
  const both = fightIt(attack);
  assert.ok(both.front < alone.front, `the help must count: ${both.front} and ${alone.front}`);
  assert.equal(both.of('argentina')?.inputs.ground, 2000);
  assert.equal(alone.of('argentina')?.inputs.ground ?? 0, 0);
  // Chile attacks: the helper stays at home without an order and comes along with one.
  const counter = { chile: { plan: 'fastAttack' as const } };
  const forces = { peru: { ground: 1000 }, chile: { ground: 6000 }, argentina: { ground: 4000 } };
  const home = fightIt(counter, forces);
  const along = fightIt({ ...counter, argentina: { plan: 'strongDefence', fronts: { 'peru|chile': { attack: { ground: 1 } } } } }, forces);
  assert.equal(home.of('argentina')?.result.groundLost ?? 0, 0); assert.ok((along.of('argentina')?.result.groundLost ?? 0) > 0);
  assert.deepEqual([get(home.g, 'argentina').warYears, get(along.g, 'argentina').warYears], [0, 1], 'only those on the attack get tired');
  assert.equal(get(both.g, 'chile').warYears, 0);
});

test('peace: only the two decide, the helper goes home with 10 turns without war and pays and gets nothing', () => {
  const g = helped();
  warOf(g, 'peru', 'chile').front = 0.6;
  const said = peaceStage(g, (id) => (id === 'argentina' ? { offer: [{ to: 'peru', tribute: true }] } : null));
  assert.equal(said.find((r) => r.countryId === 'argentina')?.refusal, 'only the attacker and the attacked country decide on peace, not their allies');
  get(g, 'argentina').warPlan = 3;
  makePeace(g, warOf(g, 'peru', 'chile'), 'chile', 'chile', 'test');
  assert.deepEqual(g.wars, {});
  assert.equal(get(g, 'argentina').warPlan, 0);
  const list = Object.values(g.peaces).map((p) => [p.first, p.second, p.tribute, p.left]);
  assert.deepEqual(list, [['peru', 'argentina', 0, 10], ['chile', 'peru', 1, 10]]);
  assert.notEqual(declare(g, 'argentina', 'peru'), '');
  // Who still has another war keeps its plan.
  const h = helped();
  assert.equal(declare(h, 'bolivia', 'chile'), '');
  for (const id of ['peru', 'chile', 'argentina', 'bolivia']) get(h, id).warPlan = 2;
  makePeace(h, warOf(h, 'peru', 'chile'), null, 'chile', 'test');
  assert.deepEqual(['peru', 'chile', 'argentina', 'bolivia'].map((id) => get(h, id).warPlan), [0, 2, 2, 2]);
});

test('conquest: all lost land together makes a country fall; the enemy of its oldest war gets it, however much others took; never the helper', () => {
  const three = (front: { peru: number; bolivia: number }): GameState => {
    const g = helped({});
    assert.equal(declare(g, 'bolivia', 'chile'), '');
    warOf(g, 'peru', 'chile').front = front.peru; warOf(g, 'bolivia', 'chile').front = front.bolivia;
    conquestStage(g);
    return g;
  };
  assert.equal(three({ peru: 0.3, bolivia: 0.69 }).conquered.chile, undefined, '99% lost');
  const by = (f: { peru: number; bolivia: number }): string => three(f).conquered.chile.by;
  assert.equal(by({ peru: 0.4, bolivia: 0.6 }), 'peru'); assert.equal(by({ peru: 0.6, bolivia: 0.4 }), 'peru'); assert.equal(by({ peru: 0, bolivia: 1 }), 'peru', 'even without any land');
  const g = three({ peru: 0.4, bolivia: 0.6 });
  assert.deepEqual(g.wars, {}); assert.equal(frontsOf(g, 'argentina').length, 0);
  assert.ok(Object.values(g.peaces).some((p) => p.second === 'argentina' && p.first === 'peru'));
  // The attacker falls: the attacked country gets it.
  const h = helped();
  warOf(h, 'peru', 'chile').front = -1;
  conquestStage(h);
  assert.equal(h.conquered.peru.by, 'chile');
  // Two in one year: the one that lost more falls first and conquers nobody.
  const lost = (id: string, front: number, from: string, wars: Record<string, number> = {}): GameState => {
    const s = helped({});
    assert.equal(declare(s, from, id), '');
    warOf(s, from, id).front = front;
    for (const [key, x] of Object.entries(wars)) { const [a, d] = key.split('|'); if (s.wars[key] === undefined) assert.equal(declare(s, a, d), ''); s.wars[key].front = x; }
    conquestStage(s);
    return s;
  };
  const more = lost('peru', 1, 'ecuador', { 'peru|chile': 0.6, 'bolivia|chile': 0.6 });
  assert.deepEqual(Object.keys(more.conquered).sort(), ['chile', 'peru'], 'Chile lost more and falls first, to the older war');
  assert.equal(more.conquered.chile.conqueror, 'peru');
  const equal = lost('chile', 1, 'bolivia', { 'peru|chile': -1 });
  assert.equal(equal.conquered.peru?.conqueror, 'chile', 'equal: the one that declared the war falls first');
  assert.equal(equal.conquered.chile.by, 'bolivia');
  // The helper falls in a war of its own: it only stops helping.
  const x = helped({});
  assert.equal(declare(x, 'bolivia', 'argentina'), '');
  warOf(x, 'bolivia', 'argentina').front = 1;
  conquestStage(x);
  assert.equal(x.conquered.argentina.by, 'bolivia');
  assert.equal(warOf(x, 'peru', 'chile').helping, 0);
  assert.equal(frontsOf(x, 'bolivia').length, 0);
});

test('the last stand: only the attacked country, only with three waves lost in all, only against those that attacked it', () => {
  const g = helped({});
  assert.equal(declare(g, 'bolivia', 'chile'), '');
  warOf(g, 'peru', 'chile').front = 0.5; warOf(g, 'bolivia', 'chile').front = 0.24;
  assert.equal(lastStand(g, 'chile'), false);
  warOf(g, 'bolivia', 'chile').front = 0.25;
  assert.equal(lastStand(g, 'chile'), true);
  assert.deepEqual(['peru', 'bolivia', 'argentina'].map((t) => lastStand(g, 'chile', t)), [true, true, false]);
  assert.equal(lastStand(g, 'argentina'), false); assert.equal(lastStand(g, 'peru'), false);
  // A helper in its own last stand has it only against its own attacker.
  assert.equal(declare(g, 'brazil', 'argentina'), '');
  warOf(g, 'brazil', 'argentina').front = 0.8;
  assert.deepEqual(['brazil', 'peru'].map((t) => lastStand(g, 'argentina', t)), [true, false]);
});

test('atomic bombs: when one of two partners is struck both answer without a price; a first strike of the attacked country sends its helper home', () => {
  const strikes = (bombs: Record<string, Record<string, number>>, answer: Record<string, number>): { g: GameState; list: string[] } => {
    const g = helped({ peru: { ground: 100, bombers: 100 }, chile: { ground: 100, bombers: 100 }, argentina: { ground: 100, bombers: 100 } });
    for (const id of ['peru', 'chile', 'argentina']) Object.assign(get(g, id), { atomicBombs: 5, retaliation: answer[id] ?? 0 });
    for (const x of Object.values(order(g, Object.fromEntries(Object.entries(bombs).map(([id, b]) => [id, { plan: 'strongDefence' as const, bombs: b }]))))) assert.equal(x, '');
    battleStage(g);
    return { g, list: Object.values(g.bombings).map((b) => `${b.by} ${b.target} ${b.launched} ${b.answer}`).sort() };
  };
  const all = { chile: 2, argentina: 3 };
  for (const target of ['chile', 'argentina']) {
    const { g, list } = strikes({ peru: { [target]: 1 } }, all);
    assert.deepEqual(list, ['argentina peru 3 true', 'chile peru 2 true', `peru ${target} 1 false`], target);
    assert.deepEqual(['peru', 'chile', 'argentina'].map((id) => get(g, id).embargoUntil > 0), [true, false, false], 'only the first user pays');
    assert.equal(warOf(g, 'peru', 'chile').helping, 1);
  }
  const first = strikes({ chile: { peru: 1 } }, { peru: 4 });
  assert.deepEqual(first.list, ['chile peru 1 false', 'peru chile 4 true'], 'only the one that struck is answered');
  assert.equal(warOf(first.g, 'peru', 'chile').helping, 0);
  assert.deepEqual(first.g.alliances, {});
  const byHelper = strikes({ argentina: { peru: 1 } }, {});
  assert.equal(warOf(byHelper.g, 'peru', 'chile').helping, 1, 'the duty to defend stays, also for a helper that struck first');
});

test('missiles and supplies with several fronts: shared like the bombers; oil for next year by the armies of now', () => {
  const g = helped({ peru: { ground: 3000, bombers: 100 }, chile: { ground: 3000, bombers: 100 }, bolivia: { ground: 3000 } });
  assert.equal(declare(g, 'bolivia', 'chile'), '');
  warOf(g, 'bolivia', 'chile').sinceTurn = 11;
  get(g, 'chile').research.level.space = 3;
  const c = get(g, 'chile');
  c.budgetEfficiency = 1; c.money = 1e12; c.budget.defence = 40 * g.settings.war.missiles.price;
  order(g, { chile: { plan: 'strongDefence', missiles: true }, peru: { plan: 'fastAttack' }, bolivia: { plan: 'fastAttack' } });
  battleStage(g);
  const own = g.calcLog.entries.filter((e) => e.rule === 'battleLosses' && e.subject === 'chile');
  assert.deepEqual(own.map((e) => e.inputs.bombers), [50, 50]);
  for (const e of own) near(e.inputs.missiles, 0.4, 'the share of the bombers with missiles is the same at both fronts');

  // Chile, on Peruvian land, is attacked by Bolivia too: a part of its army must stand there next year, and that part needs no oil.
  const h = helped({ peru: { ground: 3000 }, chile: { ground: 4000 }, bolivia: { ground: 1000 } });
  warOf(h, 'peru', 'chile').front = -0.3;
  order(h, {});
  const before = oilNextYear(h, get(h, 'chile'));
  assert.equal(declare(h, 'bolivia', 'chile'), '');
  assert.equal(before, Math.ceil(needOf(h, [{ units: { ...get(h, 'chile').forces }, sea: false }]).oil - 1e-9));
  assert.equal(oilNextYear(h, get(h, 'chile')), Math.ceil(needOf(h, [{ units: { ...get(h, 'chile').forces, ground: 3000 }, sea: false }]).oil - 1e-9));
});

test('what is known: the help is public, the split only for spies, and partners see each other only at their front', () => {
  const g = helped();
  order(g, { peru: { plan: 'fastAttack' }, argentina: { plan: 'strongDefence', fronts: { 'peru|chile': { army: 0.75 } } } });
  assert.equal(publicData(g, 'chile').wars[0].helper, 'argentina');
  assert.deepEqual(partnerTroops(g, 'chile', warOf(g, 'peru', 'chile'))?.forces.ground, 3000);
  assert.deepEqual(partnerTroops(g, 'argentina', warOf(g, 'peru', 'chile')), { id: 'chile', forces: { ...get(g, 'chile').forces } });
  assert.equal(partnerTroops(g, 'peru', warOf(g, 'peru', 'chile')), null);
  assert.equal(reportOn(g, 'peru', 'argentina'), null);
  near(partAt(g, 'argentina', warOf(g, 'peru', 'chile'), null), 0.5, 'without spies the least share');
  calculate(g, { rule: 'spyingAttempt', section: 'test', subject: 'peru', inputs: {}, result: { 'success.argentina': 1, ...secretNumbers(g, get(g, 'argentina')) } });
  near(partAt(g, 'argentina', warOf(g, 'peru', 'chile'), reportOn(g, 'peru', 'argentina')), 0.75, 'with spies the real one');
});

test('the Minister of Defence: "our ally is attacked, we must join", and one report for each war', () => {
  const g = helped();
  const news = (id: string) => defenceEmergencies(g, id).filter((e) => ['declared', 'allyAttacked'].includes(e.what)).map((e) => [e.what, e.about, e.ally]);
  assert.deepEqual(news('argentina'), [['allyAttacked', 'peru', 'chile']]);
  assert.deepEqual(news('chile'), [['declared', 'peru', undefined]]);
  assert.deepEqual(news('peru'), []);
  assert.equal(declare(g, 'bolivia', 'chile'), '');
  order(g, { peru: { plan: 'fastAttack' } });
  battleStage(g);
  g.turn = 13;
  const reports = (id: string) => defenceReports(g, id).map((r) => [r.war.enemy, r.war.helps]);
  assert.deepEqual(reports('chile'), [['peru', ''], ['bolivia', '']]);
  assert.deepEqual(reports('argentina'), [['peru', 'chile'], ['bolivia', 'chile']]);
  assert.deepEqual(reports('brazil'), []);
  warOf(g, 'peru', 'chile').front = 0.4; warOf(g, 'bolivia', 'chile').front = 0.36;
  const seen = yearlyReport(g, 12, 'chile');
  assert.deepEqual(defenceEmergencies(g, 'chile', { ...seen, wars: seen.wars.map((w, i) => ({ ...w, ownLost: [0.4, 0.36][i], ownWaves: 1 })) }).filter((e) => e.what === 'capital').map((e) => e.about), ['peru'], 'three waves lost in all; the one that took most is named');
  const year = yearlyReport(g, 12, 'chile');
  assert.equal(year.wars[0].helper, 'argentina');
  assert.equal(year.wars[0].partner?.fought.ground, 2000);
  assert.match(reportText(yearlyReport(g, 12, 'argentina')).join('\n'), /we help chile against peru/i);
  assert.equal(yearlyReport(g, 12, 'peru').wars[0].partner, null, 'an enemy does not learn what the helper lost');
});

test('the test page: every front in the own window, a warning before a war, partner troops, and no secrets of the enemy', () => {
  const g = helped();
  const view = (id: string) => playerView(g, { id, orders: {} as never, refused: [] }) as NonNullable<ReturnType<typeof playerView>>;
  delete g.wars['peru|chile'];
  assert.match(view('peru').declareWarning.chile, /Argentina has a Military alliance with it/);
  assert.equal(view('peru').declareWarning.bolivia, '');
  const h = helped();
  assert.equal(declare(h, 'bolivia', 'chile'), '');
  const see = (id: string) => (playerView(h, { id, orders: {} as never, refused: [] }) as NonNullable<ReturnType<typeof playerView>>).wars.map((w) => [w.enemy, w.helps, w.helper]);
  assert.deepEqual(see('chile'), [['peru', '', 'argentina'], ['bolivia', '', 'argentina']]);
  assert.deepEqual(see('argentina'), [['peru', 'chile', ''], ['bolivia', 'chile', '']]);
  const war = (viewer: string) => warViews(h, viewer).find((w) => w.attacker === 'peru');
  assert.notEqual(war('chile')?.armies.helper, null);
  assert.equal(war('peru')?.armies.helper, null, 'the attacker has no report on the helper');
});

test('a peace holds also while the two still face each other in the war of an ally', () => {
  // Argentina helps Chile against Bolivia and attacks Bolivia itself; after their own peace it still helps, but nobody can declare that war again.
  const g = helped();
  assert.equal(declare(g, 'bolivia', 'chile'), '');
  agreed(g, 'argentina', 'bolivia');
  assert.equal(declare(g, 'argentina', 'bolivia'), '');
  makePeace(g, warOf(g, 'argentina', 'bolivia'), null, 'bolivia', 'test');
  assert.equal(warOf(g, 'bolivia', 'chile').helping, 1);
  assert.match(declare(g, 'argentina', 'bolivia'), /there is peace/);
  (g.settings.war as { ownWars: number }).ownWars = 3;
  assert.match(declare(g, 'bolivia', 'argentina'), /there is peace/);
  makePeace(g, warOf(g, 'bolivia', 'chile'), null, 'chile', 'test');
  assert.equal(Object.keys(g.peaces).filter((k) => k.includes('argentina') && k.includes('bolivia')).length, 1, 'the older peace goes on, no second one');
});
