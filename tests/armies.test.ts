// The armies on the big map (Phase 12 step 5b): where they stand, what they show, and that the page gets no hidden number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playedGame, testSeed, turnsToKeep } from '../src/dev/planned-turn.ts';
import { playerOrders, type Player, type PlayerOrders } from '../src/dev/player.ts';
import { morale } from '../src/game/war-terms.ts';
import { armsOf, boxesOf, brief, markerOf, nearest, starsOf, type Shown } from '../src/page/armies.ts';
import { capitals } from '../src/page/capitals.ts';
import type { ArmyView, WarView } from '../src/page/messages.ts';
import { mapBox } from '../src/page/shapes.ts';
import { countryViews, playerView, warViews } from '../src/page/view.ts';
import { wavesOf } from '../src/page/waves.ts';

const forces = { ground: 1, bombers: 2, drones: 4, airDefence: 8, destroyers: 16, battleships: 32, carriers: 64 };
const army = (land = 0, air = 0, sea = 0): ArmyView => ({ forces, satellites: 0, sight: null, attacking: null, soldiers: 0, morale: 1, parts: { science: 0, happiness: 0, victory: 0, weariness: 0, supplies: 0 }, levels: { land, air, sea, space: 20 }, reportTurn: null });
const war = (attacker: string, defender: string, front: number, bySea = false): WarView => ({ attacker, defender, sinceTurn: 11, front, bySea, armies: { attacker: army(), defender: null }, battle: null });

test('icons hold every force once, short numbers, and stars from the average level', () => {
  assert.deepEqual(armsOf(army(), true), [['land', 9], ['air', 6], ['sea', 112]]);
  assert.deepEqual(armsOf(army(), false), [['land', 9], ['air', 6]]);
  assert.deepEqual(armsOf({ ...army(), attacking: { ...forces, ground: 0, drones: 1, carriers: 0 } }, true), [['land', 8], ['air', 3], ['sea', 48]], 'only those who attack are at the front');
  assert.deepEqual([0, 850, 999, 1000, 6237, 9949, 9950, 24_000, 999_499, 999_500, 12_400_000].map(brief), ['0', '850', '999', '1.0k', '6.2k', '9.9k', '10k', '24k', '999k', '1.0m', '12m']);
  assert.deepEqual([0, 1, 2, 3, 6, 10, 14, 15, 20].map((n) => starsOf(army(n, n), false)), [0, 1, 1, 2, 3, 4, 4, 5, 5]);
  assert.deepEqual([starsOf(army(3, 3, 0), false), starsOf(army(3, 3, 0), true), starsOf(army(3, 2), false)], [2, 1, 1]);
});

test('the front goes from the border to the capital, and its place lies on the front line', () => {
  for (const [id, enemy] of [['poland', 'germany'], ['korea', 'japan'], ['russia', 'usa'], ['tunisia', 'italy']]) {
    const w = wavesOf(id, enemy);
    const home = ([x, y]: readonly [number, number]): number => Math.hypot(x - capitals[id].x, y - capitals[id].y);
    assert.deepEqual(w.front(0), w.meet);
    assert.ok(home(w.front(1)) < 1e-9, id);
    assert.ok(Math.abs(home(w.front(0.75)) - Math.min(w.radius, home(w.meet))) < 1e-9, id);
    for (const lost of [0.2, 0.4, 0.6]) assert.ok(home(w.front(lost)) >= Math.min(w.radius, home(w.meet)) - 1e-9, `${id} ${lost}: inside the fourth wave`);
  }
  // From Alaska the short way to Moscow goes over the edge of the map, so Russia stands on the left.
  assert.equal(nearest(capitals.russia.x, 'russia', 'usa', wavesOf('usa', 'russia').meet[0]), capitals.russia.x - 2832);
  assert.equal(nearest(5, 'france', 'germany', 3000), 5);
  const m = markerOf(war('usa', 'russia', 0, true), null, (id) => id, { x: 400, y: 0, w: 600, h: 265, screen: 984 });
  assert.ok(m.tags[1].at[0] < m.tags[0].at[0]);
  // When the front line has passed the capital, the armies wait before it, not behind it.
  const w = wavesOf('poland', 'germany');
  assert.ok(Math.hypot(w.front(0.72)[0] - capitals.poland.x, w.front(0.72)[1] - capitals.poland.y) < w.radius + 1e-9);
  assert.ok(w.front(0.72)[0] < capitals.poland.x);
});

