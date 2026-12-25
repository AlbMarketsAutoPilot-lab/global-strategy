// Atomic bombs (Phase 12 step 8, sections 47 to 49): price, science, orders, what arrives, the damage, retaliation, what a user pays, who knows it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bombsFall, harvestStage, retaliationStage } from '../src/game/bombs.ts';
import { leftAfter, strike, userPenalty, worldHarvest } from '../src/game/bomb-terms.ts';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { conquestStage } from '../src/game/conquest.ts';
import { materialOrders } from '../src/game/forces.ts';
import { defenceEmergencies, defenceReport } from '../src/game/generals.ts';
import { happinessStage } from '../src/game/happiness.ts';
import { knownAbout, publicData, satelliteView, secretNumbers } from '../src/game/knowledge.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { economyStage } from '../src/game/production.ts';
import { farmOutputLimits } from '../src/game/farming.ts';
import { blocked, blockedGood, blockedPairs, blockReason } from '../src/game/sanctions.ts';
import { offerRefusal, paused } from '../src/game/deals.ts';
import { spyingStage } from '../src/game/spying.ts';
import { tradeStage } from '../src/game/trade.ts';
import { relationsStage } from '../src/game/relations.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { satelliteStage, satelliteUpkeepStage } from '../src/game/satellites.ts';
import { settings } from '../src/game/settings.ts';
import { newGame, type Bombing, type GameState } from '../src/game/state.ts';
import { newEmergencies, type Player } from '../src/dev/player.ts';
import { calculate } from '../src/game/calclog.ts';
import { battleStage, declareStage, warOrderStage, type WarOrder } from '../src/game/wars.ts';
import { ready } from '../src/game/war-terms.ts';
import type { CountryState, ForceKey } from '../src/game/world-turn1.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (x: number, y: number, what = ''): void => assert.ok(Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(y)), `${what}: ${x}, expected ${y}`);
const heads = { ground: 10, bombers: 3, drones: 3, airDefence: 3, destroyers: 3, battleships: 6, carriers: 6 };
const arm = (c: CountryState, forces: Partial<CountryState['forces']>): void => {
  Object.assign(c.forces, { ground: 0, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 }, forces);
  c.military = Object.values(c.forces).reduce((n, x) => n + x, 0);
  const need = Object.entries(c.forces).reduce((n, [k, x]) => n + x * heads[k as ForceKey], 0);
  c.jobs.unskilled.services -= need - c.jobs.unskilled.military;
  c.jobs.unskilled.military = need;
};
/** Peru at war with Chile, turn 12, both with bombers and bombs; nobody has air science, so that the numbers are easy. */
function atWar(peru = 5, chile = 5): GameState {
  const g = newGame(1);
  for (const [id, n] of [['peru', peru], ['chile', chile]] as const) { const c = get(g, id); arm(c, { ground: 1000, bombers: 100 }); c.atomicBombs = n; }
  g.turn = 11;
  assert.equal(declareStage(g, (id) => (id === 'peru' ? 'chile' : null))[0].refusal, '');
  g.turn = 12;
  return g;
}
const stay: WarOrder = { plan: 'strongDefence', attack: { ground: 0, bombers: 0 } };
const war = (g: GameState, orders: Record<string, WarOrder>): string[] => { const out = warOrderStage(g, (id) => orders[id] ?? (Object.keys(g.wars)[0].split('|').includes(id) ? stay : null)).filter((r) => r.refusal !== '').map((r) => r.refusal); battleStage(g); return out; };
const entries = (g: GameState, rule: string) => g.calcLog.entries.filter((e) => e.rule === rule);
const used = (g: GameState, turn: number, by: string, arrived: number, more: Partial<Bombing> = {}): void => { g.bombings[`${turn}|${by}|x`] = { by, target: 'x', turn, launched: arrived + 3, arrived, answer: false, survival: false, ...more }; };

test('an order needs Air 8 and Military space 8 and a whole number; 5 billion each and 500 million upkeep, without which it is lost', () => {
  const g = newGame(1);
  const c = get(g, 'peru');
  const order = (n: number): string => satelliteStage(g, (id) => (id === 'peru' ? n : null), 'atomic')[0].refusal;
  c.research.level.space = 8; c.research.level.air = 7;
  assert.match(order(1), /atomic bombs need Air level 8/);
  c.research.level.space = 7; c.research.level.air = 8;
  assert.match(order(1), /atomic bombs need Military space level 8/);
  c.research.level.space = 8;
  for (const bad of [-1, 0.5, NaN]) assert.match(order(bad), /atomic bombs must be a whole number/);
  assert.equal(order(3), '');
  assert.equal(c.atomicBombGoal, 3);
  assert.equal(settings.atomicBombs.price, 5_000_000_000);
  for (const [money, kept] of [[1_500_000_000, 3], [1_499_999_999, 2], [499_999_999, 0]]) {
    c.atomicBombs = 3; c.money = money;
    satelliteUpkeepStage(g);
    assert.deepEqual([c.atomicBombs, c.money], [kept, money - kept * 500_000_000]);
  }
});

