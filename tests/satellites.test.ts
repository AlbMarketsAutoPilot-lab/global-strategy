// Military satellites (Phase 12 step 5e, sections 47 to 49): science, price, upkeep, sight, what they do in a war.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { calculate } from '../src/game/calclog.ts';
import { knownAbout, satelliteView } from '../src/game/knowledge.ts';
import { satelliteBoost, satelliteUpkeepReason, satelliteUpkeepRule, spaceFight } from '../src/game/satellite-terms.ts';
import { forcesClaim, materialOrders } from '../src/game/forces.ts';
import { economyStage } from '../src/game/production.ts';
import { expectedSatellites, satelliteStage, satelliteUpkeepStage } from '../src/game/satellites.ts';
import { settings } from '../src/game/settings.ts';
import { battleStage, declareStage, warOrderStage, type WarOrder } from '../src/game/wars.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const side = (satellites: number, attack = 0, level = 3) => ({ satellites, attack, level });

test('an order needs Military space 3 and Semiconductors 2 and a whole number', () => {
  const g = newGame(1);
  const c = get(g, 'peru');
  const order = (n: number): string => satelliteStage(g, (id) => (id === 'peru' ? n : null))[0].refusal;
  assert.match(order(1), /Military space level 3 and Semiconductors level 2/);
  c.research.level.space = 3;
  assert.match(order(1), /need Semiconductors level 2/);
  c.research.level.semiconductors = 2;
  c.research.level.space = 2;
  assert.match(order(1), /need Military space level 3/);
  c.research.level.space = 3;
  for (const bad of [-1, 1.5, NaN]) assert.match(order(bad), /whole number/);
  assert.equal(c.milSatelliteGoal, 0);
  assert.equal(order(2), '');
  assert.equal(c.milSatelliteGoal, 2);
  c.research.level.space = 0;
  assert.equal(order(0), ''); // giving up the goal needs nothing
});

test('the upkeep is 300 million each, without a department; what is not paid is lost', () => {
  for (const [money, kept] of [[900_000_000, 3], [899_999_999, 2], [299_999_999, 0]]) {
    const g = newGame(1);
    const c = get(g, 'peru');
    c.milSatellites = 3;
    c.money = money;
    assert.throws(() => calculate(g, { rule: satelliteUpkeepRule, section: '11', subject: 'peru', inputs: {}, result: {}, moves: [{ from: 'peru.money', to: 'outside.economy.money', amount: 5, reason: satelliteUpkeepReason }] }), /must be one move/);
    satelliteUpkeepStage(g);
    assert.equal(c.milSatellites, kept);
    assert.equal(c.money, money - kept * 300_000_000);
  }
});

test('each satellite adds 2% strength, at most 10%', () => {
  for (const [n, boost] of [[0, 1], [1, 1.02], [5, 1.1], [9, 1.1]]) assert.ok(Math.abs(satelliteBoost(n, settings) - boost) < 1e-12);
});

test('an attacking satellite is used up and destroys one; a higher level destroys more, a lower one fewer', () => {
  assert.deepEqual(spaceFight(side(5, 2), side(4)), [{ used: 2, lost: 0, destroyed: 2 }, { used: 0, lost: 2, destroyed: 0 }]);
  assert.deepEqual(spaceFight(side(5, 2, 6), side(4)), [{ used: 2, lost: 0, destroyed: 4 }, { used: 0, lost: 4, destroyed: 0 }]);
  assert.deepEqual(spaceFight(side(5, 3, 3), side(4, 0, 6)), [{ used: 3, lost: 0, destroyed: 1 }, { used: 0, lost: 1, destroyed: 0 }]);
  assert.deepEqual(spaceFight(side(5, 5), side(2)), [{ used: 2, lost: 0, destroyed: 2 }, { used: 0, lost: 2, destroyed: 0 }]); // no more than needed
  assert.deepEqual(spaceFight(side(5, 5, 6), side(4))[0], { used: 2, lost: 0, destroyed: 4 });
  assert.deepEqual(spaceFight(side(5, 5), side(0)), [{ used: 0, lost: 0, destroyed: 0 }, { used: 0, lost: 0, destroyed: 0 }]);
  assert.deepEqual(spaceFight(side(1, 1), side(1, 1)), [{ used: 1, lost: 0, destroyed: 0 }, { used: 1, lost: 0, destroyed: 0 }]); // both at once
  assert.deepEqual(spaceFight(side(5), side(5)), [{ used: 0, lost: 0, destroyed: 0 }, { used: 0, lost: 0, destroyed: 0 }]);
});

