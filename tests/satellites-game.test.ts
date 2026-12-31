// 14 turns in which most countries may have satellites (Phase 12 step 5e), with random goals, wars, attacks in space and empty treasuries,
// against a model written here. It takes its numbers from the countries before and after each part of the turn, not from the log.
// Satellites cost a fiftieth here, so that many countries have some, and wars may start on turn 3.
import { noUprisings } from './calm.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CountryState } from '../src/game/world-turn1.ts';
import { calculate, inflationReason, inflationRule } from '../src/game/calclog.ts';
import { satelliteView } from '../src/game/knowledge.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import type { GameState } from '../src/game/state.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const PRICE = 40_000_000;
const UPKEEP = 6_000_000;
const MATERIALS = { rareEarthsT: 800, lithiumT: 400, bauxiteKt: 2000, oilKbd: 2000 };
const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299709) % 10007) / 10007;
interface Seen { money: number; have: number; budget: number }

test('14 turns with satellites follow a model written here', () => {
  const seen: Record<string, number> = {};
  const count = (k: string, when = true): void => { if (when) seen[k] = (seen[k] ?? 0) + 1; };
  let start = new Map<string, Seen>();
  let firstMove = 0;
  let ready = new Map<string, Seen>();
  const goals = new Map<string, number>();
  let attack = new Map<string, { at: string; n: number }>(); // one enemy a year, also with several wars
  let built = new Map<string, number>();
  let expected = new Map<string, number>();
  const may = (c: CountryState): boolean => (c.research.level.space ?? 0) > 2 && (c.research.level.semiconductors ?? 0) > 1;

  const own: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    afterPayments: (g) => {
      // Some lose most of their money, so that they cannot pay the upkeep.
      for (const [i, c] of g.countries.entries()) {
        if (c.milSatellites === 0 || pick(g.turn, i, 1) > 0.12) continue;
        const lost = c.money - Math.floor(c.milSatellites * UPKEEP * pick(g.turn, i, 2));
        if (lost > 0) calculate(g, { rule: inflationRule, section: 'test', subject: c.data.id, inputs: {}, result: {}, moves: [{ from: `${c.data.id}.money`, to: 'outside.economy.money', amount: lost, reason: inflationReason }] });
      }
      firstMove = g.ledger.nextId;
      start = new Map(g.countries.map((c) => [c.data.id, { money: c.money, have: c.milSatellites, budget: 0 }]));
    },
    defence: (g) => {
      // Right after the upkeep of forces and satellites .
      for (const c of g.countries) {
        const was = start.get(c.data.id) as Seen;
        // Tributes and the forces come first.
        const before = g.ledger.moves.filter((m) => m.id >= firstMove && m.reason !== 'upkeep of the satellites');
        const net = before.reduce((n, m) => n + (m.to === `${c.data.id}.money` ? m.amount : 0) - (m.from === `${c.data.id}.money` ? m.amount : 0), 0);
        let [money, kept] = [was.money + net, 0];
        while (kept < was.have && money >= UPKEEP) { money -= UPKEEP; kept++; }
        assert.equal(c.milSatellites, kept, `${c.data.id} keeps what it pays, turn ${g.turn}`);
        assert.equal(c.money, money);
        count('lost, not paid', kept < was.have);
      }
      return () => (g.turn === 1 ? 0.1 : null);
    },
    satellites: (g) => (id) => { const i = g.countries.findIndex((c) => c.data.id === id); return pick(g.turn, i, 3) < 0.3 ? Math.floor(pick(g.turn, i, 4) * 8) : null; },
    afterSatellites: (g, results) => {
      for (const r of results) {
        const c = g.countries.find((x) => x.data.id === r.countryId) as CountryState;
        assert.equal(r.refusal === '', r.goal === 0 || may(c));
        if (r.refusal === '') goals.set(r.countryId, r.goal);
        count('refused', r.refusal !== '');
      }
      for (const c of g.countries) assert.equal(c.milSatelliteGoal, goals.get(c.data.id) ?? 0);
      ready = new Map(g.countries.map((c) => [c.data.id, { money: c.money, have: c.milSatellites, budget: c.budget.defence }]));
    },
    declare: (g) => {
      built = new Map();
      for (const c of g.countries) {
        const id = c.data.id;
        const was = ready.get(id) as Seen;
        const n = c.milSatellites - was.have;
        built.set(id, n);
        const mine = g.ledger.moves.filter((m) => m.turn === g.turn && m.from.startsWith(`${id}.`));
        const paid = mine.filter((m) => m.reason === 'new satellites').reduce((x, m) => x + m.amount, 0);
        assert.equal(paid, n * PRICE, 'the price of all of them');
        const lost = mine.filter((m) => m.reason === 'lost to budget efficiency' && g.calcLog.entries.find((e) => e.id === m.calcId)?.rule === 'satellitesBuilt').reduce((x, m) => x + m.amount, 0);
        assert.ok(Math.abs(paid + lost - (n * PRICE) / c.budgetEfficiency) <= 1, 'price and loss');
        assert.ok(n >= 0 && n <= Math.max(0, (goals.get(id) ?? 0) - was.have), 'never above the goal');
        assert.ok((n * PRICE) / c.budgetEfficiency <= was.budget + 1, 'never above the defence money');
        for (const [r, each] of Object.entries(MATERIALS)) assert.equal(mine.filter((m) => m.from === `${id}.stocks.${r}` && m.reason === 'satellites').reduce((x, m) => x + m.amount, 0), n * each, `${r} of ${id}`);
        count('built', n > 0);
        count('built several', n > 1);
        count('waits', n === 0 && (goals.get(id) ?? 0) > was.have);
      }
      return (id) => {
        const i = g.countries.findIndex((c) => c.data.id === id);
        const c = g.countries[i];
        return g.turn >= 3 && pick(g.turn, i, 5) < 0.4 ? c.landNeighbours[0]?.id ?? null : null;
      };
    },
    war: (g) => {
      attack = new Map();
      return (id) => {
        const i = g.countries.findIndex((c) => c.data.id === id);
        const enemies = Object.values(g.wars).filter((w) => w.attacker === id || w.defender === id).map((w) => (w.attacker === id ? w.defender : w.attacker));
        if (enemies.length === 0) return null;
        const at = enemies[Math.floor(pick(g.turn, i, 9) * enemies.length)];
        count('attack with several enemies', enemies.length > 1);
        const n = pick(g.turn, i, 6) < 0.8 ? Math.min(g.countries[i].milSatellites, 1 + Math.floor(pick(g.turn, i, 7) * 4)) : 0;
        attack.set(id, { at, n });
        return { plan: pick(g.turn, i, 8) < 0.5 ? 'fastAttack' : 'strongDefence', spaceAttack: enemies.length > 1 ? { [at]: n } : n };
      };
    },
    spyActions: (g) => {
      // Right before the battles: strike by strike, both sides from what they had.
      expected = new Map(g.countries.map((c) => [c.data.id, c.milSatellites]));
      for (const w of Object.values(g.wars).filter((x) => x.sinceTurn < g.turn)) {
        const s = [w.attacker, w.defender].map((id, k) => {
          const given = attack.get(id);
          const c = g.countries.find((x) => x.data.id === id) as CountryState;
          return { id, n: (expected.get(id) as number) - (built.get(id) as number), level: c.research.level.space ?? 0, order: given?.at === (k === 0 ? w.defender : w.attacker) ? given.n : 0, used: 0, hit: 0 };
        });
        for (const [i, x] of s.entries()) {
          const y = s[1 - i];
          const per = Math.max(1, x.level) / Math.max(1, y.level);
          while (x.used < x.order && x.used < x.n && x.used * per < y.n - 1e-9) x.used++;
          y.hit = Math.min(y.n, Math.floor(x.used * per + 1e-9));
        }
        for (const [i, x] of s.entries()) {
          expected.set(x.id, (expected.get(x.id) as number) - Math.min(x.n, x.used + x.hit));
          count('attack in space', x.used > 0);
          count('both attack', i === 0 && x.used > 0 && s[1].used > 0);
          count('hit by a different level', x.hit > 0 && x.hit !== s[1 - i].used);
        }
      }
      return () => null;
    },
    agreements: (g) => {
      for (const c of g.countries) assert.equal(c.milSatellites, expected.get(c.data.id), `${c.data.id} after the war in space, turn ${g.turn}`);
      return () => null;
    },
  };
  const game = playedGame(testSeed, true, 2, own, { settings: noUprisings });
  const g: GameState = game.state;
  g.settings = { ...g.settings, war: { ...g.settings.war, firstTurn: 3 as 11 }, satellites: { ...g.settings.satellites, price: PRICE as 2_000_000_000, materials: MATERIALS as unknown as typeof g.settings.satellites.materials } };
  for (const [i, c] of g.countries.entries()) if (i % 5 > 0) Object.assign(c.research.level, { space: 3 + (i % 3) * (i % 2 === 0 ? 1 : 2), semiconductors: 2 });
  for (let t = 1; t <= 14; t++) {
    game.play();
    for (const [i, c] of g.countries.entries()) {
      const n = c.milSatellites;
      if (n === 0 || i % 4 !== 0) continue;
      const near = new Set([...c.landNeighbours, ...c.seaNeighbours].map((x) => x.id));
      for (const x of g.countries) {
        if (x === c) continue;
        const v = satelliteView(g, c.data.id, x.data.id);
        const level = near.has(x.data.id) ? (n > 1 ? 2 : 1) : n > 4 ? 2 : n > 2 ? 1 : 0;
        assert.equal(v === null ? 0 : v.exact ? 2 : 1, level);
        if (v !== null) { assert.equal(v.forces.ground, level === 2 ? x.forces.ground : Number(x.forces.ground.toPrecision(1))); count(`sees ${level}`); }
      }
    }
    const some = g.countries.find((c) => c.milSatellites > 0);
    if (some !== undefined && t % 5 === 0) {
      const r = yearlyReport(g, t, some.data.id);
      assert.equal(r.satellites.now, some.milSatellites);
      assert.match(reportText(r).join('\n'), /military satellites: /);
    }
  }
  console.log(JSON.stringify(seen));
  for (const k of ['attack with several enemies', 'built', 'built several', 'waits', 'refused', 'lost, not paid', 'attack in space', 'both attack', 'hit by a different level', 'sees 1', 'sees 2']) assert.ok((seen[k] ?? 0) > 0, `the game must have this: ${k}`);
});
