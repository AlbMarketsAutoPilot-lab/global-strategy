// The page gets no hidden number of another country (Phase 12 step 5b). It is a rule of the game, not of the design.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playedGame, testSeed, turnsToKeep } from '../src/dev/planned-turn.ts';
import { playerOrders, type Player, type PlayerOrders } from '../src/dev/player.ts';
import { morale } from '../src/game/war-terms.ts';
import { starsOf } from '../src/page/armies.ts';
import type { ArmyView, WarView } from '../src/page/messages.ts';
import { countryViews, playerView, warViews } from '../src/page/view.ts';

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
  assert.deepEqual(warViews(state, 'france')[0].armies, { attacker: null, defender: null, helper: null, supporter: null });
  assert.deepEqual(warViews(state)[0].armies.defender?.forces, hidden.forces);

  w = turn({ war: { plan: 'fastAttack', attack: { ground: 0.5, carriers: 0 } }, peace: {}, spying: { counterSpying: 0.1, 'korea': 0.9 } });
  if (w && w.front >= 0) assert.deepEqual([w.armies.attacker?.attacking?.ground, w.armies.attacker?.attacking?.carriers, w.armies.attacker?.attacking?.bombers], [Math.floor(seen.forces.ground / 2), 0, seen.forces.bombers]);
  const page = playerView(state, player);
  assert.deepEqual([page?.attackShares.ground, page?.attackShares.carriers, page?.attackShares.drones], [0.5, 0, 1]);
  assert.ok(page?.attackNeeds && page.attackNeeds.oil === 5 * page.attackNeeds.food && page.wars[0].bySea);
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