test('one is built with 2,000 uranium that power plants leave alone, before the forces and after satellites; the uranium of the next is bought', () => {
  const build = (budget: number, uranium: number, more: (c: CountryState) => void = () => {}): GameState => {
    const g = newGame(1);
    const c = get(g, 'france');
    c.departmentShares.defence = 0.5; c.nationalIncome = 40_000_000_000; c.budgetEfficiency = 1;
    Object.assign(c.research.level, { air: 8, space: 8, semiconductors: 2 });
    c.atomicBombGoal = 9; c.stocks.uraniumTu = uranium;
    c.money = c.budget.defence = budget;
    c.capital.energy = 1e9; c.capital.industry = 1e9; c.jobs.unskilled.services -= 2_000_000; c.jobs.unskilled.industry = 1_000_000; c.jobs.unskilled.energy = 1_000_000;
    for (const r of ['ironOreKt', 'copperKt', 'bauxiteKt', 'forestKm2'] as const) c.stocks[r] = 1e7;
    more(c);
    economyStage(g);
    return g;
  };
  const both = build(11_000_000_000, 4000);
  assert.equal(get(both, 'france').atomicBombs, 2);
  assert.equal(both.ledger.moves.filter((m) => m.from === 'france.money' && m.reason === 'new atomic bombs' && m.department === 'defence').reduce((n, m) => n + m.amount, 0), 10_000_000_000);
  assert.ok((get(both, 'france').forces.ground ?? 0) >= 0);
  // The power plants found the uranium taken: they never burn what a bomb needs.
  const kept = entries(both, 'resourceUse').find((e) => e.subject === 'france' && e.inputs.uraniumTuKept !== undefined);
  assert.equal(kept?.inputs.uraniumTuKept, 4000);
  assert.equal(get(build(11_000_000_000, 1999), 'france').atomicBombs, 0, 'one unit of uranium is missing');
  assert.equal(get(build(4_999_999_999, 4000), 'france').atomicBombs, 0, 'one unit of money is missing');
  // Satellites come first: with 7 billion one satellite is built and no bomb.
  const first = build(6_500_000_000, 4000, (c) => { c.milSatelliteGoal = 1; Object.assign(c.stocks, { rareEarthsT: 1e6, lithiumT: 1e6, bauxiteKt: 1e6, oilKbd: 1e6 }); });
  assert.deepEqual([get(first, 'france').milSatellites, get(first, 'france').atomicBombs], [1, 0]);
  // The money of a satellite is kept back also when it is built next year only, and the forces get what is left after the bombs.
  const later = build(6_000_000_000, 4000, (c) => { c.milSatelliteGoal = 1; });
  assert.deepEqual([get(later, 'france').atomicBombs, get(build(5_020_000_000, 4000), 'france').atomicBombs], [1, 1]);
  assert.deepEqual([0, 1].map((n) => get(build(5_000_000_000, 4000, (c) => { c.milSatelliteGoal = n; }), 'france').atomicBombs), [1, 0], 'the materials of the satellite are paid first');
  const spent = (g: GameState): number => g.ledger.moves.filter((m) => m.from === 'france.money').reduce((n, m) => n + m.amount, 0);
  assert.ok(spent(build(5_020_000_000, 4000)) <= 5_020_000_000);
  // Next year's bombs are planned with the money that next year's satellites leave.
  const rich = (goal: number): number => entries(build(9_000_000_000, 4000, (c) => { c.milSatelliteGoal = goal; }), 'atomicBombsBuilt')[0].result.forNextYear;
  assert.ok(rich(5) < rich(0), `${rich(5)} < ${rich(0)}`);
  // Next year's uranium: a quarter more than needed.
  const next = build(9_000_000_000, 2000, (c) => { c.jobs.unskilled.services -= 2_000_000; c.jobs.unskilled.military = 2_000_000; Object.assign(c.stocks, { rareEarthsT: 1e7, oilKbd: 1e7 }); });
  const n = entries(next, 'atomicBombsBuilt')[0].result.forNextYear;
  assert.ok(n >= 1);
  assert.ok(entries(next, 'forcesBuilt').some((e) => e.subject === 'france' && e.result.ground > 0), 'the forces get the rest');
  assert.ok(get(next, 'france').budget.defence >= 2000 * n * 1.25 * (next.prices.uraniumTu as number), 'and leave the money for the uranium');
  const wanted = materialOrders(next).filter((o) => o.countryId === 'france' && o.resource === 'uraniumTu').reduce((x, o) => x + o.amount, 0);
  assert.equal(wanted, Math.ceil(2000 * n * 1.25) - get(next, 'france').stocks.uraniumTu);
});

test('what arrives: air defence stops at most 10%, five satellites a quarter of the rest, then whole bombs', () => {
  const on = (bombs: number, bombers: number, defence: number, satellites: number): number => strike(bombs, bombers, defence, satellites, settings).arrived;
  assert.equal(on(20, 100, 0, 0), 20);
  assert.equal(on(20, 100, 1e12, 0), 18);
  near(strike(20, 100, 300, 0, settings).shot, 0.075);
  assert.deepEqual([1, 2, 5, 9].map((n) => on(20, 100, 0, n)), [19, 18, 15, 15]);
  assert.equal(on(20, 100, 1e12, 5), 14); // 20 × 0.9 × 0.75 = 13.5
  assert.equal(on(1, 1, 1e12, 5), 1);
  assert.equal(on(0, 100, 0, 0), 0);
});

