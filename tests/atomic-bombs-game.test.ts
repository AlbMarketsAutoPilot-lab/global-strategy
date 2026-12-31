// 14 turns with wars, cheap atomic bombs, strikes and answers (Phase 12 step 8) against a model written here. It takes its numbers from the
// countries before and after each part of the turn, not from the log. Bombs cost a fiftieth here and wars may start on turn 3. In two of three wars both
// armies stay at home, so that only the bombs change people, forces and machines and every number can be checked. Many countries have a Military alliance and
// fight in several wars at once (step 9): bombs on helpers and by them, and answers for the partner.
import { noUprisings } from './calm.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCalcLog, calcSnapshot } from '../src/game/calclog.ts';
import { reportOn, satelliteView } from '../src/game/knowledge.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import type { GameState, War } from '../src/game/state.ts';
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
  let orders = new Map<string, Record<string, number>>();
  /** All wars in which a country fights, and in them its enemies; the helper is only on the side of the attacked one. */
  const helps = (w: War): string => (w.helping === 1 ? w.helper : '');
  /** The attacker, and the ally beside it (step 9c). */
  const attackersIn = (w: War): string[] => (w.supporting === 1 ? [w.attacker, w.supporter] : [w.attacker]);
  const warsOf = (g: GameState, id: string): War[] => Object.values(g.wars).filter((w) => [...attackersIn(w), w.defender, helps(w)].includes(id));
  const rivals = (g: GameState, id: string): string[] => [...new Set(warsOf(g, id).flatMap((w) => (attackersIn(w).includes(id) ? [w.defender, helps(w)] : attackersIn(w))).filter((x) => x !== ''))];
  let expected = new Map<string, Record<string, number>>();
  /** Wars whose helper leaves this year, because the attacked country struck first, and those where it stays. */
  let leaves: string[] = [];
  let stays: string[] = [];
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
    alliances: (g) => (id) => { const c = find(g, id); return pick(g.turn, c.people.children % 1000, 11) < 0.4 ? { propose: c.landNeighbours.slice(0, 2).map((n) => ({ with: n.id, type: c.people.elderly % 4 === 0 ? 'trade' as const : 'military' as const })) } : null; },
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
        const wars = warsOf(g, id);
        if (wars.length === 0) return null;
        const [i, c] = [g.countries.findIndex((x) => x.data.id === id), find(g, id)];
        const home = (w: War): boolean => w.sinceTurn % 3 !== 0;
        if (wars.every(home)) quiet.add(id);
        let left = Math.min(c.atomicBombs, c.forces.bombers);
        const bombs: Record<string, number> = {};
        const on = rivals(g, id);
        if (pick(g.turn, i, 5) < 0.35 || wars.some((w) => w.defender === id && w.front >= 0.75)) for (const k of [8, 9]) { const n = Math.min(left, 1 + Math.floor(pick(g.turn, i, 6 + 7 * (k - 8)) * 3)); left -= n; const x = on[Math.floor(pick(g.turn, i, k) * on.length)]; if (n > 0 && (k === 8 || on.length > 1)) bombs[x] = (bombs[x] ?? 0) + n; }
        orders.set(id, bombs);
        count('two targets', Object.keys(bombs).length > 1); count('several wars', wars.length > 1);
        // Every front has its own plan; a helper only defends.
        const fronts = Object.fromEntries(wars.map((w) => (helps(w) === id || (w.supporting === 1 && w.supporter === id) ? [`${w.attacker}|${w.defender}`, {}] : [w.attacker === id ? w.defender : w.attacker, home(w) ? { plan: 'strongDefence' as const, attack: Object.fromEntries(FORCES.map((k) => [k, 0])) } : { plan: 'fastAttack' as const }])));
        return { plan: 'strongDefence', fronts, bombs };
      };
    },
    afterWarOrders: (_g, results) => { for (const r of results) assert.equal(r.refusal, ''); },
    questions: (g) => (id) => { const i = g.countries.findIndex((c) => c.data.id === id); const n = g.countries[i].landNeighbours[0]; return { ...(n !== undefined && pick(g.turn, i, 12) < 0.7 ? { ask: n.id } : {}), answer: pick(g.turn, i, 13) < 0.95 }; },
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
        return g.turn >= 3 && (pick(g.turn, i, 7) < 0.25 || Object.values(g.warQuestions).some((q) => q.asker === id && q.status === 2)) ? g.countries[i].landNeighbours[0]?.id ?? null : null;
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
      const lost = (id: string, attacked: boolean): number => Object.values(g.wars).reduce((n, w) => n + (w.defender === id ? Math.max(0, w.front) : w.attacker === id && !attacked ? Math.max(0, -w.front) : 0), 0);
      const wars = Object.values(g.wars).filter((w) => w.sinceTurn < g.turn && lost(w.attacker, false) < 1 && lost(w.defender, false) < 1);
      const foes = new Map<string, Set<string>>();
      for (const w of wars) for (const x of [w.defender, helps(w)]) if (x !== '') for (const a of attackersIn(w)) { foes.set(x, (foes.get(x) ?? new Set()).add(a)); foes.set(a, (foes.get(a) ?? new Set()).add(x)); }
      const s = new Map([...foes].map(([id, against]) => {
        const c = find(g, id);
        const old = Object.fromEntries(FORCES.map((k) => [k, Math.max(0, c.forces[k] - Math.max(0, newForces(g, id, k)))])) as Record<Force, number>;
        const need = FORCES.reduce((n, k) => n + old[k] * per[k], 0);
        const have = c.jobs.unskilled.military + c.jobs.skilled.military + c.jobs.expert.military;
        const share = need > have ? have / need : 1;
        const can = Math.max(0, Math.min(c.atomicBombs - (built.get(id) as number), Math.floor(old.bombers * share)));
        const air = 1 + g.settings.war.perLevel * (c.research.level.air ?? 0) + g.settings.war.perSemiconductorsLevel * (c.research.level.semiconductors ?? 0);
        // Its own strikes, as far as the bombs go.
        const first = new Map<string, number>();
        let left = can;
        for (const x of against) { const n = Math.min(left, orders.get(id)?.[x] ?? 0); left -= n; if (n > 0) first.set(x, n); }
        const side = { id, can, left, first, against, bombers: Math.floor(old.bombers * share) * air, shield: Math.floor(old.airDefence * share) * air * 1.2, satellites: c.milSatellites };
        return [id, side] as const;
      }));
      const now: Strike[] = [];
      for (const x of s.values()) for (const on of x.against) {
        const y = s.get(on) as typeof x;
        // Struck itself, or the one beside it was.
        const beside = wars.flatMap((w) => { const sides = [attackersIn(w), [w.defender, helps(w)].filter((id) => id !== '')]; return [sides, [sides[1], sides[0]]].flatMap(([us, them]) => (us.includes(x.id) && them.includes(on) ? us.filter((id) => id !== x.id) : [])); });
        const forPartner = !y.first.has(x.id) && beside.some((p) => y.first.has(p));
        const own_ = x.first.get(on) ?? 0;
        let sent = own_;
        if (y.first.has(x.id) || forPartner) while (sent < Math.min(answers.get(x.id) ?? 0, x.can) && x.left > 0) { sent++; x.left--; }
        if (sent === 0) continue;
        const shot = y.shield === 0 ? 0 : 0.1 * (y.shield / (y.shield + x.bombers));
        const arrived = Math.round(sent * (1 - shot) * (1 - 0.05 * Math.min(5, y.satellites)));
        const survival = own_ > 0 && lost(x.id, true) >= 0.75 && lost(x.id, true) < 1 && Object.values(g.wars).some((w) => attackersIn(w).includes(on) && w.defender === x.id);
        now.push({ by: x.id, on, turn: g.turn, sent, arrived, first: own_ > 0, survival });
        const mine = expected.get(x.id) as Record<string, number>;
        mine.atomicBombs -= sent;
        mine.bombers -= Math.round(sent * shot);
        const beside_ = (id: string, d: string): boolean => wars.some((w) => attackersIn(w)[1] === id && [w.defender, helps(w)].includes(d));
        count('an attacking ally is struck', beside_(on, x.id)); count('an attacking ally strikes first', own_ > 0 && beside_(x.id, on)); count('the last stand strikes the attacking ally', survival && beside_(on, x.id));
        const isHelper = (id: string, a: string): boolean => wars.some((w) => helps(w) === id && w.attacker === a) && !wars.some((w) => w.defender === id && w.attacker === a);
        count('strike', own_ > 0); count('answer', own_ === 0); count('both at once', own_ > 0 && y.first.has(x.id)); count('last stand', survival);
        count('answer for the partner', own_ === 0 && forPartner); count('a helper is struck', isHelper(on, x.id)); count('a helper strikes first', own_ > 0 && isHelper(x.id, on));
        count('waits, just built', (built.get(x.id) as number) > 0);
      }
      strikes.push(...now);
      for (const x of s.keys()) {
        const hits = now.filter((k) => k.on === x && k.arrived > 0);
        const e = expected.get(x) as Record<string, number>;
        for (const { arrived: n } of hits) {
          for (const k of FORCES) e[k] = Math.round(e[k] * power(n, 0.3));
          for (const k of ['children', 'elderly']) e[k] = Math.round(e[k] * power(n, 0.03));
          for (const k of ['infrastructure', 'industry']) e[k] = Math.round(e[k] * power(n, 0.3));
          e.services = Math.round(e.services * power(n, 0.1));
          count(`${Math.min(3, n)} bombs`);
        }
        count('struck by two', hits.length > 1);
      }
      leaves = wars.filter((w) => helps(w) !== '' && now.some((k) => k.by === w.defender && k.first && !k.survival)).map((w) => `${w.attacker}|${w.defender}`);
      stays = wars.filter((w) => helps(w) !== '' && !leaves.includes(`${w.attacker}|${w.defender}`)).map((w) => `${w.attacker}|${w.defender}`);
      return () => null;
    },
    agreements: (g) => {
      for (const w of Object.values(g.wars)) if (w.supporter !== '') { assert.equal(w.supporting === 1 || g.conquered[w.supporter] !== undefined, true, 'it stays to the end'); count('an attacking ally stays', strikes.some((k) => k.turn === g.turn && k.by === w.attacker && k.first)); }
      for (const k of leaves) { assert.ok(g.wars[k] === undefined || g.wars[k].helping === 0, `the helper leaves ${k}`); count('a helper leaves'); }
      for (const k of stays) if (g.wars[k] !== undefined && !g.calcLog.entries.some((e) => e.turn === g.turn && e.rule === 'armyGivesUp')) { assert.equal(g.wars[k].helping, 1, k); count('a helper stays'); }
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
  const game = playedGame(testSeed, true, 2, own, { settings: noUprisings });
  const g = game.state;
  const s = structuredClone(g.settings) as unknown as Record<string, any>;
  s.war.firstTurn = 3; s.war.attackersAtOnce = 9; // so that some countries have several enemies to strike
  Object.assign(s.alliances, { startRelation: 5, endRelation: -100 });
  s.atomicBombs = { ...s.atomicBombs, price: PRICE, materials: { uraniumTu: URANIUM }, needsLevel: { air: 8, space: 8 }, sanctionTurns: 4 }; // short, so that trade starts again in this game
  g.settings = s as unknown as GameState['settings'];
  for (const [i, c] of g.countries.entries()) if (i % 4 > 0) Object.assign(c.research.level, { air: 8 + (i % 3), space: 8 }); else c.research.level.air = 9;
  for (const [i, c] of g.countries.entries()) if (i % 6 === 1) c.milSatellites = 1 + (i % 7);
  for (let t = 1; t <= 14; t++) {
    // Some countries with bombs have only their capital left.
    if (t > 8) for (const w of Object.values(g.wars).filter((x) => find(g, x.defender).atomicBombs > 0).slice(0, 2)) w.front = 0.8;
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
  const list = (all: readonly unknown[][]): string[] => all.map((x) => JSON.stringify(x)).sort();
  assert.deepEqual(list(Object.values(g.bombings).map((x) => [x.by, x.target, x.turn, x.launched, x.arrived, !x.answer, x.survival])), list(strikes.map((k) => [k.by, k.on, k.turn, k.sent, k.arrived, k.first, k.survival])));
  if (process.env.SHOW) console.log(JSON.stringify(seen));
  for (const k of ['built', 'refused', 'strike', 'answer', 'both at once', 'waits, just built', '1 bombs', '2 bombs', '3 bombs', 'battle after bombs', 'alliance ends', 'hungry world', 'less happiness', 'worse relation', 'spies see a start', 'seen from space', 'uranium ban', 'uranium sold', 'trades again', 'last stand', 'two targets', 'several wars', 'answer for the partner', 'a helper is struck', 'a helper strikes first', 'struck by two', 'a helper leaves', 'a helper stays', 'an attacking ally is struck', 'an attacking ally strikes first', 'an attacking ally stays']) assert.ok((seen[k] ?? 0) > 0, `the game must have this: ${k}`);
});
