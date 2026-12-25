// Declaring war, war plans, missiles and one year's battle (Phase 12 step 3, sections 46 and 48).
import { conquestStage } from '../src/game/conquest.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { coastKm } from '../src/maps/coasts.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { allianceRefusal, allianceStage } from '../src/game/alliances.ts';
import { knownAbout, publicData, reportOn } from '../src/game/knowledge.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { settings } from '../src/game/settings.ts';
import { setSpyingShares, spyingStage } from '../src/game/spying.ts';
import { beats, fight, morale, planNumber, warPlans, wavesLost, type Side, type WarPlan } from '../src/game/war-terms.ts';
import { battleStage, declareRefusal, declareStage, warOrderStage, type WarOrder } from '../src/game/wars.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (a: number, b: number, what = ''): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a}, expected ${b}`);
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const only = (orders: Record<string, WarOrder>) => (id: string): WarOrder | null => orders[id] ?? null;

/** A side of 1.0 strength per unit. */
const side = (units: Partial<Side['units']>, plan: WarPlan = 'fastAttack', more: Partial<Side> = {}): Side =>
  ({ units: { ground: 0, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0, ...units }, strength: { ground: 1, air: 1, sea: 1 }, plan, missiles: 0, ...more });
const easy = { attacker: 1, defender: 1 };

/** Gives a country forces with their soldiers, taken from services. */
function arm(c: CountryState, f: Partial<CountryState['forces']>, soldiers?: number): void {
  Object.assign(c.forces, f);
  const x = c.forces;
  c.military = Object.values(x).reduce((n, k) => n + k, 0);
  const n = soldiers ?? 10 * x.ground + 3 * (x.bombers + x.drones + x.airDefence + x.destroyers) + 6 * (x.battleships + x.carriers);
  c.jobs.unskilled.services -= n; c.jobs.unskilled.military += n;
  assert.ok(c.jobs.unskilled.services >= 0, 'enough people in services');
}

/** Peru at war with Chile (land neighbours) or another pair since turn 11; now turn 12. */
function atWarGame(a = 'peru', d = 'chile'): GameState {
  const g = newGame(1);
  for (const c of g.countries) { c.jobs.unskilled.services += c.jobs.unskilled.unassigned; c.jobs.unskilled.unassigned = 0; }
  g.turn = 11;
  assert.equal(declareStage(g, (id) => (id === a ? d : null))[0].refusal, '');
  g.turn = 12;
  return g;
}

test('war: only from turn 11, only a neighbour, not an ally, a democracy needs happiness; a country leads one war of its own at a time, only one other can attack it at a time, the nearest capital first', () => {
  const g = newGame(1);
  const why = (id: string, target: string): string => declareRefusal(g, id, target);
  g.turn = 10;
  assert.match(why('peru', 'chile'), /before turn 11/);
  g.turn = 11;
  assert.equal(why('peru', 'chile'), '');
  assert.match(why('peru', 'peru'), /itself/);
  assert.match(why('peru', 'atlantis'), /unknown country: atlantis/);
  assert.match(why('peru', 'france'), /only a neighbour/);
  for (const status of [2, 1]) {
    g.alliances['chile|peru'] = { type: 'trade', proposedBy: 'chile', proposedTurn: 10, status, ends: status === 2 ? 20 : 0, renewal: 0 };
    assert.equal(why('peru', 'chile'), status === 2 ? 'they are allies: the alliance must end first' : '');
  }
  const peru = get(g, 'peru');
  for (const system of ['marketDemocracy', 'socialDemocracy'] as const) {
    peru.system = system;
    for (const [h, ok] of [[-5, false], [0, false], [0.1, true]] as const) { peru.happiness = h; assert.equal(why('peru', 'chile') === '', ok, `${system} ${h}`); }
  }
  peru.happiness = -50;
  for (const system of ['singlePartyState', 'militaryRule', 'autocracy', 'aiTechnocracy'] as const) { peru.system = system; assert.equal(why('peru', 'chile'), '', system); }
  const before = calcSnapshot(g);
  g.countries.sort((x, y) => (x.data.id < y.data.id ? -1 : 1)); // the first in the list declares first
  const done = declareStage(g, (id) => ({ chile: 'peru', bolivia: 'peru', peru: 'chile', brazil: 'peru' })[id] ?? null);
  // The shortest way between the capitals first: Bolivia (Sucre), then Chile, which declares before Peru only because of the list, then Brazil.
  assert.deepEqual(done.map((r) => [r.countryId, r.refusal]), [['bolivia', ''], ['chile', 'peru is already attacked by bolivia'], ['peru', ''], ['brazil', 'peru is already attacked by bolivia']]);
  assert.deepEqual(g.wars, Object.fromEntries([['bolivia', 'peru'], ['peru', 'chile']].map(([attacker, defender]) => [`${attacker}|${defender}`, { attacker, defender, sinceTurn: 11, status: 1, front: 0, winner: 0, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0 }])));
  assert.match(why('peru', 'ecuador'), /only 1 war of its own/);
  assert.equal(why('chile', 'bolivia'), '', 'an attacked country can still declare one war, also on a country that attacks another');
  battleStage(g);
  assert.equal(g.calcLog.entries.filter((e) => e.rule === 'battle').length, 0, 'the first battle is a turn later');
  assert.deepEqual(checkCalcLog(before, g), []);
});