test('one bomb: 30% of the forces with their soldiers, 10% of the workers outside farms, 3% of children and elderly, 30% of the economy; farms stay', () => {
  for (const n of [1, 3]) {
    const g = atWar(n, 0);
    const c = get(g, 'chile');
    Object.assign(c.capital, { industry: 1_000_000_000, agriculture: 500_000_000, services: 7 }); c.infrastructure = 3_000_000_000; c.extractionCapacity.copperKt = 1000;
    c.jobs.skilled.students = 1000; c.jobs.skilled.services -= 1000; c.education.expert = { 3: 1000 };
    const was = structuredClone(c);
    const [money, calcs] = [snapshot(g), calcSnapshot(g)];
    assert.deepEqual(war(g, { peru: { ...stay, bombs: n } }), []);
    const left = (share: number): number => (n === 1 ? 1 - share : (1 - share) ** 3);
    assert.equal(c.forces.ground, Math.round(1000 * left(0.3)));
    assert.equal(c.forces.bombers, Math.round(100 * left(0.3)));
    assert.equal(c.military, c.forces.ground + c.forces.bombers);
    const soldiers = (1000 - c.forces.ground) * 10 + (100 - c.forces.bombers) * 3;
    assert.equal(c.jobs.unskilled.military, was.jobs.unskilled.military - soldiers);
    let workers = 0;
    for (const k of ['unskilled', 'skilled', 'expert'] as const) for (const [place, before] of Object.entries(was.jobs[k])) {
      const now = c.jobs[k][place as 'services'];
      if (place === 'military') continue;
      assert.equal(now, place === 'agriculture' ? before : Math.round(before * left(0.1)), `${k} ${place}`);
      workers += before - now;
    }
    assert.ok(workers > 0);
    assert.equal(c.people.workingAge, was.people.workingAge - soldiers - Math.round(workers / 0.7));
    assert.equal(c.people.children, Math.round(was.people.children * left(0.03)));
    assert.equal(c.people.elderly, Math.round(was.people.elderly * left(0.03)));
    assert.equal(Object.values(c.education.expert).reduce((a, b) => a + b, 0), c.jobs.skilled.students);
    assert.equal(c.capital.industry, Math.round(1_000_000_000 * left(0.3)));
    assert.equal(c.capital.agriculture, 500_000_000, 'nobody bombs farms');
    assert.equal(c.infrastructure, Math.round(3_000_000_000 * left(0.3)));
    assert.equal(c.extractionCapacity.copperKt, Math.round(1000 * left(0.3)));
    assert.equal(get(g, 'peru').atomicBombs, 0);
    assert.deepEqual([checkLedger(money, g), checkCalcLog(calcs, g)], [[], []]);
    g.turn++;
    harvestStage(g);
    assert.equal(c.harvest, n === 1 ? 1 : 0.99, 'only the third bomb touches food, everywhere');
    assert.equal(get(g, 'france').harvest, c.harvest);
  }
});

test('an order needs bombs and bombers; those built this year wait; a missing soldier keeps a bomb at home', () => {
  const order = (bombs: number, change: (c: CountryState) => void = () => {}): string[] => { const g = atWar(3, 0); change(get(g, 'peru')); return war(g, { peru: { ...stay, bombs } }); };
  assert.deepEqual(order(3), []);
  assert.match(order(4)[0], /only 3 atomic bombs/);
  assert.match(order(3, (c) => arm(c, { ground: 1000, bombers: 2 }))[0], /only 2 bombers/);
  for (const bad of [-1, 1.5]) assert.match(order(bad)[0], /whole number/);
  const g = atWar(3, 0);
  get(g, 'peru').jobs.unskilled.military = 0; get(g, 'peru').jobs.unskilled.services += 10_300;
  war(g, { peru: { ...stay, bombs: 3 } });
  assert.deepEqual([get(g, 'peru').atomicBombs, Object.keys(g.bombings).length, entries(g, 'atomicStrike').length], [3, 0, 0]);
  const h = atWar(3, 0);
  warOrderStage(h, (id) => (id === 'peru' ? { ...stay, bombs: 3 } : id === 'chile' ? stay : null));
  calculate(h, { rule: 'atomicBombsBuilt', section: 'test', subject: 'peru', inputs: {}, result: { built: 2 } });
  battleStage(h);
  assert.equal(get(h, 'peru').atomicBombs, 2, 'only the old one starts');
  // Bombers built this year carry nothing, and after heavy losses no number falls below 0.
  const n = atWar(3, 0);
  warOrderStage(n, (id) => (id === 'peru' ? { ...stay, bombs: 3 } : id === 'chile' ? stay : null));
  calculate(n, { rule: 'forcesBuilt', section: 'test', subject: 'peru', inputs: {}, result: { bombers: 98 } });
  battleStage(n);
  assert.equal(get(n, 'peru').atomicBombs, 1, 'two old bombers');
  assert.equal(ready(n, get(n, 'peru'), { bombers: 1e6 }).bombers, 0);
  // At peace nothing starts.
  const p = newGame(1); p.turn = 12; get(p, 'peru').atomicBombs = 3; arm(get(p, 'peru'), { bombers: 9 });
  assert.match(warOrderStage(p, (id) => (id === 'peru' ? { ...stay, bombs: 1 } : null))[0].refusal, /not at war/);
});