test('markers never cover each other, stay in the picture, and are small on phones and for small countries', () => {
  const pairs: [string, string, boolean][] = [['germany', 'poland', false], ['japan', 'korea', true], ['italy', 'tunisia', true], ['usa', 'russia', true], ['chile', 'argentina', false], ['france', 'uk', true]];
  for (const [a, d, sea] of pairs) for (const front of [-1, -0.6, -0.1, 0, 0.3, 0.8, 1]) for (const screen of [374, 984]) for (const w of [150, 600, 1600]) {
    const h = (w * mapBox[3]) / mapBox[2];
    const [invaded, other] = front >= 0 ? [d, a] : [a, d];
    const at = wavesOf(invaded, other).front(Math.abs(front));
    // The front near a corner of the picture, but never beyond the map.
    const shown: Shown = { x: Math.min(mapBox[0] + mapBox[2] - w, Math.max(mapBox[0], at[0] - w * 0.02)), y: Math.min(mapBox[1] + mapBox[3] - h, Math.max(mapBox[1], at[1] - h * 0.02)), w, h, screen };
    const m = markerOf(war(a, d, front, sea), a, (id) => id, shown);
    const what = `${a} ${d} ${front} ${screen} ${w}`;
    const [x, y] = boxesOf(m, w / screen);
    assert.ok(x[0] >= y[2] || y[0] >= x[2] || x[1] >= y[3] || y[1] >= x[3], `${what}: over each other`);
    if (at[0] > shown.x && at[0] < shown.x + w && at[1] > shown.y && at[1] < shown.y + h) {
      for (const b of [x, y]) assert.ok(b[0] >= shown.x && b[1] >= shown.y && b[2] <= shown.x + w + 1e-6 && b[3] <= shown.y + h + 1e-6, `${what}: outside`);
    }
    if (screen < 600) assert.ok(m.small, what);
    assert.deepEqual(m.tags.map((t) => [t.id, t.army === null]), [[a, false], [d, true]]);
  }
  const small = (w: number): boolean => markerOf(war('germany', 'poland', 0), null, (id) => id, { x: 0, y: 0, w, h: w / 2, screen: 984 }).small;
  assert.deepEqual([small(220), small(1600)], [false, true]);
});

