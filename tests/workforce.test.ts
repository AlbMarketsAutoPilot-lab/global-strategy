import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { populationStage, neutralInputs, migrationAccount } from '../src/game/population.ts';
import { calculate } from '../src/game/calclog.ts';
import {
  move, snapshot, checkLedger, takeFromPlaces, allUnassigned, placesTotal, placeKeys, sectorKeys, skillKeys, type Places,
} from '../src/game/ledger.ts';

// Phase 3 step 4 part A: worker accounts by level and place (unassigned or one of the 7 sectors).

test('turn 1: every worker is unassigned (startAllocation "allUnassigned"); level totals = sum of places', () => {
  const g = newGame(1);
  assert.equal(g.settings.startAllocation, 'allUnassigned');
  for (const c of g.countries) {
    for (const k of skillKeys) {
      assert.equal(c.jobs[k].unassigned, c.workers[k]);
      for (const s of sectorKeys) assert.equal(c.jobs[k][s], 0);
    }
    assert.equal(c.workforce, c.workers.unskilled + c.workers.skilled + c.workers.expert);
  }
});

test('takeFromPlaces: in proportion, whole people, adds up, never more than a place holds', () => {
  const p: Places = { ...allUnassigned(0), unassigned: 1, industry: 7, agriculture: 2, research: 0 };
  for (let n = 0; n <= placesTotal(p); n++) {
    const t = takeFromPlaces(p, n);
    assert.equal(placesTotal(t), n);
    for (const k of placeKeys) { assert.ok(t[k] >= 0 && t[k] <= p[k], `${k} n=${n}`); assert.ok(Number.isInteger(t[k])); }
  }
  assert.deepEqual(takeFromPlaces({ ...allUnassigned(0), industry: 50, services: 50 }, 10), { ...allUnassigned(0), industry: 5, services: 5 });
  assert.throws(() => takeFromPlaces(p, 11));
  assert.throws(() => takeFromPlaces(p, 1.5));
});

test('ledger: moves between places keep level totals and workforce; old level-only addresses are refused', () => {
  const g = newGame(1);
  const c = g.countries[0];
  const id = c.data.id;
  const before = snapshot(g);
  const wf = c.workforce;
  move(g, { from: `${id}.workers.skilled.unassigned`, to: `${id}.workers.skilled.administration`, amount: 10, reason: 'test' });
  assert.equal(c.jobs.skilled.administration, 10);
  assert.equal(c.workers.skilled, placesTotal(c.jobs.skilled));
  assert.equal(c.workforce, wf);
  move(g, { from: `${id}.workers.expert.unassigned`, to: 'outside.population.workers', amount: 3, reason: 'test' });
  assert.equal(c.workforce, wf - 3);
  assert.deepEqual(checkLedger(before, g), []);
  assert.throws(() => move(g, { from: `${id}.workers.skilled`, to: 'outside.population.workers', amount: 1, reason: 'test' }));
  assert.throws(() => move(g, { from: `${id}.workers.skilled.mining`, to: 'outside.population.workers', amount: 1, reason: 'test' }));
  assert.throws(() => move(g, { from: `${id}.workers.skilled.research`, to: 'outside.population.workers', amount: 1, reason: 'test' }), /below 0/);
});

// Spreads every country's workers over all places (a logged calculation before turn 1), so that stage 4 has
// sectors to take leavers from.
function spread(g: GameState): void {
  for (const c of g.countries) {
    const id = c.data.id;
    const moves: { from: string; to: string; amount: number; reason: string }[] = [];
    for (const k of skillKeys) {
      const each = Math.floor(c.workers[k] / placeKeys.length);
      if (each > 0) for (const s of sectorKeys) moves.push({ from: `${id}.workers.${k}.unassigned`, to: `${id}.workers.${k}.${s}`, amount: each, reason: 'test spread' });
    }
    calculate(g, { rule: 'testSpread', section: '8', subject: id, inputs: {}, result: {}, moves });
  }
}

const hOf = (id: string) => { let n = 0; for (const ch of id) n += ch.charCodeAt(0); return n % 3 === 0 ? -30 : n % 3 === 1 ? 50 : 0; };

function play(seed: number, turns: number): GameState {
  const g = newGame(seed);
  spread(g);
  const run = { ...stages, nationalDevelopment: (s: GameState) => populationStage(s, (id) => ({ ...neutralInputs, happiness: hOf(id) })) };
  for (let t = 0; t < turns; t++) {
    const turn = g.turn;
    nextTurn(g, { stages: run }); // fails if a change is not logged or the totals do not balance
    for (const m of g.ledger.moves) {
      if (m.turn !== turn || m.kind !== 'workers') continue;
      // joiners (new workers, immigrants) arrive unassigned
      if (m.from === 'outside.population.workers' || m.from === migrationAccount) assert.match(m.to, /\.unassigned$/, m.reason);
    }
    for (const c of g.countries) {
      for (const k of skillKeys) {
        assert.equal(c.workers[k], placesTotal(c.jobs[k]));
        for (const p of placeKeys) assert.ok(Number.isInteger(c.jobs[k][p]) && c.jobs[k][p] >= 0);
      }
      assert.equal(c.workforce, Math.round(c.people.workingAge * g.settings.workforceShare));
    }
  }
  return g;
}

test('20 turns with workers in sectors: leavers taken from every place, joiners unassigned, totals balance, same seed same result', () => {
  const g = play(5, 20);
  let fromSectors = 0;
  for (const m of g.ledger.moves) {
    if ((m.to === 'outside.population.workers' || m.to === migrationAccount) && !m.from.endsWith('.unassigned')) fromSectors++;
  }
  assert.ok(fromSectors > 0, 'deaths, retirement and emigration also leave the sectors');
  const h = play(5, 20);
  assert.equal(JSON.stringify(h.countries), JSON.stringify(g.countries));
  assert.equal(JSON.stringify(h.ledger), JSON.stringify(g.ledger));
});