test('what satellites see: neighbours from 1, exact from 2, the world from 3, exact from 5; never more than units', () => {
  const g = newGame(1);
  const [me, chile, france] = ['peru', 'chile', 'france'].map((id) => get(g, id));
  for (const c of [chile, france]) { Object.assign(c.forces, { ground: 6240, drones: 951 }); c.milSatellites = 14; }
  const see = (n: number): (number | null)[] => { me.milSatellites = n; return [chile, france].map((c) => satelliteView(g, 'peru', c.data.id)?.forces.ground ?? null); };
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(see), [[null, null], [6000, null], [6240, null], [6240, 6000], [6240, 6000], [6240, 6240]]);
  me.milSatellites = 1;
  assert.deepEqual(satelliteView(g, 'peru', 'chile'), { by: 'peru', exact: false, forces: { ground: 6000, bombers: 0, drones: 1000, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 }, satellites: 10, atomicBombs: 0 });
  assert.equal(satelliteView(g, 'chile', 'chile'), null);
  assert.equal(knownAbout(g, 'peru', 'chile').report, null); // satellites are no spy report
  assert.equal(knownAbout(g, 'peru', 'peru').report?.satellites, 1);
});

/** Peru at war with Chile, turn 12, both with some ground forces and satellites. */
function atWar(peru: number, chile: number): GameState {
  const g = newGame(1);
  for (const id of ['peru', 'chile']) {
    const c = get(g, id);
    c.jobs.unskilled.services += c.jobs.unskilled.unassigned; c.jobs.unskilled.unassigned = 0;
    c.forces.ground = c.military = 1000;
    c.jobs.unskilled.services -= 10_000; c.jobs.unskilled.military += 10_000;
    Object.assign(c.research.level, { space: 3, semiconductors: 2 });
  }
  g.turn = 11;
  assert.equal(declareStage(g, (id) => (id === 'peru' ? 'chile' : null))[0].refusal, '');
  g.turn = 12;
  get(g, 'peru').milSatellites = peru;
  get(g, 'chile').milSatellites = chile;
  return g;
}
const play = (g: GameState, orders: Record<string, WarOrder>): string[] => { const out = warOrderStage(g, (id) => orders[id] ?? null).map((r) => r.refusal); battleStage(g); return out; };

test('in a war satellites help the army, attack only by order, and also when both armies stay at home', () => {
  const g = atWar(3, 2);
  play(g, { peru: { plan: 'fastAttack' } });
  assert.deepEqual([get(g, 'peru').milSatellites, get(g, 'chile').milSatellites], [3, 2]);
  const boosts = g.calcLog.entries.filter((e) => e.rule === 'battleLosses').map((e) => e.inputs.satelliteBoost);
  assert.deepEqual(boosts, [1.06, 1.04]);
  for (const e of g.calcLog.entries.filter((x) => x.rule === 'battleLosses')) {
    const rest = e.inputs.morale * e.inputs.planEffect * e.inputs.homeBonus * e.inputs.satelliteBoost;
    for (const k of ['ground', 'air', 'sea']) assert.ok(Math.abs(e.inputs[`${k}Strength`] / rest - (k === 'air' ? 1.06 : 1)) < 1e-9, k); // Semiconductors 2: +6% in the air
  }
  const h = atWar(3, 2);
  play(h, { peru: { plan: 'strongDefence', spaceAttack: 1 } });
  assert.ok(h.calcLog.entries.some((e) => e.rule === 'quietYear'));
  assert.deepEqual([get(h, 'peru').milSatellites, get(h, 'chile').milSatellites], [2, 1]);
  assert.equal(get(h, 'peru').people.workingAge, get(atWar(0, 0), 'peru').people.workingAge); // nobody dies
  const k = atWar(3, 2);
  assert.match(play(k, { peru: { plan: 'fastAttack', spaceAttack: 4 } }).join(), /only 3 satellites/);
  assert.match(play(atWar(3, 2), { peru: { plan: 'fastAttack', spaceAttack: 0.5 } }).join(), /whole number/);
  assert.equal(warOrderStage(newGame(1), (id) => (id === 'peru' ? { plan: 'fastAttack', spaceAttack: 0 } : null))[0].refusal, 'the country is not at war');
});

