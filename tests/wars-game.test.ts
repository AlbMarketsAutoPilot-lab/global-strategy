// 17 turns with random wars, armies, sciences, plans, missiles, spies (Phase 12 step 3), offers of peace, tributes, bombed economies and what
// a war costs at home (step 4) against a model written here. It takes its
// numbers from the countries (the army after the upkeep, what they hold before and after the battles), not from the log.
// Wars may start on turn 3 here and a peace lasts 4 turns, so that a short game has many of both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/game/state.ts';
import { forceKeys, systemKeys, type CountryState, type ForceKey } from '../src/game/world-turn1.ts';
import { calculate, inflationReason, inflationRule } from '../src/game/calclog.ts';
import { tradeInTurn } from '../src/game/diplomacy.ts';
import { basePrices } from '../src/game/prices.ts';
import { capitalKeys, resourceKeys } from '../src/game/world-turn1.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { sea140 } from '../src/maps/sea140.ts';
import type { WarOrder } from '../src/game/wars.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

type Units = Record<ForceKey, number>;
interface Before { army: Units; soldiers: number; people: number; workingAge: number; workforce: number; happiness: number; level: Record<string, number>; economy: Record<string, number> }
interface War { a: string; d: string; since: number; front: number; won: string; offer: { by: string; payer: string | null } | null; over: boolean; payer?: string | null }
interface Peace { from: string; to: string; tribute: boolean; left: number; missed: number }

const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299721) % 10007) / 10007;
const military = (c: CountryState): number => c.jobs.unskilled.military + c.jobs.skilled.military + c.jobs.expert.military;
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const heads = (f: Units): number => 10 * f.ground + 3 * (f.bombers + f.drones + f.airDefence + f.destroyers) + 6 * (f.battleships + f.carriers);
const all = (f: Units): number => f.ground + f.bombers + f.drones + f.airDefence + f.destroyers + f.battleships + f.carriers;
const fleet = (f: Units): number => f.destroyers + f.battleships + f.carriers / 4;
const PLANS = ['fastAttack', 'bombing', 'strongDefence'] as const;
const WINS: Record<string, string> = { fastAttack: 'bombing', bombing: 'strongDefence', strongDefence: 'fastAttack' };
const near = (x: number, y: number, what: string): void => assert.ok(Math.abs(x - y) <= 1e-9, `${what}: ${x}, expected ${y}`);
const FIRST = 3;
const YEARS_OF_PEACE = 4;
/** Shares of the countries that offer peace in a turn, and with tribute. */
const [OFFERS, TRIBUTE] = [0.2, 0.12];
/** Machines, mines and infrastructure, by name. */
const economyOf = (c: CountryState): Record<string, number> => ({ infrastructure: c.infrastructure, ...c.capital, ...Object.fromEntries(resourceKeys.map((r) => [`mine ${r}`, c.extractionCapacity[r]])) });