test('retaliation: a standing order that starts in the same year, also when nothing arrives; both sides fall at the same time', () => {
  const g = atWar(2, 5);
  assert.match(retaliationStage(g, (id) => (id === 'chile' ? 1.5 : null))[0].refusal, /whole number/);
  assert.equal(retaliationStage(g, (id) => (id === 'chile' ? 4 : null))[0].refusal, '');
  war(g, {});
  assert.equal(Object.keys(g.bombings).length, 0, 'nobody struck');
  g.turn = 13;
  war(g, { peru: { ...stay, bombs: 1 } });
  assert.deepEqual(g.bombings, { '13|peru|chile': { by: 'peru', target: 'chile', turn: 13, launched: 1, arrived: 1, answer: false, survival: false }, '13|chile|peru': { by: 'chile', target: 'peru', turn: 13, launched: 4, arrived: 4, answer: true, survival: false } });
  assert.deepEqual([get(g, 'peru').atomicBombs, get(g, 'chile').atomicBombs], [1, 1]);
  assert.equal(get(g, 'peru').forces.ground, Math.round(1000 * 0.7 ** 4));
  // An own strike and an answer: the larger number, and it is a first use.
  const h = atWar(5, 5);
  retaliationStage(h, () => 3);
  war(h, { peru: { ...stay, bombs: 1 }, chile: { ...stay, bombs: 4 } });
  assert.deepEqual(Object.values(h.bombings).map((x) => [x.by, x.launched, x.answer]), [['peru', 3, false], ['chile', 4, false]]);
  // Nothing arrives, and it is answered all the same.
  const s = atWar(1, 1);
  retaliationStage(s, () => 1);
  s.settings = structuredClone(settings);
  (s.settings.atomicBombs as { perSatellite: number }).perSatellite = 0.2;
  get(s, 'chile').milSatellites = 5;
  war(s, { peru: { ...stay, bombs: 1 } });
  assert.deepEqual(Object.values(s.bombings).map((x) => [x.by, x.launched, x.arrived]), [['peru', 1, 0], ['chile', 1, 1]]);
  assert.equal(entries(s, 'atomicDamage').length, 1);
});

test('the bomber is lost with a bomb that is shot down; science and the bonus at home count for the air defence, satellites after the war in space', () => {
  const g = atWar(20, 0);
  const [peru, chile] = [get(g, 'peru'), get(g, 'chile')];
  arm(chile, { ground: 1000, airDefence: 300 }); chile.research.level.air = 4; peru.research.level.air = 2;
  peru.milSatellites = 2; chile.milSatellites = 6; peru.warYears = 9;
  war(g, { peru: { ...stay, bombs: 20, spaceAttack: 2 } });
  const e = entries(g, 'atomicStrike')[0];
  const power = 300 * 1.2 * (1 + 4 * settings.war.perLevel);
  const shot = 0.1 * (power / (power + 100 * (1 + 2 * settings.war.perLevel)));
  near(e.result.shotDown, shot);
  near(e.result.stoppedBySatellites, 0.2);
  assert.equal(e.result.arrived, Math.round(20 * (1 - shot) * 0.8));
  assert.equal(peru.forces.bombers, 100 - Math.round(20 * shot));
  assert.equal(peru.atomicBombs, 0, 'also those that did not arrive are used up');
  assert.equal(entries(g, 'atomicDamage')[0].inputs.bombs, e.result.arrived);
});

test('bombs fall before the battle: the armies fight with what is left, and a fallen capital hands over the ruins, without the loser\'s bombs', () => {
  const g = atWar(3, 6);
  const chile = get(g, 'chile');
  arm(get(g, 'peru'), { ground: 60_000, bombers: 100 });
  chile.capital.industry = 1_000_000_000;
  g.wars['peru|chile'].front = 0.99;
  war(g, { peru: { plan: 'fastAttack', bombs: 3 } });
  assert.equal(entries(g, 'battleLosses').find((e) => e.subject === 'chile')?.inputs.ground, Math.round(1000 * 0.7 ** 3));
  assert.equal(g.wars['peru|chile'].front, 1);
  assert.equal(chile.capital.industry, 343_000_000);
  const calcs = calcSnapshot(g);
  conquestStage(g);
  assert.equal(g.conquered.chile.by, 'peru');
  assert.equal(get(g, 'peru').capital.industry, 343_000_000);
  assert.equal(get(g, 'peru').atomicBombs, 0, 'the bombs of the loser are destroyed');
  assert.equal(entries(g, 'conquest')[0].result.bombsGone, 6);
  assert.deepEqual(checkCalcLog(calcs, g), []);
});