test('no alliance between countries at war; an open proposal ends', () => {
  const g = newGame(1);
  g.turn = 11;
  g.relations['chile|peru'] = 60;
  assert.equal(allianceRefusal(g, 'peru', 'propose', 'chile', 'trade'), '');
  g.alliances['chile|peru'] = { type: 'trade', proposedBy: 'chile', proposedTurn: 11, status: 1, ends: 0, renewal: 0 };
  declareStage(g, (id) => (id === 'peru' ? 'chile' : null));
  allianceStage(g, () => null);
  assert.equal(g.alliances['chile|peru'], undefined);
  assert.equal(allianceRefusal(g, 'peru', 'propose', 'chile', 'trade'), 'the two are at war');
});

test('plans: each beats one, loses to one; the answer beats it', () => {
  assert.deepEqual(warPlans.map((p) => warPlans.filter((q) => beats(p, q))), [['bombing'], ['strongDefence'], ['fastAttack']]);
  for (const p of warPlans) assert.equal(warPlans.filter((q) => beats(q, p)).length, 1);
  assert.deepEqual([0, 0.24, 0.25, 0.5, -0.76, 1, -1].map(wavesLost), [0, 0, 1, 2, 3, 4, 4]);
});

test('ground forces: the front moves by 4 × (share − 50%), losses by the enemy\'s share, the plan changes both', () => {
  // 300 against 200: share 0.6; losses 30% × 0.4 and 30% × 0.6.
  const run = (a: WarPlan, d: WarPlan, front = 0): ReturnType<typeof fight> => fight(side({ ground: 300 }, a), side({ ground: 200 }, d), front, null, easy, settings);
  for (const [a, d, move, lostA, lostD] of [['fastAttack', 'fastAttack', 0.5, 45, 45], ['bombing', 'bombing', 0.2, 36, 36], ['strongDefence', 'strongDefence', 0, 18, 18], ['bombing', 'strongDefence', 0.2, 36, 18]] as const) {
    const r = run(a, d);
    near(r.share, 0.6); near(r.front, move, `${a} ${d}`);
    assert.deepEqual([r.attacker.lost.ground, r.defender.lost.ground, r.winner], [lostA, lostD, 1], `${a} ${d}`);
  }
  near(run('strongDefence', 'fastAttack', 0.3).front, 0.3, 'a strong defence takes nothing more');
  near(run('strongDefence', 'fastAttack', -0.3).front, 0, 'but wins back up to the border');
  near(run('fastAttack', 'fastAttack', -0.3).front, 0, 'pushed back, an army stops at the border for the year');
  // The defender wins: up to the border, or across it if the war stood there.
  const back = (front: number, more = {}): ReturnType<typeof fight> => fight(side({ ground: 200 }, 'fastAttack', more), side({ ground: 300 }), front, null, easy, settings);
  near(back(0.1).front, 0); assert.equal(back(0.1).winner, 2);
  near(back(0).front, -0.5); near(back(0, { atHome: 1 }).front, 0, 'not while others stayed at home');
  near(fight(side({ ground: 200 }), side({ ground: 300 }, 'strongDefence'), 0.1, null, easy, settings).front, 0);
  assert.deepEqual(fight(side({}), side({}), 0.3, null, easy, settings).winner, 0);
});

test('the front never goes further than the ground forces can hold, and falls back when they cannot', () => {
  const a = side({ ground: 1000 });
  const none = side({});
  assert.equal(fight(a, none, 0, null, { attacker: 1, defender: 1000 }, settings).front, 1);
  near(fight(a, none, 0, null, { attacker: 1, defender: 4000 }, settings).front, 0.25);
  near(fight(a, none, 0.8, null, { attacker: 1, defender: 4000 }, settings).front, 0.25);
  assert.equal(fight(side({ bombers: 50 }), side({ airDefence: 10 }), 0.5, null, easy, settings).front, 0, 'nobody holds the land');
  near(fight(none, a, 0, null, { attacker: 2000, defender: 1 }, settings).front, -0.5);
});