test('17 turns of random wars follow a model written here', () => {
  const seen: Record<string, number> = {};
  function count(k: string, when = true): void { if (when) seen[k] = (seen[k] ?? 0) + 1; }
  const nation = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
  const wars: War[] = [];
  const at = (id: string): War | undefined => wars.find((w) => w.a === id || w.d === id);
  const index = new Map<string, number>();
  let oldArmy = new Map<string, Units>();
  let purse = new Map<string, number>();
  let orders = new Map<string, WarOrder>();
  let valid = new Map<string, WarOrder>();
  let rockets = new Map<string, number>();
  let deadThisTurn = 0;
  const peaces: Peace[] = [];
  const peaceOf = (x: string, y: string): Peace | undefined => peaces.find((p) => (p.from === x && p.to === y) || (p.from === y && p.to === x));
  const wavesOf = (id: string): number => { const w = at(id); return w === undefined ? 0 : Math.floor(4 * Math.max(0, w.a === id ? -w.front : w.front) + 1e-9); };
  const endWar = (w: War, payer: string | null): void => {
    wars.splice(wars.indexOf(w), 1);
    peaces.push({ from: payer ?? w.a, to: payer === w.a || payer === null ? w.d : w.a, tribute: payer !== null, left: YEARS_OF_PEACE, missed: 0 });
    count('peace with tribute', payer !== null); count('peace without tribute', payer === null);
  };
  /** Step 6: who has the land of each conquered country now, and all parts of a country. */
  const taken = new Map<string, string>();
  const parts = (id: string): string[] => [id, ...[...taken].filter(([, by]) => by === id).map(([x]) => x)];
  /** At the end of the turn: a fallen capital makes one country of two, without a peace. */
  const conquests = (g: GameState): void => {
    for (const w of wars.filter((x) => Math.abs(x.front) === 1)) {
      const [winner, loser] = w.front > 0 ? [w.a, w.d] : [w.d, w.a];
      count('conquest'); count('the attacker is conquered', loser === w.a); count('a conqueror is conquered', parts(loser).length > 1); count('a second conquest', parts(winner).length > 1);
      for (const x of parts(loser)) taken.set(x, winner);
      wars.splice(wars.indexOf(w), 1);
      for (const p of peaces.filter((x) => x.from === loser || x.to === loser)) { peaces.splice(peaces.indexOf(p), 1); count('a peace ends with the country'); }
    }
    assert.deepEqual(Object.fromEntries(Object.entries(g.conquered).map(([id, x]) => [id, x.by])), Object.fromEntries(taken));
    assert.equal(g.countries.length, 140 - taken.size);
    for (const c of g.countries) {
      assert.equal(taken.has(c.data.id), false);
      for (const n of [...c.landNeighbours, ...c.seaNeighbours]) assert.ok(n.id !== c.data.id && !taken.has(n.id), `${c.data.id} has the neighbour ${n.id}`);
    }
    assert.equal(Object.keys(g.wars).length, wars.length);
    assert.equal(Object.keys(g.peaces).length, peaces.length);
  };
  const years = new Map<string, number>(); // of war weariness
  let drawn = new Map<string, number>();
  const raids = new Map<string, number>(); // share of the economy bombed this turn
  let closed = new Map<string, number>(); // share of the output that stands still this turn
  let due: { from: string; to: string; paid: number }[] = [];
  let money = new Map<string, number>();

  const own: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    afterPayments: (g) => {
      // Many payers lose their money, all or nearly all of it; then every tribute in the order in which the wars ended.
      due = [];
      for (const [n, p] of peaces.entries()) {
        const c = nation(g, p.from);
        if (!p.tribute || c.money === 0 || pick(g.turn, n, 30) > 0.7) continue;
        const lost = c.money - (pick(g.turn, n, 31) < 0.5 ? 0 : Math.floor(c.nationalIncome * (pick(g.turn, n, 33) < 0.5 ? 0.05 : 0.15)));
        if (lost > 0) calculate(g, { rule: inflationRule, section: 'test', subject: p.from, inputs: {}, result: {}, moves: [{ from: `${p.from}.money`, to: 'outside.economy.money', amount: lost, reason: inflationReason }] });
      }
      money = new Map(g.countries.map((c) => [c.data.id, c.money]));
      for (const p of [...peaces]) {
        if (p.tribute) {
          const c = nation(g, p.from);
          const asked = Math.floor(Number((c.nationalIncome / 10).toFixed(4)));
          const paid = Math.min(asked, money.get(p.from) as number);
          money.set(p.from, (money.get(p.from) as number) - paid);
          due.push({ from: p.from, to: p.to, paid });
          count('tribute paid', paid === asked); count('tribute missed', paid < asked); count('part of a tribute', paid > 0 && paid < asked);
          if (paid === asked) { p.left--; p.missed = 0; } else p.missed++;
          count('peace broken', p.missed === 3);
        } else p.left--;
        if (p.left === 0 || p.missed === 3) { peaces.splice(peaces.indexOf(p), 1); count('peace over'); }
      }
    },
    peace: (g) => {
      provision(g);
      // What each country does about peace; in some wars both sides offer it, and countries without orders are asked for tribute.
      drawn = new Map(g.countries.map((c) => [c.data.id, pick(g.turn, index.get(c.data.id) as number, 32)]));
      for (const w of wars) {
        const [i, j] = [index.get(w.a) as number, index.get(w.d) as number];
        if (pick(g.turn, i, 40) < 0.12) { drawn.set(w.a, OFFERS * pick(g.turn, i, 41)); drawn.set(w.d, OFFERS * pick(g.turn, j, 42)); }
        if (w.front !== 0) { if (i % 7 === 3) drawn.set(w.d, 0); if (j % 7 === 3) drawn.set(w.a, 0); }
      }
      return (id) => {
      const i = index.get(id) as number;
      if (i % 7 === 3) return null;
      const w = at(id);
      const other = w === undefined ? g.countries[(i + 1) % g.countries.length].data.id : w.a === id ? w.d : w.a;
      const x = drawn.get(id) as number;
      return x < OFFERS ? { offer: [{ to: other, tribute: x < TRIBUTE }] } : x < 0.40 ? { accept: [other] } : x < 0.45 ? { refuse: [other] } : {};
      };
    },
    afterPeace: (g, results) => {
      const robot = (id: string): boolean => (index.get(id) as number) % 7 === 3;
      const rivalOf = (w: War, id: string): string => (w.a === id ? w.d : w.a);
      const does = (id: string): string => { const x = drawn.get(id) as number; return robot(id) || x >= 0.45 ? '' : x < OFFERS ? 'offer' : x < 0.40 ? 'accept' : 'refuse'; };
      const expected: string[] = []; // "<country> <what> <done>"
      // The computer's yes or no: `held` = waves the one who is asked holds, or has lost when below 0.
      const robotSays = (w: War, id: string): boolean => {
        const held = Math.sign(w.front) * Math.floor(4 * Math.abs(w.front) + 1e-9) * (w.a === id ? 1 : -1);
        return w.offer?.payer === id ? held <= -2 : w.offer?.payer != null || held < 2 || (years.get(id) as number) >= 5;
      };
      const settle = (w: War, id: string, yes: boolean, how: string): void => {
        expected.push(`${id} ${yes ? 'accept' : 'refuse'} true`);
        count(`${how}: ${yes ? 'yes' : 'no'}`); count(`${how}, tribute asked: ${yes ? 'yes' : 'no'}`, w.offer?.payer === id);
        if (yes) endWar(w, w.offer?.payer ?? null); else w.offer = null;
      };
      // 1. Answers. Those that fit no offer are refused; who does not answer says no.
      for (const what of ['refuse', 'accept']) for (const c of g.countries) if (does(c.data.id) === what) {
        const w = at(c.data.id);
        if (w?.offer != null && w.offer.by !== c.data.id) settle(w, c.data.id, what === 'accept', 'answer');
        else { expected.push(`${c.data.id} ${what} false`); count('peace order refused'); }
      }
      for (const w of [...wars]) if (w.offer !== null) { const id = rivalOf(w, w.offer.by); if (robot(id)) settle(w, id, robotSays(w, id), 'robot'); else settle(w, id, false, 'no answer'); }
      // 2. New proposals, those of attacked countries first; one a year in each war.
      const attacked = new Set(wars.map((w) => w.d));
      for (const first of [true, false]) for (const c of g.countries) {
        const id = c.data.id;
        if (attacked.has(id) !== first || does(id) !== 'offer') continue;
        const w = at(id);
        expected.push(`${id} offer ${w !== undefined && w.offer === null}`);
        if (w === undefined || w.offer !== null) { count('peace order refused'); count('both proposed', w !== undefined); continue; }
        const other = rivalOf(w, id);
        const abroad = (w.front > 0 ? w.a : w.front < 0 ? w.d : '') === id;
        w.offer = { by: id, payer: (drawn.get(id) as number) >= TRIBUTE ? null : abroad ? other : id };
        count('proposal'); count('asked for tribute', w.offer.payer === other);
        if (robot(other)) settle(w, other, robotSays(w, other), 'robot');
      }
      assert.deepEqual(results.map((r) => `${r.countryId} ${r.what} ${r.refusal === ''}`), expected, `peace in turn ${g.turn}`);
      assert.deepEqual(Object.keys(g.wars).sort(), wars.map((w) => `${w.a}|${w.d}`).sort(), `turn ${g.turn}`);
    },
    defence: (g) => (id) => (g.turn === 1 && (index.get(id) as number) % 5 !== 0 ? 0.1 + 0.3 * pick(1, index.get(id) as number, 1) : null),
    forces: (g) => (id) => {
      const i = index.get(id) as number;
      if (g.turn !== 1) return null;
      const w = { ground: 5, bombers: 3 * pick(1, i, 3), drones: 3 * pick(1, i, 4), airDefence: 3 * pick(1, i, 5) };
      return nation(g, id).data.coastal ? { ...w, destroyers: 3 * pick(1, i, 6), battleships: 2 * pick(1, i, 15), carriers: 3 * pick(1, i, 16) } : w;
    },
    spying: (g) => (id) => { const w = at(id); return w !== undefined && pick(g.turn, index.get(id) as number, 7) < 0.5 ? { [w.a === id ? w.d : w.a]: 1 } : null; },
    afterForces: (g) => {
      const inTurn = g.ledger.moves.filter((m) => m.turn === g.turn && m.reason === 'tribute');
      assert.deepEqual(inTurn.map((m) => `${m.from} ${m.to} ${m.amount}`).sort(), due.filter((x) => x.paid > 0).map((x) => `${x.from}.money ${x.to}.money ${x.paid}`).sort(), `tributes of turn ${g.turn}`);
      closed = new Map(g.countries.map((c) => [c.data.id, 1 - (1 - (c.revolt === 0 ? 0 : Math.max(0, -c.happiness) / 200)) * (1 - 0.1 * wavesOf(c.data.id))]));
      oldArmy = new Map(g.countries.map((c) => [c.data.id, { ...c.forces }]));
      purse = new Map(g.countries.map((c) => [c.data.id, c.budget.defence]));
      hungry = new Map(g.countries.map((c) => [c.data.id, c.food.shortage]));
    },
    war: (g) => {
      orders = new Map();
      g.countries.forEach((c) => {
        const i = index.get(c.data.id) as number;
        if (i % 7 === 3 || (at(c.data.id) === undefined && pick(g.turn, i, 8) < 0.95)) return;
        const w = at(c.data.id);
        const leaves = w !== undefined && w.front !== 0 && (w.front > 0) === (w.a === c.data.id) && pick(g.turn, i, 59) < 0.25; // everybody goes home
        orders.set(c.data.id, leaves ? { plan: PLANS[i % 3 === 1 ? 0 : 2], attack: Object.fromEntries(forceKeys.map((k) => [k, 0])) } : { ...(pick(g.turn, i, 50) < 0.5 ? { attack: Object.fromEntries(forceKeys.filter((_, n) => pick(g.turn, i, 51 + n) < 0.6).map((k, n) => [k, pick(g.turn, i, 60) < 0.3 ? 0 : Math.round(4 * pick(g.turn, i, 61 + n)) / 4])) } : {}), plan: PLANS[Math.floor(3 * pick(g.turn, i, 9))], missiles: (c.research.level.space ?? 0) >= 2 && pick(g.turn, i, 11) < 0.7 });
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
      const c = nation(g, id);
      if (i % 7 === 3 || pick(g.turn, i, 12) > 0.35) return null;
      const near_ = [...c.landNeighbours, ...c.seaNeighbours];
      return near_.length > 0 ? near_[Math.floor(near_.length * pick(g.turn, i, 13))].id : null;
    },
    afterDeclare: (g, results) => {
      for (const r of results) {
        const c = nation(g, r.countryId);
        const calm = c.system === 'marketDemocracy' || c.system === 'socialDemocracy';
        const worn = 1 + 0.002 * c.happiness - tiring(r.countryId) < 0.5;
        const fine = g.turn >= FIRST && !(calm && c.happiness <= 0) && at(r.countryId) === undefined && at(r.target) === undefined && !worn && peaceOf(r.countryId, r.target) === undefined;
        count('peace stops a war', r.refusal.includes('peace')); count('too tired for war', worn);
        assert.equal(r.refusal === '', fine, `${r.countryId} ${r.target}: ${r.refusal}`);
        count('war refused', !fine); count('unhappy democracy', r.refusal.includes('democracy'));
        if (fine) { wars.push({ a: r.countryId, d: r.target, since: g.turn, front: 0, won: '', offer: null, over: false }); count('war'); }
      }
    },
    afterSpyActions: (g) => {
      // In some countries a third of the soldiers go home before the battle.
      for (const w of wars) for (const id of [w.a, w.d]) {
        const c = nation(g, id);
        const n = Math.floor(c.jobs.unskilled.military / 3);
        if (n > 0 && pick(g.turn, index.get(id) as number, 14) < 0.2) calculate(g, { rule: 'test', section: '48', subject: id, inputs: {}, result: {}, moves: [{ from: `${id}.workers.unskilled.military`, to: `${id}.workers.unskilled.services`, amount: n }] });
      }
      model = predict(g);
    },
    agreements: (g) => { check(g); return () => null; },
  };

  let hungry = new Map<string, number>(); // the share of its food a country missed last year
  let supply = new Map<string, number>(); // the share of its food and oil each attacking army has
  let before = new Map<string, Before>();
  let model = new Map<string, Units>(); // what each army must be after the battles

  /** After stage 4: what every army on the attack ate and burned, against its soldiers at that moment. */
  function provision(g: GameState): void {
    supply = new Map();
    for (const c of g.countries) {
      const id = c.data.id;
      const w = wars.find((x) => x.since < g.turn && (x.a === id || x.d === id));
      const meal = g.calcLog.entries.find((e) => e.turn === g.turn && e.rule === 'homeFood' && e.subject === id);
      const burned = g.ledger.moves.filter((m) => m.turn === g.turn && m.reason === 'supplies of the attack' && m.from === `${id}.stocks.oilKbd`).reduce((n, m) => n + m.amount, 0);
      const extra = c.food.needed - (meal?.inputs.people as number);
      const goes = w !== undefined && (w.front === 0 ? (valid.get(id)?.plan ?? 'strongDefence') !== 'strongDefence' : (w.front > 0) === (w.a === id));
      let soldiers = 0;
      let far = 1;
      if (w !== undefined && goes) {
        // The soldiers of stage 4: those of now without the moves since the meal.
        let there = military(c);
        for (const m of g.ledger.moves) if (m.turn === g.turn && (m.calcId as number) > (meal?.id as number)) there += (m.from.startsWith(`${id}.`) && m.from.endsWith('.military') ? m.amount : 0) - (m.to.startsWith(`${id}.`) && m.to.endsWith('.military') ? m.amount : 0);
        const army = oldArmy.get(id) as Units;
        const cut = Math.min(1, there / heads(army));
        const other = w.a === id ? w.d : w.a;
        const over = !c.landNeighbours.some((n) => n.id === other);
        const sent = Object.fromEntries(forceKeys.map((k) => [k, !over && ['destroyers', 'battleships', 'carriers'].includes(k) ? 0 : Math.floor(Math.floor(cut < 1 ? (army[k] * there) / heads(army) : army[k]) * (valid.get(id)?.attack?.[k] ?? 1))])) as Units;
        soldiers = heads(sent); if (over) far = 2;
        count('supplies across the sea', over && soldiers > 0);
      }
      assert.equal(extra, soldiers * far, `${id} food in turn ${g.turn}`);
      assert.ok(burned <= soldiers * far * 5, `${id} oil`);
      if (soldiers === 0) continue;
      const oil = c.stocks.oilKbd > 0 ? 1 : burned / (soldiers * far * 5);
      if (c.stocks.oilKbd > 0) assert.equal(burned, soldiers * far * 5, `${id} oil in turn ${g.turn}`);
      supply.set(id, Math.min(oil, 1 - (hungry.get(id) as number)));
      count('no oil at all', oil === 0); count('some oil', oil > 0 && oil < 1);
    }
  }
  /** Morale lost to the years of war. */
  const tiring = (id: string): number => {
    const n = years.get(id) as number;
    const system = nation(game.state, id).system as string;
    return (n <= 4 ? 0.02 * n : 0.08 + 0.15 * (n - 4)) * ({ marketDemocracy: 1.5, socialDemocracy: 1.5, singlePartyState: 0.75, militaryRule: 0.5 }[system] ?? 1);
  };
  /** An army whose mood is below one half gives up; the worse one of two, the one on foreign land if they are equal. */
  function surrender(w: War, mood: number[], guest: number): void {
    count(`equal moods ${guest}`, mood[0] === mood[1]);
    const holder = w.front > 0 ? 0 : w.front < 0 ? 1 : -1;
    const who = mood[0] < mood[1] || (mood[0] === mood[1] && holder !== 1) ? 0 : 1;
    if (mood[who] >= 0.5) return;
    w.over = true;
    w.payer = holder === who ? null : who === 0 ? w.a : w.d;
    count('gives up', holder !== who); count('goes home', holder === who); count('both would give up', mood[1 - who] < 0.5);
  }

  function predict(g: GameState): Map<string, Units> {
    before = new Map(g.countries.map((c) => [c.data.id, { army: { ...c.forces }, soldiers: military(c), people: people(c), workingAge: c.people.workingAge, workforce: c.workforce, happiness: c.happiness, level: { ...c.research.level }, economy: economyOf(c) }]));
    raids.clear();
    const busy = new Set(wars.flatMap((w) => [w.a, w.d]));
    for (const [id, n] of years) if (n > 0 && !busy.has(id)) { years.set(id, Math.max(0, n - 0.5)); count('weariness fades'); }
    const prices = basePrices(g);
    const out = new Map([...before].map(([id, b]) => [id, { ...b.army }]));
    for (const w of wars) {
      if (w.since === g.turn) continue;
      const ids = [w.a, w.d];
      const b = ids.map((id) => before.get(id) as Before);
      const get = (id: string): CountryState => nation(g, id);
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
        return valid.get(id)?.plan ?? 'strongDefence';
      });
      const over = !get(w.a).landNeighbours.some((n) => n.id === w.d);
      const effect = [0, 1].map((i) => (WINS[plan[i]] === plan[1 - i] ? 1.25 : WINS[plan[1 - i]] === plan[i] ? 0.8 : 1));
      const ships = ['destroyers', 'battleships', 'carriers'];
      // What each side would send; nobody attacks from the border with a strong defence.
      const party = ids.map((id, i) => Object.fromEntries(forceKeys.map((k) => [k, !over && ships.includes(k) ? 0 : Math.floor(u[i][k] * (valid.get(id)?.attack?.[k] ?? 1))])) as Units);
      const wants = [0, 1].map((i) => plan[i] !== 'strongDefence' && all(party[i]) > 0);
      const mood = [0, 0];
      const spiritIf = (goes: number): number[] => ids.map((id, i) => {
        const l = b[i].level;
        const less = i === goes || goes === 2 ? 0.4 * (1 - (supply.get(id) ?? 1)) : 0;
        mood[i] = 1 + 0.002 * b[i].happiness + (w.won === id ? 0.1 : 0) - tiring(id) - less;
        return Math.max(0.1, mood[i] + Math.min(0.6, 0.03 * ((l.land ?? 0) + (l.sea ?? 0) + (l.air ?? 0) + (l.space ?? 0))));
      });
      let guest = w.front > 0 ? 0 : w.front < 0 ? 1 : -1;
      if (guest < 0) {
        const lands = wants[1] && (!over || party[1].carriers > 0);
        if (wants[0] && !(over && lands)) guest = 0;
        else if (!wants[0] && lands) guest = 1;
        else if (wants[0]) {
          const m = spiritIf(2);
          const f = [0, 1].map((i) => fleet(party[i]) * (1 + 0.1 * (b[i].level.sea ?? 0)) * m[i] * effect[i]);
          guest = f[1] > f[0] ? 1 : 0;
        }
        count('the defender lands', over && guest === 1); count('the defender attacks', !over && guest === 1);
      }
      const old = w.front;
      if (guest < 0) {
        count('quiet year'); w.won = '';
        years.set(w.a, Math.min(15, (years.get(w.a) as number) + 1));
        spiritIf(-1); surrender(w, mood, -1);
        continue;
      }
      const spirit = spiritIf(guest);
      const waiting = u[guest].ground - party[guest].ground;
      const mayGo = [0, 1].map((i) => (i === guest || wants[i] ? party[i].ground : 0));
      count('part of the army', all(party[guest]) < all(u[guest])); count('withdrawal', all(party[guest]) === 0); count('short of supplies', (supply.get(ids[guest]) ?? 1) < 1);
      Object.assign(u[guest], party[guest]);
      Object.assign(start[guest], party[guest]);
      const sea = [0, 1].map((i) => (1 + 0.1 * (b[i].level.sea ?? 0)) * spirit[i] * effect[i]);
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
        const km = Math.min(...parts(w.a).flatMap((x) => { const from = sea140.find((c) => c.id === x) as (typeof sea140)[number]; return from.seaNeighbours.flatMap((y, n) => (parts(w.d).includes(y) ? [from.coastKm[n]] : [])); }));
        count('a coast of a region', parts(w.a).length + parts(w.d).length > 2);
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
        const armed = start[i].bombers > 0 ? Math.min(1, (rockets.get(ids[i]) ?? 0) / start[i].bombers) : 0;
        count('missile bombers shot at', armed > 0);
        for (const k of ['bombers', 'drones'] as const) u[i][k] -= Math.round((u[i][k] - home_[k]) * (k === 'drones' ? 0.8 : 0.4 - 0.2 * armed) * (shoot / (shoot + fly)));
        count('shot down');
      });
      const front = [0, 1].map((i) => (over && i === guest ? Math.min(crossing, u[i].ground) : u[i].ground));
      [0, 1].forEach((i) => {
        if (plan[i] !== 'bombing') return;
        const mine = u[i].bombers - (i === guest ? stay.bombers : 0);
        const withRockets = start[i].bombers > 0 ? Math.min(1, (rockets.get(ids[i]) ?? 0) / start[i].bombers) : 0;
        let worth = 0;
        for (const [k, n] of Object.entries(b[1 - i].economy)) worth += k.startsWith('mine ') ? n * 3 * ((prices as Record<string, number>)[k.slice(5)] ?? 0) : n;
        const share = (mine * (1 + withRockets / 2) * air[i] * 100_000) / worth;
        if (mine > 0) raids.set(ids[1 - i], Math.min(0.1, share));
        count('economy bombed', mine > 0); count('bombed to the limit', share > 0.1);
      });
      const care = plan.map((p) => (p === 'fastAttack' ? 1.25 : p === 'strongDefence' ? 0.5 : 1));
      const bombed = [0, 1].map((i) => {
        const at_ = 1 - i === guest ? stay : { bombers: 0, drones: 0 };
        const e = { bombers: u[1 - i].bombers - at_.bombers, drones: u[1 - i].drones - at_.drones };
        const guns = 1 - i === guest ? shells * sea[1 - i] * home[1 - i] : 0;
        if (front[i] === 0 || e.bombers + e.drones + guns === 0) return 0;
        const withRockets = start[1 - i].bombers > 0 ? Math.min(1, (rockets.get(ids[1 - i]) ?? 0) / start[1 - i].bombers) : 0;
        count('missiles hit', withRockets > 0 && e.bombers > 0);
        const punch = (e.bombers + e.drones) * air[1 - i] + guns;
        const force = (e.bombers * (1 + withRockets / 2) + e.drones) * air[1 - i] + guns;
        return Math.min(front[i], Math.round(front[i] * Math.min(1, 0.7 * (force / (punch + front[i] * land[i])) * care[i])));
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
      // Nobody passes the border from foreign land in one year, nor while a part of the other army waits at home.
      if (over || old !== 0 || waiting > 0) to = guest === 0 ? Math.max(0, to) : Math.min(0, to);
      count('stopped at the border', !over && old !== 0 && to === 0); count('home army stops them', !over && old === 0 && waiting > 0 && to === 0);
      const free = to > 0 ? 0 : 1;
      const there = over ? (free === guest ? Math.min(u[free].ground, crossing) : 0) : Math.min(u[free].ground, mayGo[free]);
      const deep = Math.min(1, (there * 2000) / b[1 - free].people);
      count('cannot hold', Math.abs(to) > deep && deep < 1);
      to = Math.sign(to) * Math.min(Math.abs(to), deep);
      count('front moved', to !== w.front); count('over the border', to < 0); count('capital', Math.abs(to) === 1);
      w.front = to + 0;
      w.won = winner < 0 ? '' : ids[winner];
      w.over = Math.abs(to) === 1;
      const tired = to < 0 ? w.d : w.a;
      years.set(tired, Math.min(15, (years.get(tired) as number) + 1));
      count('the defender is tired', to < 0);
      count('battle');
      if (!w.over) { spiritIf(guest); surrender(w, mood, guest); }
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
      const [then, now, raid] = [b.economy, economyOf(c), raids.get(id) ?? 0];
      for (const k of Object.keys(then)) assert.ok(Math.abs(then[k] - now[k] - then[k] * raid) <= 0.5 + 1e-9 * then[k], `${what} ${k}: ${then[k]} → ${now[k]}, bombed ${raid}`);
      assert.equal(c.warYears, years.get(id), `${what} years of weariness`);
      near(c.strike, closed.get(id) as number, `${what} stands still`);
      count('output lost', wavesOf(id) > 0 && c.strike > 0);
      count('soldiers died', dead > 0);
    }
    for (const w of wars.filter((x) => x.over && x.payer !== undefined)) endWar(w, w.payer as string | null); // a fallen capital waits for the end of the turn
    assert.equal(Object.keys(g.wars).length, wars.length);
    for (const c of g.countries) assert.equal(c.warPlan > 0 && at(c.data.id) === undefined, false, `${c.data.id} has a plan in peace`);
    assert.deepEqual(Object.values(g.peaces).map((p) => [p.first, p.second, p.tribute === 1, p.left, p.missed]), peaces.map((p) => [p.from, p.to, p.tribute, p.left, p.missed]), `peaces of turn ${g.turn}`);
    for (const w of wars) {
      const real = g.wars[`${w.a}|${w.d}`];
      near(real.front, w.front, `turn ${g.turn} ${w.a} ${w.d}`);
      assert.equal(real.winner, w.won === '' ? 0 : w.won === w.a ? 1 : 2, `turn ${g.turn} ${w.a} ${w.d}`);
      w.front = real.front;
    }
  }

  const game = playedGame(testSeed, true, 2, own);
  const g = game.state;
  g.settings = { ...g.settings, war: { ...g.settings.war, firstTurn: FIRST as 11, peace: { ...g.settings.war.peace, turns: YEARS_OF_PEACE as 10 } } };
  g.countries.forEach((c, i) => {
    index.set(c.data.id, i);
    c.system = systemKeys[i % systemKeys.length];
    c.warYears = i % 4 === 1 ? 15 : i % 4 === 2 ? 7 : 0; // so that a short game reaches the steep part and the limit
    years.set(c.data.id, c.warYears);
    if (i % 3 !== 0) {
      for (const [n, k] of (['land', 'sea', 'air', 'space', 'semiconductors'] as const).entries()) { const l = Math.floor(6 * pick(2, i, 20 + n)); if (l > 0) c.research.level[k] = l; }
      c.science = Object.values(c.research.level).reduce((n, x) => n + x, 0);
    }
  });
  for (let turn = 1; turn <= 17; turn++) {
    game.play();
    const killed = g.ledger.moves.filter((m) => m.turn === turn && m.reason === 'soldiers killed in war').reduce((n, m) => n + m.amount, 0);
    assert.equal(killed, deadThisTurn);
    const trade = tradeInTurn(g, turn);
    for (const w of wars) { assert.equal(trade.get([w.a, w.d].sort().join('|')), undefined, `${w.a} and ${w.d} traded in turn ${turn}`); count('traded the turn before', tradeInTurn(g, turn - 1).has([w.a, w.d].sort().join('|'))); }
    const mood = new Map(g.calcLog.entries.filter((e) => e.turn === turn && e.rule === 'happiness').map((e) => [e.subject, e.inputs.security]));
    const moods = new Map(g.calcLog.entries.filter((e) => e.turn === turn && e.rule === 'happiness').map((e) => [e.subject, e.inputs.warWeariness ?? 0]));
    for (const c of g.countries) {
      const n = years.get(c.data.id) as number;
      const points = (n > 5 ? 4 * n - 15 : n) * ({ marketDemocracy: 1.5, socialDemocracy: 1.5, singlePartyState: 0.75, militaryRule: 0.5 }[c.system as string] ?? 1);
      near(moods.get(c.data.id) as number, points, `${c.data.id} weariness in turn ${turn}`);
      count('steep weariness', n > 5);
      const [fights, pays] = [at(c.data.id) !== undefined, peaces.some((p) => p.tribute && p.from === c.data.id)];
      assert.equal(mood.get(c.data.id), (fights ? -50 : 20) - (pays ? 30 : 0), `${c.data.id} security in turn ${turn}`);
      count('war and tribute', fights && pays); count('tribute in peace', pays && !fights);
    }
    conquests(g);
    if (turn % 4 === 0) for (const w of wars.slice(0, 4)) {
      const r = yearlyReport(g, turn, w.a);
      assert.deepEqual(r.wars.map((x) => [x.enemy, x.enemyLost, x.ownLost]), [[w.d, Math.max(0, w.front), Math.max(0, -w.front)]]);
      assert.ok(reportText(r).some((l) => l.startsWith(`war with ${w.d}`)));
    }
  }
  for (const k of ['war', 'war refused', 'refused', 'battle', 'sea battle', 'landing', 'missiles', 'missiles hit', 'missile bombers shot at', 'shot down', 'held', 'front moved', 'over the border', 'capital', 'conquest', 'a peace ends with the country', 'cannot hold', 'short of soldiers', 'new power waits', 'soldiers died', 'the defender lands', 'carrier alone', 'planes on carriers', 'planes stay', 'shells', 'coast lost', 'peace with tribute', 'peace without tribute', 'both proposed', 'proposal', 'answer: yes', 'answer: no', 'no answer: no', 'robot: yes', 'robot: no', 'robot, tribute asked: yes', 'robot, tribute asked: no', 'peace order refused', 'peace stops a war', 'asked for tribute', 'the defender is tired', 'weariness fades', 'steep weariness', 'tribute paid', 'tribute missed', 'part of a tribute', 'peace broken', 'peace over', 'economy bombed', 'bombed to the limit', 'output lost', 'traded the turn before', 'war and tribute', 'tribute in peace', 'the defender attacks', 'quiet year', 'part of the army', 'withdrawal', 'short of supplies', 'stopped at the border', 'home army stops them', 'gives up', 'goes home', 'supplies across the sea', 'some oil']) assert.ok((seen[k] ?? 0) > 0, `${k} never happened: ${JSON.stringify(seen)}`);
  if (process.env.SHOW) console.log(JSON.stringify(seen));
});