test('a first use ends all alliances and costs 100 points of relation for 30 turns and 60 happiness for 15; an answer costs nothing', () => {
  const g = atWar(1, 1);
  retaliationStage(g, () => 1);
  const ally = (a: string, b: string, status: 1 | 2): void => { g.alliances[[a, b].sort().join('|')] = { type: 'research', status, by: a, since: 5, ends: status === 2 ? 15 : 0, renewal: 0 } as never; };
  ally('peru', 'brazil', 2); ally('peru', 'colombia', 1); ally('chile', 'argentina', 2); ally('france', 'spain', 2);
  war(g, { peru: { ...stay, bombs: 1 } });
  assert.deepEqual(Object.keys(g.alliances).sort(), ['argentina|chile', 'france|spain']);
  happinessStage(g);
  const mood = (id: string, t: number) => g.calcLog.entries.find((e) => e.rule === 'happiness' && e.subject === id && e.turn === t);
  assert.equal(mood('peru', 12)?.inputs.atomicBombs, 60);
  assert.equal(mood('chile', 12)?.inputs.atomicBombs, undefined);
  const without = structuredClone(g); // the same turn as if nobody had used a bomb first
  for (const x of Object.values(without.bombings)) x.answer = true;
  happinessStage(without);
  assert.ok(Math.abs(get(without, 'peru').happiness - get(g, 'peru').happiness - 60) < 1e-9);
  g.relations['chile|peru'] = 0; g.relations['france|peru'] = 30; g.relations['france|spain'] = 30;
  relationsStage(g);
  const target = (note: string) => entries(g, 'relation').find((e) => e.note === note && e.turn === g.turn)?.result.target;
  assert.equal(target('chile and peru'), -150, 'on top of the 50 for the war');
  assert.equal(target('france and peru'), -100);
  assert.equal(target('france and spain'), 0);
  assert.equal(target('egypt and peru'), -100, 'also without a relation until now');
  // It counts from the year of the bomb on; a second use starts the years again without adding up.
  const at = (t: number) => { const p = userPenalty(g, 'peru', t); return [p.relation, p.happiness, p.relationLeft, p.happinessLeft]; };
  assert.deepEqual([11, 12, 26, 27, 41, 42].map(at), [[0, 0, 0, 0], [100, 60, 29, 14], [100, 60, 15, 0], [100, 0, 14, 0], [100, 0, 0, 0], [0, 0, 0, 0]]);
  used(g, 20, 'peru', 0);
  assert.deepEqual(at(34), [100, 60, 15, 0]);
  used(g, 22, 'france', 1);
  g.turn = 23;
  relationsStage(g);
  assert.equal(target('france and peru'), -200, 'two users');
  assert.deepEqual(userPenalty(g, 'chile', 12), { relation: 0, happiness: 0, relationLeft: 0, happinessLeft: 0 });
});

test('the food of the world: from the third bomb within ten turns, each takes 1% of what is left for the five harvests after it', () => {
  const g = newGame(1);
  const at = (t: number): number => { g.turn = t; return worldHarvest(g); };
  used(g, 20, 'peru', 2);
  assert.equal(at(21), 1);
  used(g, 29, 'chile', 2, { answer: true });
  assert.equal(at(29), 1, 'the food of its own year is grown already');
  for (const t of [30, 34]) near(at(t), 0.99 ** 2);
  assert.equal(at(35), 1);
  used(g, 30, 'france', 1); // the two of turn 20 are too old now: only the third one counts
  near(at(31), 0.99 ** 3);
  assert.equal(at(36), 1);
  used(g, 40, 'spain', 4); // 1 + 4 within ten turns (turn 30 is ten turns before and no longer counts)
  near(at(41), 0.99 ** 2);
  used(g, 60, 'spain', 0);
  assert.equal(at(61), 1);
  assert.equal(leftAfter(0, 0.3), 1);
  // In the fields: the same land, water and people give 5% less, once.
  const food = (harvest: number): number[] => { const h = newGame(1); for (const c of h.countries) c.harvest = harvest; economyStage(h); return [get(h, 'france').output.agriculture, entries(h, 'resourceUse').find((e) => e.subject === 'france' && e.note === 'agriculture')?.inputs.waterKm3Need as number]; };
  const [bad, good] = [food(0.95), food(1)];
  assert.ok(Math.abs(bad[0] / good[0] - 0.95) < 1e-6);
  assert.ok(Math.abs(bad[1] / good[1] - 1) < 1e-6, 'the same water');
  const c = get(newGame(1), 'egypt');
  const [land, water] = [farmOutputLimits(c, settings).land, farmOutputLimits(c, settings).water];
  c.harvest = 0.5;
  assert.deepEqual([farmOutputLimits(c, settings).land, farmOutputLimits(c, settings).water], [land / 2, water / 2]);
});

test('spies see the bombs, those just started and the order to answer; satellites only the number; every use is public', () => {
  const g = atWar(4, 0);
  const peru = get(g, 'peru');
  peru.retaliation = 3;
  assert.deepEqual([secretNumbers(g, peru).atomicBombs, secretNumbers(g, peru).retaliation, secretNumbers(g, get(g, 'france')).atomicBombs], [4, 3, undefined]);
  assert.deepEqual([knownAbout(g, 'peru', 'peru').report?.atomicBombs, knownAbout(g, 'peru', 'peru').report?.retaliation], [4, 3]);
  // A country that prepares its next bomb: the spies see it at once, a satellite only when the bomb is there.
  calculate(g, { rule: 'atomicBombsBuilt', section: 'test', subject: 'peru', inputs: {}, result: { built: 0, forNextYear: 2 } });
  assert.equal(knownAbout(g, 'peru', 'peru').report?.bombsStarted, 2);
  assert.equal(secretNumbers(g, get(g, 'france')).bombsStarted, undefined);
  const view = (n: number, bombs: number): unknown => { get(g, 'chile').milSatellites = n; peru.atomicBombs = bombs; return satelliteView(g, 'chile', 'peru')?.atomicBombs; };
  assert.deepEqual([view(0, 14), view(1, 14), view(2, 14), view(2, 4)], [undefined, 10, 14, 4]);
  assert.ok(!JSON.stringify(satelliteView(g, 'chile', 'peru')).includes('tarted'));
  // Also in peace the minister tells it, once for each country, and only if our spies saw it.
  const player: Player = { id: 'brazil', orders: {}, refused: [] };
  const told = (): unknown[] => newEmergencies(g, player).filter((e) => e.what === 'bombsStarted').map((e) => e.about);
  assert.deepEqual(told(), []);
  for (const id of ['peru', 'chile']) calculate(g, { rule: 'spyingAttempt', section: 'test', subject: 'brazil', inputs: {}, result: { [`success.${id}`]: 1, ...secretNumbers(g, get(g, 'peru')) } });
  assert.deepEqual([told().sort(), told()], [['chile', 'peru'], []]);
  g.calcLog.entries = g.calcLog.entries.filter((e) => e.rule !== 'atomicBombsBuilt');
  war(g, { peru: { ...stay, bombs: 2 } });
  assert.deepEqual(publicData(g, 'peru').bombings, [{ on: 'chile', turn: 12, sent: 2, arrived: entries(g, 'atomicStrike')[0].result.arrived, answer: false, survival: false }]);
  assert.deepEqual(publicData(g, 'chile').bombings, []);
});