test('air defence, bombers, drones and missiles', () => {
  // 100 bombers and 100 drones against 200 air defence: 80% × ½ of the drones and 40% × ½ of the bombers are shot down. 140 left against 120 ground forces: 70% × 140 ÷ 260.
  const a = side({ bombers: 100, drones: 100 }, 'strongDefence');
  const d = side({ ground: 120, airDefence: 200 }, 'bombing');
  const r = fight(a, d, 0, null, easy, settings);
  assert.deepEqual(r.attacker.lost, { ground: 0, bombers: 20, drones: 40 + 30, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 });
  assert.deepEqual(r.defender.lost, { ground: 45, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 });
  // Missiles: only 20% × ½ of those bombers are shot down, and they do 1.5 × the damage. A bombing campaign does no more than another plan. Against a strong defence half.
  assert.equal(fight({ ...a, missiles: 1 }, d, 0, null, easy, settings).defender.lost.ground, Math.round(120 * 0.7 * (90 * 1.5 + 60) / (150 + 120)));
  assert.equal(fight({ ...a, missiles: 0.5 }, d, 0, null, easy, settings).defender.lost.ground, Math.round(120 * 0.7 * (85 * 1.25 + 60) / (145 + 120)));
  assert.equal(fight({ ...a, plan: 'bombing' }, d, 0, null, easy, settings).defender.lost.ground, 45);
  assert.equal(fight(a, { ...d, plan: 'strongDefence' }, 0, null, easy, settings).defender.lost.ground, 23);
  assert.equal(fight(a, side({ airDefence: 200 }), 0, null, easy, settings).attacker.lost.drones, 40, 'without a target no drone is used');
  // Stronger air forces lose less and hit more.
  const strong = fight({ ...a, strength: { ground: 1, air: 3, sea: 1 } }, d, 0, null, easy, settings);
  assert.deepEqual([strong.attacker.lost.bombers, strong.defender.lost.ground], [10, 68]);
});

const over = (abroad: 'attacker' | 'defender' = 'attacker', km = 100): { abroad: 'attacker' | 'defender'; km: number } => ({ abroad, km });

test('the fleets: destroyers and battleships count 1, carriers a quarter; a carrier without a destroyer loses twice as much', () => {
  // 100 + 50 + 200 ÷ 4 = 200 against 200: everybody loses 15%, the 100 carriers without a destroyer 30%.
  const r = fight(side({ destroyers: 100, battleships: 50, carriers: 200 }), side({ destroyers: 200 }), 0, over(), easy, settings);
  assert.deepEqual([r.attacker.lost.destroyers, r.attacker.lost.battleships, r.attacker.lost.carriers, r.defender.lost.destroyers], [15, 8, 45, 30]);
  const alone = fight(side({ carriers: 100 }), side({ destroyers: 75 }), 0, over(), easy, settings); // 25 against 75: 22.5% × 2
  assert.equal(alone.attacker.lost.carriers, 45);
  const strong = fight(side({ destroyers: 200 }, 'fastAttack', { strength: { ground: 1, air: 1, sea: 3 } }), side({ destroyers: 200 }), 0, over(), easy, settings);
  assert.deepEqual([strong.attacker.lost.destroyers, strong.defender.lost.destroyers], [15, 45]);
  const land = fight(side({ ground: 300, carriers: 300 }), side({ ground: 200, destroyers: 900 }), 0, null, easy, settings);
  assert.deepEqual([land.attacker.lost.carriers, land.defender.lost.destroyers, land.attacker.landed], [0, 0, 300], 'on land ships do nothing');
});

