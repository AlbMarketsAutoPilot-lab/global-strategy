// 14 turns with wars, cheap atomic bombs, strikes and answers (Phase 12 step 8) against a model written here. It takes its numbers from the
// countries before and after each part of the turn, not from the log. Bombs cost a fiftieth here and wars may start on turn 3. In two of three wars both
// armies stay at home, so that only the bombs change people, forces and machines and every number can be checked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCalcLog, calcSnapshot } from '../src/game/calclog.ts';
import { reportOn, satelliteView } from '../src/game/knowledge.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import type { GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const [PRICE, UPKEEP, URANIUM] = [100_000_000, 10_000_000, 40];
const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299709) % 10007) / 10007;
const per = { ground: 10, bombers: 3, drones: 3, airDefence: 3, destroyers: 3, battleships: 6, carriers: 6 } as const;
type Force = keyof typeof per;
const FORCES = Object.keys(per) as Force[];
const power = (n: number, share: number): number => { let x = 1; while (n-- > 0) x *= 1 - share; return x; };
interface Strike { by: string; on: string; turn: number; sent: number; arrived: number; first: boolean; survival: boolean }

test('14 turns with atomic bombs follow a model written here', () => {
  const seen: Record<string, number> = {};
  const count = (k: string, when = true): void => { if (when) seen[k] = (seen[k] ?? 0) + 1; };
  const find = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
  const strikes: Strike[] = [];
  const answers = new Map<string, number>();
  let goals = new Map<string, number>();
  let before = new Map<string, { have: number; budget: number }>();
  let built = new Map<string, number>();
  let orders = new Map<string, number>();
  let expected = new Map<string, Record<string, number>>();
  let quiet = new Set<string>();
  let friends = new Set<string>();
  const shunned = new Map<string, number>();
  const banned = new Map<string, number>();
  const newForces = (g: GameState, id: string, k: Force): number => armies.get(id)?.[k] === undefined ? 0 : find(g, id).forces[k] - (armies.get(id) as Record<Force, number>)[k];
  let armies = new Map<string, Record<Force, number>>();

  const own: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    defence: (g) => () => (g.turn === 1 ? 0.15 : null),
    forces: (g) => () => (g.turn === 1 ? { ground: 50, bombers: 30, airDefence: 20 } : null),
    science: (g) => (id) => (g.turn === 1 && g.countries.findIndex((c) => c.data.id === id) % 3 === 0 ? { air: 5, space: 5, services: 1 } : null),
    alliances: (g) => (id) => { const c = find(g, id); return pick(g.turn, c.people.children % 1000, 11) < 0.4 ? { propose: c.landNeighbours.slice(0, 2).map((n) => ({ with: n.id, type: 'trade' as const })) } : null; },
    satellites: (g) => () => (g.turn === 2 ? 0 : null),
    atomicBombs: (g) => (id) => { const i = g.countries.findIndex((c) => c.data.id === id); return pick(g.turn, i, 1) < 0.4 ? Math.floor(pick(g.turn, i, 2) * 9) : null; },
    afterSatellites: (g, results) => {
      goals = new Map(g.countries.map((c) => [c.data.id, c.atomicBombGoal]));
      for (const r of results) count('refused', r.refusal !== '');
    },
    retaliation: (g) => (id) => { const i = g.countries.findIndex((c) => c.data.id === id); if (pick(g.turn, i, 3) > 0.3) return null; const n = Math.floor(pick(g.turn, i, 4) * 6); answers.set(id, n); return n; },
    war: (g) => {
      before = new Map(g.countries.map((c) => [c.data.id, { have: c.atomicBombs, budget: c.budget.defence }]));
      armies = new Map(g.countries.map((c) => [c.data.id, { ...c.forces }]));
      orders = new Map();
      quiet = new Set();
      return (id) => {
        const w = Object.values(g.wars).find((x) => x.attacker === id || x.defender === id);
        if (w === undefined) return null;
        const [i, c] = [g.countries.findIndex((x) => x.data.id === id), find(g, id)];
        const home = w.sinceTurn % 3 !== 0;
        if (home) quiet.add(id);
        const n = pick(g.turn, i, 5) < 0.35 ? Math.min(c.atomicBombs, c.forces.bombers, 1 + Math.floor(pick(g.turn, i, 6) * 3)) : 0;
        orders.set(id, n);
        return home ? { plan: 'strongDefence', attack: Object.fromEntries(FORCES.map((k) => [k, 0])), bombs: n } : { plan: 'fastAttack', bombs: n };
      };
    },
    afterWarOrders: (_g, results) => { for (const r of results) assert.equal(r.refusal, ''); },
    declare: (g) => {
      built = new Map();
      for (const c of g.countries) {
        const id = c.data.id;
        const was = before.get(id) as { have: number; budget: number };
        const n = c.atomicBombs - was.have;
        built.set(id, n);
        const mine = g.ledger.moves.filter((m) => m.turn === g.turn && m.from.startsWith(`${id}.`));
        assert.equal(mine.filter((m) => m.reason === 'new atomic bombs').reduce((x, m) => x + m.amount, 0), n * PRICE);
        assert.equal(mine.filter((m) => m.reason === 'atomic bombs' && m.from.endsWith('uraniumTu')).reduce((x, m) => x + m.amount, 0), n * URANIUM);
        assert.ok(n === 0 || ((n * PRICE) / c.budgetEfficiency <= was.budget + 1 && c.atomicBombs <= (goals.get(id) as number) && (c.research.level.air ?? 0) >= 8 && (c.research.level.space ?? 0) >= 8), 'paid, wanted and known');
        count('built', n > 0);
      }
      return (id) => {
        const i = g.countries.findIndex((c) => c.data.id === id);
        return g.turn >= 3 && pick(g.turn, i, 7) < 0.3 ? g.countries[i].landNeighbours[0]?.id ?? null : null;
      };
    },
    spying: (g) => (id) => { const c = find(g, id); return g.turn === 4 && c.landNeighbours[0] !== undefined ? { counterSpying: 1, [c.landNeighbours[0].id]: 5 } : null; },
    spyActions: (g) => {
      // Right before the bombs: what every country must have after them.
      expected = new Map();
      friends = new Set(Object.keys(g.alliances).filter((k) => g.alliances[k].status === 2));
      for (const c of g.countries) {
        const people = c.jobs;
        expected.set(c.data.id, { atomicBombs: c.atomicBombs, children: c.people.children, elderly: c.people.elderly, workingAge: c.people.workingAge, infrastructure: c.infrastructure, industry: c.capital.industry, farms: c.capital.agriculture,
          farmers: people.unskilled.agriculture + people.skilled.agriculture + people.expert.agriculture, services: people.unskilled.services, ...Object.fromEntries(FORCES.map((k) => [k, c.forces[k]])) });
      }
      for (const w of Object.values(g.wars).filter((x) => x.sinceTurn < g.turn && Math.abs(x.front) < 1)) {
        const s = [w.attacker, w.defender].map((id) => {
          const c = find(g, id);
          const old = Object.fromEntries(FORCES.map((k) => [k, Math.max(0, c.forces[k] - Math.max(0, newForces(g, id, k)))])) as Record<Force, number>;
          const need = FORCES.reduce((n, k) => n + old[k] * per[k], 0);
          const have = c.jobs.unskilled.military + c.jobs.skilled.military + c.jobs.expert.military;
          const share = need > have ? have / need : 1;
          const can = Math.max(0, Math.min(c.atomicBombs - (built.get(id) as number), Math.floor(old.bombers * share)));
          const air = 1 + 0.06 * 0 + g.settings.war.perLevel * (c.research.level.air ?? 0) + g.settings.war.perSemiconductorsLevel * (c.research.level.semiconductors ?? 0);
          return { id, c, can, first: Math.min(orders.get(id) ?? 0, can), bombers: Math.floor(old.bombers * share) * air, shield: Math.floor(old.airDefence * share) * air * 1.2, satellites: c.milSatellites };
        });
        for (const [i, x] of s.entries()) {
          const y = s[1 - i];
          const sent = y.first > 0 ? Math.max(x.first, Math.min(answers.get(x.id) ?? 0, x.can)) : x.first;
          if (sent === 0) continue;
          const shot = y.shield === 0 ? 0 : 0.1 * (y.shield / (y.shield + x.bombers));
          const arrived = Math.round(sent * (1 - shot) * (1 - 0.05 * Math.min(5, y.satellites)));
          strikes.push({ by: x.id, on: y.id, turn: g.turn, sent, arrived, first: x.first > 0, survival: x.first > 0 && i === 1 && w.front >= 0.75 });
          count('last stand', x.first > 0 && i === 1 && w.front >= 0.75);
          const mine = expected.get(x.id) as Record<string, number>;
          mine.atomicBombs -= sent;
          mine.bombers -= Math.round(sent * shot);
          count('strike', x.first > 0); count('answer', x.first === 0); count('both at once', i === 0 && x.first > 0 && y.first > 0);
          count('waits, just built', (built.get(x.id) as number) > 0);
        }
        for (const x of s) {
          const n = strikes.filter((k) => k.turn === g.turn && k.on === x.id).reduce((sum, k) => sum + k.arrived, 0);
          if (n === 0) continue;
          const e = expected.get(x.id) as Record<string, number>;
          for (const k of FORCES) e[k] = Math.round(e[k] * power(n, 0.3));
          for (const k of ['children', 'elderly']) e[k] = Math.round(e[k] * power(n, 0.03));
          for (const k of ['infrastructure', 'industry']) e[k] = Math.round(e[k] * power(n, 0.3));
          e.services = Math.round(e.services * power(n, 0.1));
          count(`${Math.min(3, n)} bombs`);
        }
      }
      return () => null;
    },
    agreements: (g) => {
      for (const c of g.countries) {
        const id = c.data.id;
        const e = expected.get(id) as Record<string, number>;
        assert.equal(c.atomicBombs, e.atomicBombs, `bombs of ${id}, turn ${g.turn}`);
        assert.deepEqual([c.people.children, c.people.elderly, c.capital.agriculture, c.jobs.unskilled.agriculture + c.jobs.skilled.agriculture + c.jobs.expert.agriculture, c.jobs.unskilled.services], [e.children, e.elderly, e.farms, e.farmers, e.services], `${id}, turn ${g.turn}`);
        // Nobody bombs in the normal way here, so also after a battle only the bombs hit the economy.
        assert.deepEqual([c.infrastructure, c.capital.industry], [e.infrastructure, e.industry], `economy of ${id}, turn ${g.turn}`);
        if (!orders.has(id) || quiet.has(id)) for (const k of FORCES) assert.equal(c.forces[k], e[k], `${k} of ${id}, turn ${g.turn}`);
        else count('battle after bombs', strikes.some((k) => k.turn === g.turn && k.on === id));
      }
      for (const [i, c] of g.countries.entries()) {
        // Found by spies of this year while it prepares its first one: before the bombs of the year, so with the number it had then.
        const had = (before.get(c.data.id) as { have: number }).have + (built.get(c.data.id) as number);
        const started = g.calcLog.entries.find((e) => e.turn === g.turn && e.rule === 'atomicBombsBuilt' && e.subject === c.data.id)?.result.forNextYear ?? 0;
        if (had === 0 && started > 0 && g.countries.some((x) => reportOn(g, x.data.id, c.data.id)?.turn === g.turn)) { if (!banned.has(c.data.id)) banned.set(c.data.id, g.turn); count('uranium ban', i >= 0); }
              }
      const guilty = strikes.filter((k) => k.turn === g.turn && k.first && !k.survival).map((k) => k.by);
      for (const id of guilty) { shunned.set(id, g.turn + 3); if (!banned.has(id)) banned.set(id, g.turn); }
      for (const c of g.countries) assert.deepEqual([c.embargoUntil, c.uraniumBanSince], [shunned.get(c.data.id) ?? 0, banned.get(c.data.id) ?? 0], `sanctions on ${c.data.id}, turn ${g.turn}`);
      for (const pair of friends) if (pair.split('|').some((id) => guilty.includes(id))) { assert.equal(g.alliances[pair], undefined, pair); count('alliance ends'); } else assert.ok(g.alliances[pair] !== undefined, pair);
      return () => null;
    },
  };
  const game = playedGame(testSeed, true, 2, own);
  const g = game.state;
  const s = structuredClone(g.settings) as unknown as Record<string, any>;
  s.war.firstTurn = 3;
  Object.assign(s.alliances, { startRelation: 5, endRelation: -100 });
  s.atomicBombs = { ...s.atomicBombs, price: PRICE, materials: { uraniumTu: URANIUM }, needsLevel: { air: 8, space: 8 }, sanctionTurns: 4 }; // short, so that trade starts again in this game
  g.settings = s as unknown as GameState['settings'];
  for (const [i, c] of g.countries.entries()) if (i % 4 > 0) Object.assign(c.research.level, { air: 8 + (i % 3), space: 8 }); else c.research.level.air = 9;
  for (const [i, c] of g.countries.entries()) if (i % 6 === 1) c.milSatellites = 1 + (i % 7);
  for (let t = 1; t <= 14; t++) {
    const [money, calcs] = [snapshot(g), calcSnapshot(g)];
    game.play();
    assert.deepEqual([checkLedger(money, g), checkCalcLog(calcs, g)], [[], []]);
    // What users pay, and the harvests of the turn: from the strikes counted here.
    const total = (from: number, to: number): number => strikes.filter((k) => k.turn >= from && k.turn <= to).reduce((n, k) => n + k.arrived, 0);
    let hungry = 0;
    for (let y = Math.max(1, t - 5); y < t; y++) hungry += Math.max(0, Math.min(total(y, y), total(y - 9, y) - 2));
    for (const c of g.countries) assert.ok(Math.abs(c.harvest - power(hungry, 0.01)) < 1e-12, `harvest in turn ${t}`);
    count('hungry world', hungry > 0);
    const users = new Set(strikes.filter((k) => k.first && !k.survival && k.turn > t - 15).map((k) => k.by));
    for (const e of g.calcLog.entries.filter((x) => x.turn === t)) {
      if (e.rule === 'happiness') { assert.equal(e.inputs.atomicBombs ?? 0, users.has(e.subject) ? 60 : 0, `${e.subject} in turn ${t}`); count('less happiness', users.has(e.subject)); }
      if (e.rule === 'relation') { const [a, b] = (e.note as string).split(' and '); const n = [a, b].filter((id) => users.has(id)).length; assert.equal(e.inputs.atomicBombs ?? e.result.atomicBombs ?? 0, -100 * n + 0, e.note); count('worse relation', n > 0); }
    }
    // Who traded with whom this year: nobody with a user of bombs for four years, and never uranium to those under the ban.
    for (const e of g.calcLog.entries.filter((x) => x.turn === t && (x.rule === 'trade' || x.rule === 'foodTrade'))) {
      const [buyer, seller] = [e.subject, ((e.note as string).match(/(?:from|by) ([\w-]+)/) as string[])[1]];
      for (const a of [buyer, seller]) {
        assert.ok((shunned.get(a) ?? 0) < t, `${a} traded in turn ${t}`);
        count('trades again', shunned.has(a));
      }
      if (e.result.uraniumTu > 0) { assert.ok(!banned.has(buyer), `uranium for ${buyer}`); count('uranium sold'); }
    }
    for (const [i, c] of g.countries.entries()) for (const n of c.landNeighbours.slice(0, 1)) {
      const r = reportOn(g, c.data.id, n.id);
      if (r !== null && r.turn === t) count('spies see a start', r.bombsStarted > 0);
      const v = satelliteView(g, c.data.id, n.id);
      if (v !== null && i % 6 === 1) { const has = find(g, n.id).atomicBombs; assert.equal(v.atomicBombs, v.exact || has < 10 ? has : Number(has.toPrecision(1))); count('seen from space', has > 0); }
    }
  }
  assert.deepEqual(Object.values(g.bombings).map((x) => [x.by, x.target, x.turn, x.launched, x.arrived, !x.answer, x.survival]), strikes.map((k) => [k.by, k.on, k.turn, k.sent, k.arrived, k.first, k.survival]));
  if (process.env.SHOW) console.log(JSON.stringify(seen));
  for (const k of ['built', 'refused', 'strike', 'answer', 'both at once', 'waits, just built', '1 bombs', '2 bombs', '3 bombs', 'battle after bombs', 'alliance ends', 'hungry world', 'less happiness', 'worse relation', 'spies see a start', 'seen from space', 'uranium ban', 'uranium sold', 'trades again', 'last stand']) assert.ok((seen[k] ?? 0) > 0, `the game must have this: ${k}`);
});