test('the report and the Minister of Defence: what fell, what we could send, what we know of theirs; he never suggests to strike first', () => {
  const g = atWar(3, 2);
  war(g, { peru: { ...stay, bombs: 1 } });
  const [mine, theirs] = ['peru', 'chile'].map((id) => yearlyReport(g, 12, id));
  assert.deepEqual(mine.atomicBombs.strikes, [{ on: 'chile', sent: 1, arrived: 1, answer: false, survival: false, bombersLost: 0 }]);
  assert.deepEqual([mine.atomicBombs.now, mine.atomicBombs.penalty.relationLeft, theirs.atomicBombs.hits[0].by, theirs.atomicBombs.hits[0].bombs], [2, 29, 'peru', 1]);
  assert.match(reportText(mine).join('\n'), /atomic bombs on chile: 1 of 1 arrived/);
  assert.match(reportText(theirs).join('\n'), /1 atomic bombs of peru fell on us: .* 30% of our machines/);
  g.turn = 13;
  const what = (id: string) => defenceEmergencies(g, id).filter((e) => e.what === 'bombed' || e.what === 'atomicBombs').map((e) => [e.what, e.about, Math.round(e.size * 100)]);
  assert.deepEqual([what('peru'), what('chile')], [[], [['bombed', 'peru', 30]]]);
  const report = (id: string) => defenceReport(g, id)?.bombs;
  assert.deepEqual(report('peru'), { own: 2, retaliation: 0, arrive: 2, enemy: null, advice: ['retaliation'] });
  assert.deepEqual(report('chile'), { own: 2, retaliation: 0, arrive: 2, enemy: null, advice: ['retaliation', 'satellites', 'airDefence'] });
  calculate(g, { rule: 'spyingAttempt', section: 'test', subject: 'peru', inputs: {}, result: { 'success.chile': 1, ...secretNumbers(g, get(g, 'chile')) } });
  assert.deepEqual(report('peru')?.enemy, { bombs: 2, exact: true, source: 'spies', started: 0, retaliation: 0, turn: 13 });
  assert.deepEqual(what('peru'), [['atomicBombs', 'chile', 100]]);
  g.calcLog.entries.pop();
  get(g, 'peru').milSatellites = 1; get(g, 'chile').atomicBombs = 13;
  assert.deepEqual(report('peru')?.enemy, { bombs: 10, exact: false, source: 'satellites', started: null, retaliation: null, turn: 13 });
  assert.deepEqual(what('peru'), [['atomicBombs', 'chile', 100]]);
  // What we know of the enemy decides how many arrive and what helps us.
  const bombsOf = (change: (g: GameState) => void) => { const h = atWar(20, 0); change(h); war(h, { peru: { plan: 'fastAttack' } }); h.turn = 13; return h; };
  const facts = (h: GameState, more: Record<string, number> = {}): void => { calculate(h, { rule: 'spyingAttempt', section: 'test', subject: 'peru', inputs: {}, result: { 'success.chile': 1, ...secretNumbers(h, get(h, 'chile')), ...more } }); };
  const sky = bombsOf((h) => { get(h, 'chile').milSatellites = 5; });
  assert.equal(defenceReport(sky, 'peru')?.bombs?.arrive, 20, 'nobody told us of their satellites');
  facts(sky);
  assert.equal(defenceReport(sky, 'peru')?.bombs?.arrive, 15);
  get(sky, 'peru').milSatellites = 2; get(sky, 'chile').milSatellites = 2;
  assert.equal(defenceReport(sky, 'peru')?.bombs?.arrive, 18, 'our satellites see how many there are now');
  const guns = bombsOf((h) => { arm(get(h, 'chile'), { ground: 1000, airDefence: 5_000 }); });
  facts(guns);
  assert.equal(defenceReport(guns, 'peru')?.bombs?.arrive, 18);
  const starts = bombsOf((h) => { arm(get(h, 'chile'), { ground: 1000, bombers: 10 }); });
  facts(starts);
  assert.deepEqual(defenceReport(starts, 'peru')?.bombs?.advice, ['retaliation']);
  facts(starts, { bombsStarted: 1 });
  assert.deepEqual(defenceReport(starts, 'peru')?.bombs?.advice, ['retaliation', 'satellites', 'airDefence'], 'already when they start to build');
  get(starts, 'peru').milSatellites = 5; get(starts, 'peru').retaliation = 20; get(starts, 'peru').forces.airDefence = 10; get(starts, 'peru').jobs.unskilled.military += 30;
  assert.deepEqual(defenceReport(starts, 'peru')?.bombs?.advice, []);
  // Nobody has any and none is known: nothing is said.
  const n = atWar(0, 0);
  war(n, {});
  n.turn = 13;
  assert.equal(defenceReport(n, 'peru')?.bombs, null);
});