test('only the stronger fleet crosses, and only its carriers carry: 8 each × its lead', () => {
  const d = side({ ground: 100, destroyers: 100 });
  assert.equal(fight(side({ ground: 1000 }), d, 0, over(), easy, settings).front, 0, 'no ships');
  assert.equal(fight(side({ ground: 1000, destroyers: 900 }), d, 0, over(), easy, settings).attacker.landed, 0, 'no carriers');
  assert.equal(fight(side({ ground: 1000, carriers: 400 }), d, 0, over(), easy, settings).attacker.landed, 0, 'an equal fleet');
  assert.equal(fight(side({ ground: 1000, carriers: 50 }), side({ ground: 1 }), 0, over(), easy, settings).attacker.landed, 400, 'no enemy fleet: all get through');
  // 300 + 100 ÷ 4 = 325 against 100: losses 30% × 100 ÷ 425 and 30% × 325 ÷ 425; then 279 + 93 ÷ 4 = 302.25 against 77.
  const r = fight(side({ ground: 2000, destroyers: 300, carriers: 100 }), side({ ground: 200, destroyers: 100 }), 0, over(), { attacker: 1, defender: 750 }, settings);
  assert.deepEqual([r.attacker.lost.destroyers, r.attacker.lost.carriers, r.defender.lost.destroyers], [21, 7, 23]);
  const landed = Math.floor(8 * 93 * ((302.25 - 77) / 302.25));
  assert.equal(r.attacker.landed, landed);
  near(r.share, landed / (landed + 200));
  assert.equal(r.attacker.lost.ground, Math.round(landed * 0.3 * (200 / (landed + 200)) * 1.25));
  near(r.front, landed / 750, 'only those who landed can hold');
  // The defender at home wins everything back, but it does not cross in the same year.
  assert.equal(fight(side({ ground: 10 }), side({ ground: 5000, destroyers: 100, carriers: 100 }), 0.2, over(), easy, settings).front, 0, 'the front stops at the coast');
  near(fight(side({ ground: 10 }), side({ ground: 5000, carriers: 25 }), 0, over('defender'), { attacker: 1000, defender: 1 }, settings).front, -0.2, 'the year after it lands 200');
});

test('planes: from land up to 400 km from coast to coast, farther only from carriers, which they share with the ground forces', () => {
  const a = side({ ground: 600, bombers: 200, drones: 200, carriers: 100 });
  const d = side({ ground: 1000, bombers: 50 });
  const took = (km: number, x = a, y = d): number[] => { const r = fight(x, y, 0, over('attacker', km), easy, settings); return [r.attacker.landed, r.attacker.planes]; };
  assert.deepEqual(took(400), [600, 400], 'near: the carriers are for the ground forces');
  assert.deepEqual(took(401), [480, 320], 'far: 800 places for 1,000');
  assert.deepEqual(took(401, side({ ground: 600, bombers: 200, carriers: 500 })), [600, 200], 'enough places');
  assert.deepEqual(took(400, side({ bombers: 200 })), [0, 200]);
  assert.deepEqual(took(401, side({ bombers: 200, destroyers: 50 })), [0, 0], 'far without carriers');
  assert.deepEqual(took(401, side({ bombers: 200, carriers: 100 }), side({ destroyers: 500 })), [0, 0], 'the enemy rules the sea');
  // Planes that stay at home hit nothing, are not shot down, and no drone is used.
  const far = fight(side({ bombers: 100, drones: 100 }), side({ ground: 100, airDefence: 100 }), 0, over('attacker', 700), easy, settings);
  assert.deepEqual([far.attacker.lost.bombers, far.attacker.lost.drones, far.defender.lost.ground], [0, 0, 0]);
  const close_ = fight(side({ bombers: 100, drones: 100 }), side({ ground: 100, airDefence: 100 }), 0, over('attacker', 300), easy, settings);
  assert.ok(close_.attacker.lost.bombers > 0 && close_.attacker.lost.drones > 50 && close_.defender.lost.ground > 0);
  assert.equal(fight(side({ ground: 100, carriers: 50 }), side({ ground: 1, bombers: 70 }), 0, over('attacker', 800), easy, settings).defender.planes, 70, 'the defender fights at home');
});

test('battleships bombard the ground forces like bombers, across the sea and until the first wave has fallen', () => {
  const a = side({ battleships: 100 }, 'strongDefence');
  const d = side({ ground: 100 }, 'bombing');
  const hit = (x: Side, y: Side, front: number, sea: Parameters<typeof fight>[3]): number => fight(x, y, front, sea, easy, settings).defender.lost.ground;
  assert.equal(hit(a, d, 0, over()), 35); // 70% × ½
  assert.equal(hit(a, d, 0.24, over()), 35);
  assert.equal(hit(a, d, 0.25, over()), 0, 'the first wave has fallen');
  assert.equal(hit(a, d, 0, null), 0, 'not on land');
  assert.equal(hit({ ...a, plan: 'bombing', missiles: 1 }, d, 0, over()), 35, 'plan and missiles are for planes');
  assert.equal(hit({ ...a, strength: { ground: 1, air: 1, sea: 4 } }, d, 0, over()), Math.round(100 * 0.7 * 0.8));
  // 100 against 50: 95 against 40 are left, 55 of them get through.
  const r = fight(a, side({ ground: 100, destroyers: 50 }, 'bombing'), 0, over(), easy, settings);
  near(r.attacker.guns, (90 * (90 - 40)) / 90);
  assert.equal(r.defender.lost.ground, Math.round(100 * 0.7 * (50 / 150)));
  // Together with bombers with missiles on all: only the planes' part grows.
  const both = fight(side({ battleships: 100, bombers: 100 }, 'bombing', { missiles: 1 }), d, 0, over(), easy, settings);
  assert.equal(both.defender.lost.ground, Math.round(100 * 0.7 * (200 / 300) * ((100 * 1.5 + 100) / 200)));
  assert.equal(fight(side({ ground: 100 }), side({ ground: 1, battleships: 100 }), 0, over(), easy, settings).attacker.lost.ground, 0, 'the defender at home has none');
});

