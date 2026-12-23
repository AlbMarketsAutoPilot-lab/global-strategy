// 14 turns with random wars, armies, sciences, plans, missiles and spies (Phase 12 step 3) against a model written here. It takes its
// numbers from the countries (the army after the upkeep, what they hold before and after the battles), not from the log.
// Wars may start on turn 3 here, so that a short game has many battles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/game/state.ts';
import { forceKeys, systemKeys, type CountryState, type ForceKey } from '../src/game/world-turn1.ts';
import { calculate } from '../src/game/calclog.ts';
import { reportOn } from '../src/game/knowledge.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { sea140 } from '../src/maps/sea140.ts';
import type { WarOrder } from '../src/game/wars.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

type Units = Record<ForceKey, number>;
interface Before { army: Units; soldiers: number; people: number; workingAge: number; workforce: number; happiness: number; level: Record<string, number> }
interface War { a: string; d: string; since: number; front: number; won: string }

const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299709) % 10007) / 10007;
const military = (c: CountryState): number => c.jobs.unskilled.military + c.jobs.skilled.military + c.jobs.expert.military;
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const heads = (f: Units): number => 10 * f.ground + 3 * (f.bombers + f.drones + f.airDefence + f.destroyers) + 6 * (f.battleships + f.carriers);
const all = (f: Units): number => f.ground + f.bombers + f.drones + f.airDefence + f.destroyers + f.battleships + f.carriers;
const fleet = (f: Units): number => f.destroyers + f.battleships + f.carriers / 4;
const PLANS = ['fastAttack', 'bombing', 'strongDefence'] as const;
const WINS: Record<string, string> = { fastAttack: 'bombing', bombing: 'strongDefence', strongDefence: 'fastAttack' };
const near = (x: number, y: number, what: string): void => assert.ok(Math.abs(x - y) <= 1e-9, `${what}: ${x}, expected ${y}`);
const FIRST = 3;