test('without bombers or bombs on either side nothing is written', () => {
  const g = atWar(0, 0);
  bombsFall(g, new Map(['peru', 'chile'].map((id, i, all) => [id, { c: get(g, id), units: get(g, id).forces, orders: { [all[1 - i]]: 2 }, built: 0, satellites: 0 }])), [['peru', 'chile']]);
  assert.deepEqual([g.bombings, entries(g, 'atomicStrike')], [{}, []]);
});

test('after a first use nobody trades with the user for 10 turns, old allies neither, and it never gets foreign uranium again; an answer costs neither', () => {
  const g = atWar(1, 1);
  retaliationStage(g, () => 1);
  g.alliances['brazil|peru'] = { type: 'trade', status: 2, proposedBy: 'peru', proposedTurn: 5, ends: 20, renewal: 0 };
  const [peru, chile, france, brazil] = ['peru', 'chile', 'france', 'brazil'].map((id) => get(g, id));
  assert.equal(blockReason(g, peru, france), '');
  war(g, { peru: { ...stay, bombs: 1 } });
  assert.deepEqual([peru, chile, france].map((c) => [c.embargoUntil, c.uraniumBanSince]), [[21, 12], [0, 0], [0, 0]]);
  for (const t of [12, 21]) {
    g.turn = t;
    assert.deepEqual([blocked(g, peru, france), blocked(g, france, peru), blocked(g, peru, brazil), blocked(g, chile, france)], [true, true, true, false]);
    assert.match(blockReason(g, france, peru), /use of atomic bombs/);
    assert.deepEqual([publicData(g, 'peru').embargo, publicData(g, 'france').embargo], [22 - t, 0]);
    const pairs = blockedPairs(g);
    assert.equal(pairs.size, g.countries.length - 1);
    assert.ok(pairs.has('france|peru') && !pairs.has('france|spain'));
  }
  const buy = (t: number): string[] => {
    const h = structuredClone(g);
    h.turn = t;
    delete h.wars['peru|chile'];
    for (const c of h.countries) c.stocks.oilKbd = c.stocks.uraniumTu = 0;
    get(h, 'france').stocks.oilKbd = 1000; get(h, 'france').stocks.uraniumTu = 1000; get(h, 'peru').stocks.copperKt = 500;
    for (const id of ['peru', 'france']) { get(h, id).money = 1e12; get(h, id).budget.economy = 1e12; }
    tradeStage(h, [{ countryId: 'peru', resource: 'oilKbd', amount: 100 }, { countryId: 'peru', resource: 'uraniumTu', amount: 5 }, { countryId: 'france', resource: 'copperKt', amount: 5 }]);
    return entries(h, 'trade').map((e) => `${e.subject} ${e.note}`).sort();
  };
  assert.deepEqual(buy(21).filter((x) => x.includes('peru')), []);
  assert.deepEqual(buy(22).filter((x) => x.includes('peru')), ['peru bought from france', 'france bought from peru'].sort(), 'after ten turns oil and copper, but no uranium');
  g.turn = 14;
  relationsStage(g);
  assert.equal(entries(g, 'relation').find((e) => e.note === 'france and peru')?.result.target, -100, 'no second penalty for the sanctions');
  const r = yearlyReport(g, 12, 'peru').atomicBombs;
  assert.deepEqual([r.embargo, r.uraniumBan], [9, true]);
  // A second first use: the ten years start again, the ban keeps its year.
  const h = atWar(1, 0);
  const p = get(h, 'peru');
  p.embargoUntil = 13; p.uraniumBanSince = 4;
  war(h, { peru: { ...stay, bombs: 1 } });
  assert.deepEqual([p.embargoUntil, p.uraniumBanSince], [21, 4]);
});