test('with twice the strength an attacker wins in about 2 years, with equal strength not in 5', () => {
  const years = (times: number, plans: [WarPlan, WarPlan]): number => {
    const mix = (n: number): Side['units'] => ({ ground: 6000 * n, bombers: 1000 * n, drones: 2000 * n, airDefence: 2000 * n, destroyers: 0, battleships: 0, carriers: 0 });
    const [a, d] = [side(mix(times), plans[0]), side(mix(1), plans[1])];
    let front = 0;
    for (let y = 1; y <= 5; y++) {
      const good = beats(plans[0], plans[1]) ? [1.25, 0.8] : [1, 1];
      a.strength = { ground: good[0], air: good[0], sea: 1 }; d.strength = { ground: 1.2 * good[1], air: 1.2 * good[1], sea: 1 };
      const r = fight(a, d, front, null, { attacker: 2000, defender: 2000 }, settings);
      for (const [x, z] of [[a, r.attacker], [d, r.defender]] as const) for (const k of ['ground', 'bombers', 'drones'] as const) x.units[k] -= z.lost[k];
      front = r.front;
      if (front === 1) return y;
    }
    return 9;
  };
  assert.deepEqual([1, 1.5, 2, 3].map((n) => years(n, ['fastAttack', 'fastAttack'])), [9, 2, 2, 1]);
  assert.deepEqual([1, 1.5, 2, 3].map((n) => years(n, ['bombing', 'strongDefence'])), [9, 3, 2, 2]);
});

test('morale: levels up to 60%, happiness ±20%, 10% for the last victory', () => {
  const c = get(newGame(1), 'peru');
  c.happiness = 50;
  near(morale(c, false, settings), 1.1);
  c.research.level = { land: 2, sea: 1, air: 3, space: 1, mining: 9 }; c.happiness = -100;
  near(morale(c, true, settings), 1 + 0.21 - 0.2 + 0.1);
  c.research.level = { land: 20, air: 20 };
  near(morale(c, false, settings), 1.4);
});

test('orders for the year: strong defence without one; refusals; the next year starts again', () => {
  const g = atWarGame();
  const [peru, chile] = [get(g, 'peru'), get(g, 'chile')];
  arm(peru, { ground: 90, drones: 10 }); arm(chile, { ground: 91, bombers: 9 });
  const plans = (orders: Record<string, WarOrder>): unknown[] => { const r = warOrderStage(g, only(orders)); return [peru.warPlan, chile.warPlan, r.map((x) => x.refusal).filter((x) => x !== '')]; };
  assert.deepEqual(plans({}), [3, 3, []]);
  assert.deepEqual(plans({ peru: { plan: 'bombing' }, chile: { plan: 'fastAttack' } }), [2, 1, []]);
  assert.deepEqual(plans({ chile: { plan: 'bombing' } }), [3, 3, ['a bombing campaign needs at least 10% of the power in bombers and drones']]);
  assert.deepEqual(plans({ chile: { plan: 'fastAttack', missiles: true }, france: { plan: 'fastAttack' } }), [3, 3, ['the country is not at war', 'missiles need Space level 3']]);
  peru.research.level.space = 3;
  assert.deepEqual(plans({ peru: { plan: 'fastAttack', missiles: true }, chile: { plan: 'blitz' as WarPlan } }), [3, 3, ['missiles need bombers', 'unknown war plan: blitz']]);
  assert.equal(get(g, 'france').warPlan, 0);
});