test('14 turns of random wars follow a model written here', () => {
  const seen: Record<string, number> = {};
  const count = (k: string, when = true): void => { if (when) seen[k] = (seen[k] ?? 0) + 1; };
  const wars: War[] = [];
  const at = (id: string): War | undefined => wars.find((w) => w.a === id || w.d === id);
  const index = new Map<string, number>();
  let oldArmy = new Map<string, Units>();
  let purse = new Map<string, number>();
  let orders = new Map<string, WarOrder>();
  let valid = new Map<string, WarOrder>();
  let rockets = new Map<string, number>();
  let deadThisTurn = 0;

  const own: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    defence: (g) => (id) => (g.turn === 1 && (index.get(id) as number) % 5 !== 0 ? 0.1 + 0.3 * pick(1, index.get(id) as number, 1) : null),
    forces: (g) => (id) => {
      const i = index.get(id) as number;
      if (g.turn !== 1) return null;
      const w = { ground: 5, bombers: 3 * pick(1, i, 3), drones: 3 * pick(1, i, 4), airDefence: 3 * pick(1, i, 5) };
      return g.countries[i].data.coastal ? { ...w, destroyers: 3 * pick(1, i, 6), battleships: 2 * pick(1, i, 15), carriers: 3 * pick(1, i, 16) } : w;
    },
    spying: (g) => (id) => { const w = at(id); return w !== undefined && pick(g.turn, index.get(id) as number, 7) < 0.5 ? { [w.a === id ? w.d : w.a]: 1 } : null; },
    afterForces: (g) => {
      oldArmy = new Map(g.countries.map((c) => [c.data.id, { ...c.forces }]));
      purse = new Map(g.countries.map((c) => [c.data.id, c.budget.defence]));
    },
    war: (g) => {
      orders = new Map();
      g.countries.forEach((c, i) => {
        if (i % 7 === 6 || (at(c.data.id) === undefined && pick(g.turn, i, 8) < 0.95)) return;
        orders.set(c.data.id, { plan: PLANS[Math.floor(3 * pick(g.turn, i, 9))], adapt: pick(g.turn, i, 10) < 0.6, missiles: (c.research.level.space ?? 0) >= 2 && pick(g.turn, i, 11) < 0.7 });
      });
      return (id) => orders.get(id) ?? null;
    },
    afterWarOrders: (g, results) => {
      valid = new Map(); rockets = new Map();
      for (const c of g.countries) {
        const [id, o] = [c.data.id, orders.get(c.data.id)];
        const r = results.find((x) => x.countryId === id);
        const [war, army] = [at(id), oldArmy.get(id) as Units];
        assert.equal(r !== undefined, war !== undefined || o !== undefined, id);
        const planes = army.bombers + army.drones;
        const fine = o !== undefined && war !== undefined && !(o.missiles && ((c.research.level.space ?? 0) < 3 || army.bombers === 0)) && !(o.plan === 'bombing' && (planes === 0 || planes < 0.1 * all(army)));
        if (o !== undefined) { assert.equal(r?.refusal === '', fine, `${id}: ${r?.refusal}`); count('refused', !fine); }
        assert.equal(c.warPlan, war === undefined ? 0 : fine ? PLANS.indexOf(o.plan) + 1 : 3, id);
        let spent = 0;
        if (fine) {
          valid.set(id, o);
          if (o.missiles) {
            let n = army.bombers;
            while (n > 0 && Math.ceil(Number(((n * 20_000) / c.budgetEfficiency).toFixed(4))) > (purse.get(id) as number)) n--;
            rockets.set(id, n);
            spent = Math.ceil(Number(((n * 20_000) / c.budgetEfficiency).toFixed(4)));
            count('missiles', n > 0);
          }
        }
        assert.ok(Math.abs((purse.get(id) as number) - spent - c.budget.defence) <= (spent > 0 ? 1 + 1e-9 * spent : 0), `${id} missiles`); // rounding up ignores billionths
      }
    },
    declare: (g) => (id) => {
      const i = index.get(id) as number;
      const c = g.countries[i];
      if (i % 7 === 6 || pick(g.turn, i, 12) > 0.35) return null;
      const near_ = [...c.landNeighbours, ...c.seaNeighbours];
      return near_.length > 0 ? near_[Math.floor(near_.length * pick(g.turn, i, 13))].id : null;
    },
    afterDeclare: (g, results) => {
      for (const r of results) {
        const c = g.countries[index.get(r.countryId) as number];
        const calm = c.system === 'marketDemocracy' || c.system === 'socialDemocracy';
        const fine = g.turn >= FIRST && !(calm && c.happiness <= 0) && at(r.countryId) === undefined && at(r.target) === undefined;
        assert.equal(r.refusal === '', fine, `${r.countryId} ${r.target}: ${r.refusal}`);
        count('war refused', !fine); count('unhappy democracy', r.refusal.includes('democracy'));
        if (fine) { wars.push({ a: r.countryId, d: r.target, since: g.turn, front: 0, won: '' }); count('war'); }
      }
    },
    afterSpyActions: (g) => {
      // In some countries a third of the soldiers go home before the battle.
      for (const w of wars) for (const id of [w.a, w.d]) {
        const c = g.countries[index.get(id) as number];
        const n = Math.floor(c.jobs.unskilled.military / 3);
        if (n > 0 && pick(g.turn, index.get(id) as number, 14) < 0.2) calculate(g, { rule: 'test', section: '48', subject: id, inputs: {}, result: {}, moves: [{ from: `${id}.workers.unskilled.military`, to: `${id}.workers.unskilled.services`, amount: n }] });
      }
      model = predict(g);
    },
    agreements: (g) => { check(g); return () => null; },
  };

  let before = new Map<string, Before>();
  let model = new Map<string, Units>(); // what each army must be after the battles

  function predict(g: GameState): Map<string, Units> {
    before = new Map(g.countries.map((c) => [c.data.id, { army: { ...c.forces }, soldiers: military(c), people: people(c), workingAge: c.people.workingAge, workforce: c.workforce, happiness: c.happiness, level: { ...c.research.level } }]));
    const out = new Map([...before].map(([id, b]) => [id, { ...b.army }]));
    for (const w of wars) {
      if (w.since === g.turn) continue;
      const ids = [w.a, w.d];
      const b = ids.map((id) => before.get(id) as Before);
      const get = (id: string): CountryState => g.countries[index.get(id) as number];
      const u = ids.map((id, i) => {
        const x = { ...(oldArmy.get(id) as Units) };
        const need = heads(x);
        if (b[i].soldiers < need) for (const k of forceKeys) x[k] = Math.floor((x[k] * b[i].soldiers) / need);
        count('short of soldiers', b[i].soldiers < need);
        count('new power waits', all(b[i].army) > all(oldArmy.get(id) as Units));
        return x;
      });
      const start = u.map((x) => ({ ...x }));
      const plan = ids.map((id, i) => {
        const mine = valid.get(id)?.plan ?? 'strongDefence';
        if (!valid.get(id)?.adapt || reportOn(g, id, ids[1 - i])?.turn !== g.turn) return mine;
        const theirs = valid.get(ids[1 - i])?.plan ?? 'strongDefence';
        const answer = PLANS.find((p) => WINS[p] === theirs) as string;
        const have = b[i].army;
        if (answer === 'bombing' && (have.bombers + have.drones === 0 || have.bombers + have.drones < 0.1 * all(have))) return mine;
        count('adapted', answer !== mine);
        return answer;
      });
      const spirit = ids.map((id, i) => {
        const l = b[i].level;
        return 1 + Math.min(0.6, 0.03 * ((l.land ?? 0) + (l.sea ?? 0) + (l.air ?? 0) + (l.space ?? 0))) + 0.002 * b[i].happiness + (w.won === id ? 0.1 : 0);
      });
      const effect = [0, 1].map((i) => (WINS[plan[i]] === plan[1 - i] ? 1.25 : WINS[plan[1 - i]] === plan[i] ? 0.8 : 1));
      const over = !get(w.a).landNeighbours.some((n) => n.id === w.d);
      let guest = w.front < 0 ? 1 : 0;
      const sea = [0, 1].map((i) => (1 + 0.1 * (b[i].level.sea ?? 0)) * spirit[i] * effect[i]);
      if (over && w.front === 0 && plan[1] !== 'strongDefence' && u[1].carriers > 0 && (fleet(u[1]) * sea[1] > fleet(u[0]) * sea[0] || plan[0] === 'strongDefence')) { guest = 1; count('the defender lands'); }
      const home = [0, 1].map((i) => (i === guest ? 1 : 1.2));
      const land = [0, 1].map((i) => (1 + 0.1 * (b[i].level.land ?? 0)) * spirit[i] * effect[i] * home[i]);
      const air = [0, 1].map((i) => (1 + 0.1 * (b[i].level.air ?? 0) + 0.03 * (b[i].level.semiconductors ?? 0)) * spirit[i] * effect[i] * home[i]);
      let crossing = Infinity;
      let shells = 0; // battleships of the guest that bombard the coast
      let stay = { bombers: 0, drones: 0 }; // planes of the guest that find no place on a carrier
      if (over) {
        count('sea battle');
        const s = [0, 1].map((i) => fleet(u[i]) * sea[i] * home[i]);
        if (s[0] + s[1] > 0) [0, 1].forEach((i) => {
          const sunk = (0.3 * s[1 - i]) / (s[0] + s[1]);
          const guarded = Math.min(u[i].carriers, u[i].destroyers);
          count('carrier alone', sunk > 0 && u[i].carriers > guarded);
          u[i].carriers -= Math.round(guarded * sunk + (u[i].carriers - guarded) * 2 * sunk);
          u[i].destroyers -= Math.round(u[i].destroyers * sunk); u[i].battleships -= Math.round(u[i].battleships * sunk);
        });
        const t = [0, 1].map((i) => fleet(u[i]) * sea[i] * home[i]);
        const through = t[guest] > t[1 - guest] ? 1 - t[1 - guest] / t[guest] : 0;
        const ours = u[guest];
        const seats = Math.floor(Number((8 * ours.carriers * through).toFixed(6)));
        crossing = Math.min(seats, ours.ground);
        const km = sea140.find((c) => c.id === w.a)?.coastKm[sea140.find((c) => c.id === w.a)?.seaNeighbours.indexOf(w.d) as number] as number;
        const planes = ours.bombers + ours.drones;
        if (km > 400 && planes > 0) {
          const fit = Math.min(1, seats / (ours.ground + planes));
          crossing = Math.floor(ours.ground * fit);
          stay = { bombers: ours.bombers - Math.floor(ours.bombers * fit), drones: ours.drones - Math.floor(ours.drones * fit) };
          count('planes on carriers', fit > 0); count('planes stay', fit < 1);
        }
        if (Math.abs(w.front) < 0.25) shells = ours.battleships * through;
        count('shells', shells > 0); count('coast lost', through > 0 && Math.abs(w.front) >= 0.25);
        count('landing', crossing > 0);
      }
      [0, 1].forEach((i) => {
        const home_ = i === guest ? stay : { bombers: 0, drones: 0 };
        const [fly, shoot] = [(u[i].bombers + u[i].drones - home_.bombers - home_.drones) * air[i], u[1 - i].airDefence * air[1 - i]];
        if (fly === 0 || shoot === 0) return;
        for (const k of ['bombers', 'drones'] as const) u[i][k] -= Math.round((u[i][k] - home_[k]) * 0.6 * (shoot / (shoot + fly)));
        count('shot down');
      });
      const front = [0, 1].map((i) => (over && i === guest ? Math.min(crossing, u[i].ground) : u[i].ground));
      const care = plan.map((p) => (p === 'fastAttack' ? 1.5 : p === 'strongDefence' ? 0.5 : 1));
      const bombed = [0, 1].map((i) => {
        const at_ = 1 - i === guest ? stay : { bombers: 0, drones: 0 };
        const e = { bombers: u[1 - i].bombers - at_.bombers, drones: u[1 - i].drones - at_.drones };
        const guns = 1 - i === guest ? shells * sea[1 - i] * home[1 - i] : 0;
        if (front[i] === 0 || e.bombers + e.drones + guns === 0) return 0;
        const withRockets = start[1 - i].bombers > 0 ? Math.min(1, (rockets.get(ids[1 - i]) ?? 0) / start[1 - i].bombers) : 0;
        count('missiles hit', withRockets > 0 && e.bombers > 0);
        const punch = (e.bombers + e.drones) * air[1 - i] + guns;
        const force = (e.bombers * (1 + withRockets / 2) + e.drones) * air[1 - i] * (plan[1 - i] === 'bombing' ? 1.5 : 1) + guns;
        return Math.min(front[i], Math.round(front[i] * Math.min(1, 0.5 * (force / (punch + front[i] * land[i])) * care[i])));
      });
      [0, 1].forEach((i) => { if (front[1 - i] > 0) u[i].drones -= Math.round((u[i].drones - (i === guest ? stay.drones : 0)) / 2); });
      [0, 1].forEach((i) => { front[i] -= bombed[i]; u[i].ground -= bombed[i]; });
      const push = [front[0] * land[0], front[1] * land[1]];
      const total = push[0] + push[1];
      let to = w.front;
      let winner = -1;
      if (total > 0) {
        [0, 1].forEach((i) => { u[i].ground -= Math.round(front[i] * Math.min(1, 0.3 * (push[1 - i] / total) * care[i])); });
        const way = push[0] / total - 0.5;
        if (way !== 0) {
          winner = way > 0 ? 0 : 1;
          to += 4 * way * (plan[winner] === 'fastAttack' ? 1.25 : plan[winner] === 'bombing' ? 0.5 : 1);
          if (plan[winner] === 'strongDefence') { if (winner === 0 && to > 0) to = Math.max(w.front, 0); if (winner === 1 && to < 0) to = Math.min(w.front, 0); count('held'); }
        }
      }
      if (over && guest === 0 && to < 0) to = 0;
      if (over && guest === 1 && to > 0) to = 0;
      const free = to > 0 ? 0 : 1;
      const there = over ? (free === guest ? Math.min(u[free].ground, crossing) : 0) : u[free].ground;
      const deep = Math.min(1, (there * 2000) / b[1 - free].people);
      count('cannot hold', Math.abs(to) > deep && deep < 1);
      to = Math.sign(to) * Math.min(Math.abs(to), deep);
      count('front moved', to !== w.front); count('over the border', to < 0); count('capital', Math.abs(to) === 1);
      w.front = to + 0;
      w.won = winner < 0 ? '' : ids[winner];
      count('battle');
      ids.forEach((id, i) => { const m = out.get(id) as Units; for (const k of forceKeys) m[k] -= start[i][k] - u[i][k]; });
    }
    return out;
  }

  function check(g: GameState): void {
    deadThisTurn = 0;
    for (const c of g.countries) {
      const id = c.data.id;
      const [b, m] = [before.get(id) as Before, model.get(id) as Units];
      const what = `turn ${g.turn} ${id}`;
      assert.deepEqual({ ...c.forces }, m, what);
      assert.equal(c.military, all(m), what);
      const dead = heads(b.army) - heads(m);
      assert.deepEqual([b.soldiers - military(c), b.people - people(c), b.workingAge - c.people.workingAge, b.workforce - c.workforce], [dead, dead, dead, dead], `${what} dead`);
      deadThisTurn += dead;
      count('soldiers died', dead > 0);
    }
    assert.equal(Object.keys(g.wars).length, wars.length);
    for (const w of wars) {
      const real = g.wars[`${w.a}|${w.d}`];
      near(real.front, w.front, `turn ${g.turn} ${w.a} ${w.d}`);
      assert.equal(real.winner, w.won === '' ? 0 : w.won === w.a ? 1 : 2, `turn ${g.turn} ${w.a} ${w.d}`);
      w.front = real.front;
    }
  }

  const game = playedGame(testSeed, true, 2, own);
  const g = game.state;
  g.settings = { ...g.settings, war: { ...g.settings.war, firstTurn: FIRST as 11 } };
  g.countries.forEach((c, i) => {
    index.set(c.data.id, i);
    c.system = systemKeys[i % systemKeys.length];
    if (i % 3 !== 0) {
      for (const [n, k] of (['land', 'sea', 'air', 'space', 'semiconductors'] as const).entries()) { const l = Math.floor(6 * pick(2, i, 20 + n)); if (l > 0) c.research.level[k] = l; }
      c.science = Object.values(c.research.level).reduce((n, x) => n + x, 0);
    }
  });
  for (let turn = 1; turn <= 14; turn++) {
    game.play();
    const killed = g.ledger.moves.filter((m) => m.turn === turn && m.reason === 'soldiers killed in war').reduce((n, m) => n + m.amount, 0);
    assert.equal(killed, deadThisTurn);
    if (turn % 4 === 0) for (const w of wars.slice(0, 4)) {
      const r = yearlyReport(g, turn, w.a);
      assert.deepEqual(r.wars.map((x) => [x.enemy, x.enemyLost, x.ownLost]), [[w.d, Math.max(0, w.front), Math.max(0, -w.front)]]);
      assert.ok(reportText(r).some((l) => l.startsWith(`war with ${w.d}`)));
    }
  }
  for (const k of ['war', 'war refused', 'refused', 'battle', 'sea battle', 'landing', 'missiles', 'missiles hit', 'shot down', 'adapted', 'held', 'front moved', 'over the border', 'capital', 'cannot hold', 'short of soldiers', 'new power waits', 'soldiers died', 'the defender lands', 'carrier alone', 'planes on carriers', 'planes stay', 'shells', 'coast lost']) assert.ok((seen[k] ?? 0) > 0, `${k} never happened: ${JSON.stringify(seen)}`);
  if (process.env.SHOW) console.log(JSON.stringify(seen));
});