test('spies that find the first bomb being prepared: no foreign uranium for ever, not from allies either; own uranium stays', () => {
  const g = atWar(0, 0);
  g.turn = 13;
  const [peru, france] = ['peru', 'france'].map((id) => get(g, id));
  const prepares = (n: number): void => { calculate(g, { rule: 'atomicBombsBuilt', section: 'test', subject: 'peru', inputs: {}, result: { built: 0, forNextYear: n } }); };
  const spy = (): void => { france.money = 1e9; france.budget.spying = 1e9; france.spyingShares = { peru: 1 }; peru.budget.spying = 0; spyingStage(g); };
  spy();
  assert.equal(peru.uraniumBanSince, 0, 'nothing is being prepared');
  prepares(1);
  peru.atomicBombs = 1;
  spy();
  assert.equal(peru.uraniumBanSince, 0, 'it has one already');
  peru.atomicBombs = 0;
  peru.money = 1e6; peru.budget.spying = 1e6; france.money = 10; france.budget.spying = 10;
  spyingStage(g);
  assert.equal(peru.uraniumBanSince, 0, 'the spies were caught');
  spy(); spy();
  assert.equal(peru.uraniumBanSince, 13);
  assert.equal(entries(g, 'uraniumBan').length, 1, 'once');
  assert.deepEqual([publicData(g, 'peru').uraniumBan, publicData(g, 'france').uraniumBan], [true, false]);
  const r = yearlyReport(g, 13, 'peru');
  assert.ok(r.atomicBombs.uraniumBan);
  assert.match(reportText(r).join('\n'), /no foreign uranium for ever/);
  g.alliances['france|peru'] = { type: 'trade', status: 2, proposedBy: 'peru', proposedTurn: 5, ends: 900, renewal: 0 };
  g.turn = 200;
  assert.deepEqual([blockedGood(g, peru, france, 'uraniumTu'), blockedGood(g, france, peru, 'uraniumTu'), blockedGood(g, peru, france, 'oilKbd')], [true, false, false]);
  const deal = (id: string, side: 'buy' | 'sell', other: string): boolean => /no foreign uranium/.test(offerRefusal(g, id, { side, with: other, resource: 'uraniumTu', amount: 1, percent: 100, standing: false }));
  assert.deepEqual([deal('peru', 'buy', 'france'), deal('france', 'sell', 'peru'), deal('peru', 'sell', 'france'), deal('france', 'buy', 'peru')], [true, true, false, false]);
  // An agreed deal for uranium delivers nothing, one for oil goes on; the market sells it none, and its own store stays.
  for (const c of g.countries) c.stocks.uraniumTu = c.stocks.oilKbd = 0;
  france.stocks.uraniumTu = france.stocks.oilKbd = 1000; peru.stocks.uraniumTu = 7;
  peru.money = 1e12; peru.budget.economy = 1e12;
  for (const [n, resource] of [[1, 'uraniumTu'], [2, 'oilKbd']] as const) g.deals[n] = { id: n, seller: 'france', buyer: 'peru', resource, amount: 50, percent: 100, standing: true, offeredBy: 'peru', offeredTurn: 5, status: 2 } as never;
  assert.deepEqual([paused(g, g.deals[1]), paused(g, g.deals[2])], [true, false]);
  tradeStage(g, [{ countryId: 'peru', resource: 'uraniumTu', amount: 50 }]);
  assert.deepEqual([peru.stocks.uraniumTu, peru.stocks.oilKbd], [7, 50]);
});

test('an attacked country with only its capital left uses its bombs without any penalty, and the minister says so; nobody else can', () => {
  const at = (front: number, by: 'peru' | 'chile'): GameState => {
    const g = atWar();
    g.wars['peru|chile'].front = front;
    for (const id of ['peru', 'chile']) g.alliances[`brazil|${id}`.split('|').sort().join('|')] = { type: 'trade', status: 2, proposedBy: id, proposedTurn: 5, ends: 40, renewal: 0 };
    war(g, { [by]: { ...stay, bombs: 1 } });
    return g;
  };
  // Who pays: relations, happiness, trade, uranium and alliances together.
  const pays = (g: GameState, id: string): boolean[] => [userPenalty(g, id).relation > 0, userPenalty(g, id).happiness > 0, get(g, id).embargoUntil > 0, get(g, id).uraniumBanSince > 0, g.alliances[`brazil|${id}`] === undefined];
  for (const [front, by, free] of [[0.75, 'chile', true], [0.9, 'chile', true], [0.74, 'chile', false], [0, 'chile', false], [-0.8, 'chile', false], [-0.8, 'peru', false], [0.8, 'peru', false]] as const) {
    const g = at(front, by);
    assert.equal(g.bombings[`12|${by}|${by === 'peru' ? 'chile' : 'peru'}`].survival, free, `${by} ${front}`);
    assert.deepEqual(pays(g, by), Array(5).fill(!free), `${by} ${front}`);
  }
  const both = atWar();
  both.wars['peru|chile'].front = 0.8;
  get(both, 'chile').retaliation = 2;
  war(both, { peru: { ...stay, bombs: 1 } });
  assert.deepEqual([both.bombings['12|chile|peru'].answer, both.bombings['12|chile|peru'].survival], [true, false], 'an answer is an answer also there');
  const g = at(0.8, 'chile');
  assert.equal(publicData(g, 'chile').bombings[0].survival, true);
  assert.match(reportText(yearlyReport(g, 12, 'chile')).join('\n'), /to save our capital, without a penalty/);
  // The minister: only when it is allowed, with a bomb and a bomber that can start.
  const says = (front: number, id: string, bombs = 2, bombers = 100): boolean[] => {
    const h = atWar();
    war(h, {});
    h.turn = 13;
    h.wars['peru|chile'].front = front;
    const c = get(h, id);
    c.atomicBombs = bombs; c.forces.bombers = bombers;
    return [defenceEmergencies(h, id).some((e) => e.what === 'survival' && e.about === (id === 'peru' ? 'chile' : 'peru')), defenceReport(h, id)?.bombs?.advice.includes('survival') ?? false];
  };
  assert.deepEqual([says(0.8, 'chile'), says(0.7, 'chile'), says(-0.8, 'peru'), says(0.8, 'peru'), says(0.8, 'chile', 0), says(0.8, 'chile', 2, 0)], [[true, true], ...Array(5).fill([false, false])]);
});