test('missiles: paid from the defence budget at 20,000 a bomber ÷ efficiency; only as many as the money covers', () => {
  for (const [budget, n] of [[10_000_000, 50], [1_000_001, 40], [24_999, 0]] as const) {
    const g = atWarGame();
    const c = get(g, 'peru');
    arm(c, { bombers: 50 }); c.research.level.space = 3; c.budgetEfficiency = 0.8;
    c.money = 20_000_000; c.budget.defence = budget;
    const [calc, ledger] = [calcSnapshot(g), snapshot(g)];
    warOrderStage(g, only({ peru: { plan: 'fastAttack', missiles: true } }));
    assert.deepEqual([c.money, c.budget.defence], [20_000_000 - n * 25_000, budget - n * 25_000]);
    const r = yearlyReport(g, 12, 'peru').warOrder;
    assert.deepEqual(r, { plan: 'fastAttack', refused: '', bombersWithMissiles: n, missilesCost: n * 25_000 });
    assert.deepEqual([...checkCalcLog(calc, g), ...checkLedger(ledger, g)], []);
  }
});

test('a battle in the game: strength, losses, dead soldiers, front, winner, log and accounts', () => {
  const g = atWarGame();
  const [a, d] = [get(g, 'peru'), get(g, 'chile')];
  arm(a, { ground: 9000 }); arm(d, { ground: 5000 });
  a.happiness = 10; d.happiness = -20;
  a.research.level.land = 2;
  warOrderStage(g, only({ peru: { plan: 'fastAttack' }, chile: { plan: 'bombing' } })); // Chile has no planes: strong defence
  const [calc, ledger] = [calcSnapshot(g), snapshot(g)];
  const old = { a: people(a), d: people(d), work: [a.workforce, d.workforce] };
  battleStage(g);
  // Peru: 9,000 × 1.2 × (1 + 0.06 + 0.02) × 0.8; Chile at home: 5,000 × 0.96 × 1.25 × 1.2.
  const [sa, sd] = [9000 * 1.2 * 1.08 * 0.8, 5000 * 0.96 * 1.25 * 1.2];
  const share = sa / (sa + sd);
  const lost = [Math.round(9000 * 0.3 * (1 - share) * 1.25), Math.round(5000 * 0.3 * share * 0.5)];
  assert.deepEqual([a.forces.ground, d.forces.ground, a.military, d.military], [9000 - lost[0], 5000 - lost[1], 9000 - lost[0], 5000 - lost[1]]);
  assert.deepEqual([old.a - people(a), old.d - people(d)], [10 * lost[0], 10 * lost[1]]);
  assert.deepEqual([old.work[0] - a.workforce, old.work[1] - d.workforce, a.jobs.unskilled.military], [10 * lost[0], 10 * lost[1], 10 * a.forces.ground]);
  const war = g.wars['peru|chile'];
  near(war.front, Math.min(4 * 1.25 * (share - 0.5), a.forces.ground / (old.d / 2000)));
  assert.ok(war.front > 0 && war.winner === 1);
  assert.deepEqual([...checkCalcLog(calc, g), ...checkLedger(ledger, g)], []);
  // Next year: the winner's morale +10%.
  g.turn = 13;
  warOrderStage(g, only({ peru: { plan: 'fastAttack' }, chile: { plan: 'fastAttack' } })); battleStage(g);
  const mine = g.calcLog.entries.filter((e) => e.rule === 'battleLosses' && e.turn === 13);
  assert.deepEqual(mine.map((e) => [e.subject, e.inputs.morale, e.inputs.homeBonus, e.inputs.planEffect]), [['peru', 1 + 0.06 + 0.02 + 0.1 - 0.02, 1, 1], ['chile', 1 - 0.04, 1.2, 1]]); // and −2% for a year of war
});

test('without enough soldiers less power fights; what was built this year waits; the skilled die in proportion', () => {
  const g = atWarGame();
  const [a, d] = [get(g, 'peru'), get(g, 'chile')];
  arm(a, { ground: 1000, bombers: 100 }, 5000); arm(d, { ground: 1100 });
  a.jobs.skilled.services -= 150; a.jobs.skilled.military += 150; // 5,150 of 10,300: half
  calculate(g, { rule: 'forcesBuilt', section: '48', subject: 'chile', inputs: {}, result: { ground: 100 } });
  warOrderStage(g, only({ peru: { plan: 'fastAttack' }, chile: { plan: 'fastAttack' } })); battleStage(g);
  const e = g.calcLog.entries.filter((x) => x.rule === 'battleLosses');
  assert.deepEqual([e[0].inputs.ground, e[0].inputs.bombers, e[1].inputs.ground], [500, 50, 1000]);
  const dead = 10 * e[0].result.groundLost;
  assert.equal(e[0].result.dead, dead);
  assert.equal(150 - a.jobs.skilled.military, Math.round((dead * 150) / 5150));
  assert.equal(5000 - a.jobs.unskilled.military + 150 - a.jobs.skilled.military, dead);
});