test('satellites built this year neither help nor attack nor can be hit', () => {
  const g = atWar(3, 3);
  for (const id of ['peru', 'chile']) calculate(g, { rule: 'satellitesBuilt', section: '48', subject: id, inputs: {}, result: { built: 2, forNextYear: 0, effective: 0, lost: 0 } });
  play(g, { peru: { plan: 'fastAttack', spaceAttack: 3 } });
  assert.deepEqual([get(g, 'peru').milSatellites, get(g, 'chile').milSatellites], [2, 2]);
  assert.ok(g.calcLog.entries.filter((e) => e.rule === 'battleLosses').every((e) => e.inputs.satelliteBoost === undefined));
});

test('at the coast satellites count for which of two equal fleets is the stronger one', () => {
  for (const [n, attacks] of [[0, 1], [1, 0]]) {
    const g = newGame(1);
    const both = ['japan', 'korea'].map((id) => get(g, id));
    for (const c of both) {
      c.jobs.unskilled.services += c.jobs.unskilled.unassigned; c.jobs.unskilled.unassigned = 0;
      Object.assign(c.forces, { ground: 1000, destroyers: 100, carriers: 100 });
      c.military = 1200;
      c.jobs.unskilled.services -= 10_900; c.jobs.unskilled.military += 10_900;
    }
    g.turn = 11;
    assert.equal(declareStage(g, (id) => (id === 'japan' ? 'korea' : null))[0].refusal, '');
    g.turn = 12;
    both[1].milSatellites = n;
    play(g, { japan: { plan: 'fastAttack' }, korea: { plan: 'fastAttack' } });
    assert.equal(g.calcLog.entries.find((e) => e.rule === 'battleLosses' && e.subject === 'japan')?.inputs.attacks, attacks);
  }
});

test('satellites come before new forces: materials, price with efficiency, and the money for next year\'s materials', () => {
  const g = newGame(1);
  const c = get(g, 'peru');
  Object.assign(c.research.level, { space: 3, semiconductors: 2 });
  c.milSatelliteGoal = 2;
  c.departmentShares.defence = 0.5;
  c.nationalIncome = 6_000_000_000;
  c.budgetEfficiency = 0.8;
  c.budget.defence = 2_900_000_000;
  c.money = 3_000_000_000;
  c.forceShares = { bombers: 1 };
  Object.assign(c.stocks, { rareEarthsT: 40_000, lithiumT: 20_000, bauxiteKt: 105_000, oilKbd: 105_000 });
  c.jobs.unskilled.military = 30_000;
  const before = forcesClaim(g, c, {});
  assert.deepEqual([before.rareEarthsT, before.lithiumT], [40_000, 20_000]);
  assert.ok((before.bauxiteKt as number) > 100_000 && (before.oilKbd as number) > 100_000);
  assert.equal(expectedSatellites(g, c).next, 1);
  economyStage(g);
  assert.equal(c.milSatellites, 1);
  const paid = g.ledger.moves.filter((m) => m.from === 'peru.money' && m.calcId === g.calcLog.entries.find((e) => e.rule === 'satellitesBuilt')?.id).map((m) => m.amount);
  assert.deepEqual(paid, [2_000_000_000, 500_000_000]);
  const orders = materialOrders(g).filter((o) => o.countryId === 'peru');
  assert.equal(orders.find((o) => o.resource === 'rareEarthsT')?.amount, 50_000); // a quarter more than one needs
  assert.equal(orders.find((o) => o.resource === 'lithiumT')?.amount, 25_000);
  const cost = orders.reduce((n, o) => n + o.amount * (g.prices[o.resource as 'lithiumT'] as number), 0);
  assert.ok(c.budget.defence >= cost, `${c.budget.defence} left for materials of ${cost}`);
  assert.ok(c.forces.bombers > 1000); // the rest of the money goes to the forces
});
