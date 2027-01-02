import assert from 'node:assert/strict';
import test from 'node:test';
import { relativePlace, trialRanking, TrialHistory } from '../scripts/measurement.ts';
import { conquestRule } from '../src/game/conquest-terms.ts';
import { newGame } from '../src/game/state.ts';
import { declareStage } from '../src/game/wars.ts';

test('two orders against Peru count as one declaration in either country order', () => {
  for (const reverse of [false, true]) {
    const g = newGame(1);
    if (reverse) g.countries.reverse();
    g.turn = g.settings.war.firstTurn;
    for (const c of g.countries) c.happiness = 10;
    const orders = declareStage(g, id => id === 'chile' || id === 'bolivia' ? 'peru' : null);
    const h = new TrialHistory();
    h.observe(g.turn, g);
    h.observe(g.turn + 1, g);
    assert.equal(h.accepted + h.refused, orders.length);
    assert.deepEqual([h.accepted, h.refused, h.longest], [1, 1, 1]);
  }
});

test('closed wars include every front, even on absorption, and the final interval', () => {
  const g = newGame(1);
  const h = new TrialHistory();
  const entry = { turn: 22, subject: 'world', section: '29', result: {}, moveIds: [], changes: [] };
  g.calcLog.entries.push(
    { ...entry, id: 1, rule: conquestRule, inputs: { missed: 3, sinceTurn: 11, 'sinceTurn.a|b': 17 } },
    { ...entry, id: 2, rule: 'peace', inputs: { sinceTurn: 21 } },
    { ...entry, id: 3, rule: 'helpEnds', inputs: { sinceTurn: 1 } });
  h.observe(22, g);
  assert.deepEqual([h.ended, h.years, h.overFive, h.longest], [3, 17, 1, 11]);
});

test('liberation and reconquest cannot erase or repeat a first loss', () => {
  const g = newGame(1);
  const h = new TrialHistory();
  const loss = { by: 'chile', conqueror: 'chile', byWar: 1 as const, turn: 48, share: 1 };
  g.conquered.peru = loss;
  h.observe(48, g);
  delete g.conquered.peru;
  h.observe(49, g);
  g.conquered.peru = { ...loss, turn: 50 };
  g.conquered.bolivia = { ...loss, turn: 50 };
  h.observe(50, g);
  assert.deepEqual([h.losses(49), h.losses(50), h.losses(50, new Set(['peru']))], [1, 2, 1]);
});

test('trial rankings keep the relation cutoff at 50 and leave experimental settings intact', () => {
  const g = newGame(1);
  g.relations = { 'chile|peru': 50, 'bolivia|peru': 49 };
  for (const startRelation of [20, 50, 100]) {
    const settings = structuredClone(g.settings);
    Object.assign(settings.alliances, { startRelation });
    const list = trialRanking({ ...g, settings });
    assert.equal(list.find(x => x.id === 'chile')?.parts.relations, 100);
    assert.equal(list.find(x => x.id === 'bolivia')?.parts.relations, 0);
    assert.equal(settings.alliances.startRelation, startRelation);
  }
});

test('a lost group cannot rank first and the two endpoints are exact', () => {
  const at = new Map([['a', 1], ['b', 2]]);
  assert.ok(Number.isNaN(relativePlace([], at)));
  assert.equal(relativePlace(['a'], at), 0);
  assert.equal(relativePlace(['b'], at), 1);
});