test('air strength: Air 10% and Semiconductors 3% a level; Land and Sea for theirs', () => {
  const g = atWarGame();
  const a = get(g, 'peru');
  arm(a, { ground: 10, destroyers: 4 });
  a.research.level = { land: 1, sea: 2, air: 3, semiconductors: 4 };
  warOrderStage(g, only({ peru: { plan: 'fastAttack' }, chile: { plan: 'fastAttack' } })); battleStage(g);
  const e = g.calcLog.entries.find((x) => x.rule === 'battleLosses' && x.subject === 'peru');
  const m = 1 + 0.18 + 0.002 * a.happiness;
  for (const [k, v] of [['groundStrength', 1.1], ['seaStrength', 1.2], ['airStrength', 1.42]] as const) near(e?.inputs[k] as number, v * m, k);
  assert.ok(e !== undefined && !('destroyers' in e.inputs) && e.inputs.ground === 10, 'ships are not named in a war on land');
});

test('spies see this year\'s plan before the battle; the army keeps the plan that was ordered', () => {
  const g = atWarGame();
  const [a, d] = [get(g, 'peru'), get(g, 'chile')];
  arm(a, { ground: 1000, drones: 200 }); arm(d, { ground: 1000 });
  setSpyingShares(g, a, { chile: 1 }); a.money = 1000; a.budget.spying = 1000;
  warOrderStage(g, only({ peru: { plan: 'fastAttack' } }));
  spyingStage(g);
  assert.equal(reportOn(g, 'peru', 'chile')?.warPlan, 'strongDefence');
  battleStage(g);
  const b = yearlyReport(g, 12, 'peru').wars[0].battle;
  assert.deepEqual([b?.ownPlan, b?.enemyPlan, planNumber('fastAttack')], ['fastAttack', 'strongDefence', a.warPlan]);
  assert.equal(knownAbout(newGame(1), 'peru', 'peru').report?.warPlan, null);
});

test('a fallen capital: no more battles and no peace; at the end of the turn the country is conquered, and the winner is told', () => {
  const g = atWarGame();
  arm(get(g, 'peru'), { ground: 40_000 });
  warOrderStage(g, only({ peru: { plan: 'fastAttack' } })); battleStage(g);
  assert.deepEqual([g.wars['peru|chile'].front, g.peaces], [1, {}]);
  const entries = g.calcLog.entries.length;
  const again = structuredClone(g);
  again.turn = 13;
  battleStage(again);
  assert.ok(!again.calcLog.entries.slice(entries).some((e) => e.rule === 'battle' || e.rule === 'armyGivesUp'));
  assert.ok(g.calcLog.entries.some((e) => e.rule === 'battle' && e.result.capitalLost === 1 && e.note === 'peru and chile: the capital of chile is lost'));
  assert.ok(reportText(yearlyReport(g, 12, 'chile')).includes('  our capital is lost'));
  conquestStage(g);
  assert.deepEqual([g.wars, g.peaces, get(g, 'chile')], [{}, {}, undefined]);
  const text = reportText(yearlyReport(g, 12, 'peru'));
  assert.ok(text.includes("  the enemy's capital is lost"));
  assert.ok(text.includes('  the war is over: the capital of chile has fallen: chile is now part of peru'));
  assert.ok(text.some((l) => l.startsWith('conquered chile: ')));
});

test('sea neighbours fight across the sea', () => {
  const g = newGame(1);
  const a = g.countries.find((c) => c.seaNeighbours.length > 0 && c.jobs.unskilled.services > 500_000) as CountryState;
  const d = get(g, a.seaNeighbours[0].id);
  g.turn = 11;
  assert.equal(declareStage(g, (id) => (id === a.data.id ? d.data.id : null))[0].refusal, '');
  g.turn = 12;
  arm(a, { ground: 20_000 });
  warOrderStage(g, only({ [a.data.id]: { plan: 'fastAttack' } })); battleStage(g);
  const war = Object.values(g.wars)[0];
  assert.equal(war.front, 0);
  g.turn = 13;
  arm(a, { destroyers: 1000, carriers: 3000 }, 21_000);
  warOrderStage(g, only({ [a.data.id]: { plan: 'fastAttack' } })); battleStage(g);
  assert.ok(war.front > 0);
  // The report of the side that crossed says so, that of the other one does not; the battle holds the distance of the map.
  const [mine, theirs] = [a, d].map((c) => yearlyReport(g, 13, c.data.id));
  assert.deepEqual([mine.wars[0].battle?.crossed, theirs.wars[0].battle?.crossed], [{ ground: 20_000, planes: 0 }, null]);
  assert.ok(reportText(mine).some((l) => l.includes('across the sea came 20')));
  const b = g.calcLog.entries.find((e) => e.rule === 'battle' && e.turn === 13);
  assert.deepEqual([b?.inputs.abroad, b?.inputs.coastKm], [1, coastKm(a.data.id, d.data.id)]);
});