test('the page gets the enemy army only with a valid spy report, and nothing hidden without one', () => {
  const player: Player = { id: 'japan', orders: {}, refused: [] };
  const game = playedGame(testSeed, true, turnsToKeep, playerOrders(player, true));
  const { state } = game;
  const turn = (orders: PlayerOrders): WarView | undefined => { player.orders = orders; player.refused = []; game.play(); return warViews(state, 'japan')[0]; };
  const country = (id: string) => state.countries.find((c) => c.data.id === id) as (typeof state.countries)[number];
  turn({ defence: 0.05, forces: { ground: 35, bombers: 20, airDefence: 5, destroyers: 15, battleships: 5, carriers: 20 } });
  for (let i = 0; i < 9; i++) turn({});
  let w = turn({ declare: 'korea' });
  const [seen, hidden] = [country('japan'), country('korea')];
  assert.ok(w && w.bySea && w.battle === null);
  for (const plan of ['bombing', 'fastAttack', null] as const) {
    if (plan !== null) w = turn({ war: { plan }, peace: {} });
    assert.ok(w);
    assert.equal(w.armies.defender, null);
    assert.deepEqual(w.armies.attacker?.forces, seen.forces);
    assert.equal(w.armies.attacker?.morale, morale(seen, state.wars['japan|korea'].winner === 1, state.settings, state.calcLog.entries.find((e) => e.rule === 'warSupplies' && e.subject === 'japan' && e.turn === state.turn - 1)?.result.supply ?? 1));
    if (plan !== null) assert.equal(w.battle?.bombing.includes('japan'), plan === 'bombing');
    // Everything the page gets, as text: none of the enemy's large hidden numbers is in it.
    const all = JSON.stringify([warViews(state, 'japan'), countryViews(state, 'japan'), playerView(state, player)]);
    const secrets = [...Object.values(hidden.forces), hidden.money].filter((n) => n >= 1000);
    assert.ok(secrets.length > 3);
    for (const n of secrets) assert.ok(!new RegExp(`[:,\\[]${n}[,}\\]]`).test(all), `a hidden number is on the page: ${n}`);
  }
  assert.equal(w?.battle?.crossed, w?.front ? 'japan' : null);
  // Another viewer without reports knows neither army; nobody playing sees both.
  assert.deepEqual(warViews(state, 'france')[0].armies, { attacker: null, defender: null });
  assert.deepEqual(warViews(state)[0].armies.defender?.forces, hidden.forces);

  w = turn({ war: { plan: 'fastAttack', attack: { ground: 0.5, carriers: 0 } }, peace: {}, spying: { counterSpying: 0.1, 'korea': 0.9 } });
  if (w && w.front >= 0) assert.deepEqual([w.armies.attacker?.attacking?.ground, w.armies.attacker?.attacking?.carriers, w.armies.attacker?.attacking?.bombers], [Math.floor(seen.forces.ground / 2), 0, seen.forces.bombers]);
  const page = playerView(state, player);
  assert.deepEqual([page?.attackShares.ground, page?.attackShares.carriers, page?.attackShares.drones], [0.5, 0, 1]);
  assert.ok(page?.attackNeeds && page.attackNeeds.oil === 5 * page.attackNeeds.food && page.war?.bySea);
  assert.deepEqual([w?.armies.defender?.parts?.weariness, w?.armies.defender?.parts?.supplies], [null, null], 'a report says nothing about them');
  const report = countryViews(state, 'japan').find((c) => c.id === 'korea')?.report;
  assert.ok(w && report, 'the spies succeeded');
  assert.equal(w.armies.defender?.reportTurn, report.turn);
  assert.deepEqual(w.armies.defender?.forces, report.forces);
  assert.equal(w.armies.defender?.soldiers, report.soldiers);

  // Satellites (step 5e): exact numbers of now replace those of the report; without a report only forces and satellites are known.
  const [japan, korea] = ['japan', 'korea'].map((id) => state.countries.find((c) => c.data.id === id) as (typeof state.countries)[number]);
  korea.milSatellites = 3;
  const enemy = (n: number) => { japan.milSatellites = n; return warViews(state, 'japan')[0].armies.defender; };
  assert.deepEqual([enemy(2)?.forces, enemy(2)?.satellites, enemy(2)?.sight, enemy(2)?.soldiers], [korea.forces, 3, 'exact', report.soldiers]);
  assert.deepEqual([enemy(1)?.forces, enemy(1)?.sight], [report.forces, null], 'an exact report is better than rounded numbers');
  state.calcLog.entries = state.calcLog.entries.filter((e) => e.rule !== 'spyingAttempt');
  assert.equal(enemy(0), null);
  const rough = enemy(1);
  assert.deepEqual([rough?.sight, rough?.forces.ground, rough?.soldiers, rough?.morale, rough?.levels, rough?.attacking], ['rounded', Number(korea.forces.ground.toPrecision(1)), null, null, null, null]);
  assert.equal(starsOf(rough as ArmyView, true), 0);
});
