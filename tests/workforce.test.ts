import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { idleStart } from './idle-start.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { populationStage, neutralInputs, migrationAccount } from '../src/game/population.ts';
import { calculate } from '../src/game/calclog.ts';
import {
  move, snapshot, checkLedger, takeFromPlaces, allUnassigned, placesTotal, placeKeys, sectorKeys, skillKeys, type Places,
} from '../src/game/ledger.ts';

// Phase 3 step 4 part A: worker accounts by level and place (unassigned or one of the 13 workplaces).

test('startAllocation "allUnassigned": every worker is unassigned; level totals = sum of places', () => {
  const g = newGame(1, idleStart);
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
  const g = newGame(1, idleStart);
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
  assert.throws(() => move(g, { from: `${id}.workers.skilled.banking`, to: 'outside.population.workers', amount: 1, reason: 'test' }));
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
  const g = newGame(seed, idleStart);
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

// Phase 3 step 4 part B: allocation orders in stage 3.
import { allocate, workforceStage, allowedSectors, type WorkforceOrder } from '../src/game/workforce.ts';

function freshCountry(seed = 1) {
  const g = newGame(seed, idleStart);
  const c = g.countries[0];
  return { g, c, id: c.data.id };
}

test('only the jobs of the section 8 table; refused orders change nothing and are logged with a reason', () => {
  const { g, c, id } = freshCountry();
  const before = snapshot(g);
  const jobs = JSON.stringify(c.jobs);
  const bad: WorkforceOrder[] = [
    { level: 'unskilled', from: 'unassigned', to: 'administration', amount: 1 },
    { level: 'unskilled', from: 'unassigned', to: 'research', amount: 1 },
    { level: 'unskilled', from: 'unassigned', to: 'teaching', amount: 1 },
    { level: 'unskilled', from: 'unassigned', to: 'manufacturing', amount: 1 },
    { level: 'unskilled', from: 'unassigned', to: 'finance', amount: 1 },
    { level: 'skilled', from: 'unassigned', to: 'research', amount: 1 },
  ];
  const r = allocate(g, id, bad);
  for (const x of r) { assert.equal(x.done, false); assert.match(x.reason, /cannot work in/); }
  assert.equal(JSON.stringify(c.jobs), jobs);
  assert.deepEqual(checkLedger(before, g), []);
  const e = g.calcLog.entries.find((x) => x.id === r[0].calcId);
  assert.ok(e && e.rule === 'workforceAllocation' && e.result.refused === 1 && e.moveIds.length === 0 && /refused/.test(e.note ?? ''));
  for (const k of skillKeys) for (const s of allowedSectors[k]) {
    const ok = allocate(g, id, [{ level: k, from: 'unassigned', to: s, amount: 1 }]);
    assert.equal(ok[0].done, true, `${k} → ${s}`);
  }
  assert.equal(sectorKeys.length, 13);
  assert.deepEqual(allowedSectors.expert, sectorKeys);
});

test('over-allocation is refused: never more than a place holds, also across several orders', () => {
  const { g, c, id } = freshCountry();
  const n = c.jobs.skilled.unassigned;
  assert.match(allocate(g, id, [{ level: 'skilled', from: 'unassigned', to: 'industry', amount: n + 1 }])[0].reason, /over-allocation/);
  const r = allocate(g, id, [
    { level: 'skilled', from: 'unassigned', to: 'industry', amount: n - 5 },
    { level: 'skilled', from: 'unassigned', to: 'services', amount: 6 },
    { level: 'skilled', from: 'unassigned', to: 'services', amount: 5 },
  ]);
  assert.deepEqual(r.map((x) => x.done), [true, false, true]);
  assert.match(r[1].reason, /over-allocation/);
  assert.equal(c.jobs.skilled.unassigned, 0);
  assert.equal(c.workers.skilled, n);
});

test('bad orders are refused', () => {
  const { g, id } = freshCountry();
  const r = allocate(g, id, [
    { level: 'skilled', from: 'unassigned', to: 'unassigned', amount: 1 },
    { level: 'skilled', from: 'unassigned', to: 'industry', amount: 0 },
    { level: 'skilled', from: 'unassigned', to: 'industry', amount: 1.5 },
    { level: 'skilled', from: 'mining' as never, to: 'industry', amount: 1 },
    { level: 'master' as never, from: 'unassigned', to: 'industry', amount: 1 },
  ]);
  for (const x of r) assert.equal(x.done, false);
  assert.throws(() => allocate(g, 'atlantis', []));
});

test('first allocation: unassigned workers can all be placed at once (moveLimitAppliesToUnassigned false)', () => {
  const { g, c, id } = freshCountry();
  assert.equal(g.settings.moveLimitAppliesToUnassigned, false);
  const n = c.jobs.unskilled.unassigned;
  assert.equal(allocate(g, id, [{ level: 'unskilled', from: 'unassigned', to: 'agriculture', amount: n }])[0].done, true);
  assert.equal(c.jobs.unskilled.agriculture, n);
});

test('20% limit: people leaving a sector, all levels and orders together, at most 20% of its start size, rounded down', () => {
  const { g, c, id } = freshCountry();
  allocate(g, id, [
    { level: 'unskilled', from: 'unassigned', to: 'industry', amount: 900 },
    { level: 'skilled', from: 'unassigned', to: 'industry', amount: 109 },
  ]); // industry: 1,009 workers → at most 201 may leave
  const r = allocate(g, id, [
    { level: 'unskilled', from: 'industry', to: 'services', amount: 150 },
    { level: 'skilled', from: 'industry', to: 'administration', amount: 52 }, // 202 > 201: refused
    { level: 'skilled', from: 'industry', to: 'unassigned', amount: 51 }, // back to unassigned counts as leaving
    { level: 'unskilled', from: 'industry', to: 'agriculture', amount: 1 }, // 202: refused
  ]);
  assert.deepEqual(r.map((x) => x.done), [true, false, true, false]);
  assert.match(r[1].reason, /move limit: at most 51/);
  assert.match(r[3].reason, /move limit: at most 0/);
  // moving workers into a sector during the stage does not raise its limit
  const { g: g2, id: id2 } = freshCountry();
  allocate(g2, id2, [{ level: 'unskilled', from: 'unassigned', to: 'industry', amount: 100 }]);
  const r2 = allocate(g2, id2, [
    { level: 'unskilled', from: 'unassigned', to: 'industry', amount: 900 },
    { level: 'unskilled', from: 'industry', to: 'services', amount: 21 },
  ]);
  assert.deepEqual(r2.map((x) => x.done), [true, false]);
  assert.equal(c.workers.unskilled, placesTotal(c.jobs.unskilled));
});

// 20 turns with orders in stage 3: turn 1 places everyone, later turns try to move 30% of agriculture to industry
// (more than the limit: refused), 15% of agriculture to industry (allowed), and place the new unassigned workers.
function ordersFor(g: GameState) {
  return (id: string): WorkforceOrder[] => {
    const c = g.countries.find((x) => x.data.id === id) as GameState['countries'][number];
    const u = c.jobs.unskilled;
    const o: WorkforceOrder[] = [];
    const q = Math.floor(u.unassigned / 4);
    if (q > 0) for (const s of ['industry', 'agriculture', 'services', 'military'] as const) o.push({ level: 'unskilled', from: 'unassigned', to: s, amount: q });
    if (c.jobs.skilled.unassigned > 0) o.push({ level: 'skilled', from: 'unassigned', to: 'administration', amount: c.jobs.skilled.unassigned });
    if (c.jobs.expert.unassigned > 0) o.push({ level: 'expert', from: 'unassigned', to: 'research', amount: c.jobs.expert.unassigned });
    const a30 = Math.floor(u.agriculture * 0.3), a15 = Math.floor(u.agriculture * 0.15);
    if (a30 > 0) o.push({ level: 'unskilled', from: 'agriculture', to: 'industry', amount: a30 });
    if (a15 > 0) o.push({ level: 'unskilled', from: 'agriculture', to: 'industry', amount: a15 });
    o.push({ level: 'unskilled', from: 'unassigned', to: 'research', amount: 1 }); // never allowed
    return o;
  };
}

function playOrders(seed: number, turns: number) {
  const g = newGame(seed, idleStart);
  const results: ReturnType<typeof workforceStage>['orders'][] = [];
  const run = {
    ...stages,
    workforce: (s: GameState) => {
      const startSize = new Map(s.countries.map((c) => [c.data.id, JSON.parse(JSON.stringify(c.jobs))]));
      const r = workforceStage(s, ordersFor(s)).orders;
      results.push(r);
      for (const c of s.countries) {
        const before = startSize.get(c.data.id);
        for (const p of sectorKeys) {
          let was = 0, now = 0;
          for (const k of skillKeys) { was += before[k][p]; now += c.jobs[k][p]; }
          let leftP = 0;
          for (const x of r) if (x.done && x.order.from === p && g.calcLog.entries[x.calcId - 1].subject === c.data.id) leftP += x.order.amount;
          assert.ok(leftP <= Math.floor(was * s.settings.sectorMoveLimit + 1e-9), `${c.data.id} ${p}: ${leftP} left of ${was}`);
        }
      }
    },
  };
  for (let t = 0; t < turns; t++) {
    nextTurn(g, { stages: run }); // fails if a change is not logged or the totals do not balance
    for (const c of g.countries) for (const k of skillKeys) {
      assert.equal(c.workers[k], placesTotal(c.jobs[k]));
      for (const p of placeKeys) assert.ok(c.jobs[k][p] >= 0);
      for (const s of sectorKeys) if (!allowedSectors[k].includes(s)) assert.equal(c.jobs[k][s], 0, `${c.data.id} ${k} ${s}`);
    }
  }
  return { g, results };
}

test('20 turns with orders: limits hold, nothing over-allocated, totals balance, every order logged, same seed same result', () => {
  const { g, results } = playOrders(9, 20);
  let done = 0, refused = 0, limit = 0;
  for (const r of results) for (const x of r) { if (x.done) done++; else { refused++; if (/move limit/.test(x.reason)) limit++; } }
  assert.ok(done > 0 && refused > 0 && limit > 0);
  const logged = g.calcLog.entries.filter((e) => e.rule === 'workforceAllocation').length;
  assert.equal(logged, done + refused);
  const h = playOrders(9, 20).g;
  assert.equal(JSON.stringify(h.countries), JSON.stringify(g.countries));
  assert.equal(JSON.stringify(h.ledger), JSON.stringify(g.ledger));
  assert.equal(JSON.stringify(h.calcLog), JSON.stringify(g.calcLog));
});

test('stage 3 with no orders changes nothing', () => {
  const g = newGame(2, idleStart);
  const before = JSON.stringify(g);
  assert.deepEqual(workforceStage(g), { orders: [], enrolment: [] });
  assert.equal(JSON.stringify(g), before);
});