test('coast distances: Spain and Algeria 22 km, the same both ways, 0 for other pairs', () => {
  assert.deepEqual([coastKm('spain', 'algeria'), coastKm('algeria', 'spain'), coastKm('spain', 'uk'), coastKm('spain', 'peru')], [22, 22, 639, 0]);
});

test('at the coast the stronger fleet lands, if it has carriers and did not choose a strong defence', () => {
  for (const [navyA, navyD, planA, planD, sign] of [[100, 5000, 'fastAttack', 'fastAttack', -1], [100, 5000, 'fastAttack', 'strongDefence', 0], [5000, 100, 'fastAttack', 'fastAttack', 1], [5000, 100, 'strongDefence', 'fastAttack', 0], [0, 0, 'fastAttack', 'fastAttack', 0],
    [100, -5000, 'fastAttack', 'fastAttack', 0], [100, 50, 'strongDefence', 'fastAttack', 0], [-1000, 2000, 'fastAttack', 'fastAttack', 0]] as const) {
    const ships = (n: number): Partial<CountryState['forces']> => (n < 0 ? { destroyers: -n } : { destroyers: n / 5, carriers: n }); // below 0: no carriers
    const g = newGame(1);
    const big = (c: CountryState): boolean => c.jobs.unskilled.services > 600_000;
    const a = g.countries.find((c) => big(c) && c.seaNeighbours.some((n) => big(get(g, n.id)))) as CountryState;
    const d = get(g, (a.seaNeighbours.find((n) => big(get(g, n.id))) as { id: string }).id);
    g.turn = 11;
    declareStage(g, (id) => (id === a.data.id ? d.data.id : null));
    g.turn = 12;
    arm(a, { ground: navyA > navyD ? 9000 : 3000, ...ships(navyA) }); arm(d, { ground: navyD > navyA ? 9000 : 3000, ...ships(navyD) });
    warOrderStage(g, only({ [a.data.id]: { plan: planA }, [d.data.id]: { plan: planD } })); battleStage(g);
    const home = g.calcLog.entries.filter((e) => e.rule === 'battleLosses').map((e) => e.inputs.homeBonus);
    assert.equal(Math.sign(Object.values(g.wars)[0].front) + 0, sign, `${navyA} ${navyD} ${planA} ${planD}`);
    assert.deepEqual(home, sign < 0 || (planA === 'strongDefence' && navyD > 0) ? [1.2, 1] : [1, 1.2]);
  }
});

test('the report shows own numbers, the enemy\'s plan and the front, never the enemy\'s forces or losses; the front is public', () => {
  const g = atWarGame();
  const [a, d] = [get(g, 'peru'), get(g, 'chile')];
  arm(a, { ground: 9000, airDefence: 5 }); arm(d, { ground: 4321 });
  warOrderStage(g, only({ peru: { plan: 'fastAttack' } })); battleStage(g);
  const { front } = g.wars['peru|chile'];
  const [mine, theirs] = [yearlyReport(g, 12, 'peru'), yearlyReport(g, 12, 'chile')];
  assert.deepEqual([mine.wars[0].enemyLost, mine.wars[0].ownLost, theirs.wars[0].ownLost, theirs.wars[0].ownWaves], [Math.max(0, front), Math.max(0, -front), Math.max(0, front), Math.floor(4 * Math.max(0, front))]);
  assert.deepEqual([mine.wars[0].battle?.fought, mine.wars[0].declaredBy, mine.wars[0].sinceTurn], [{ ground: 9000, airDefence: 5 }, 'peru', 11]);
  const hidden = [4321, d.forces.ground, 4321 - d.forces.ground].flatMap((n) => [String(n), n.toLocaleString('en-US')]);
  for (const line of reportText(mine)) for (const n of hidden) assert.ok(!line.split(/[^\d,.]+/).includes(n), `${n} in: ${line}`);
  assert.deepEqual(publicData(g, 'chile').wars, [{ with: 'peru', declaredBy: 'peru', sinceTurn: 11, ownLost: Math.max(0, front), enemyLost: Math.max(0, -front), helper: '', supporter: '' }]);
  assert.deepEqual(publicData(g, 'france').wars, []);
});
