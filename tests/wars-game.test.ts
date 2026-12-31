// 17 turns with random wars, armies, sciences, plans, missiles, spies (Phase 12 step 3), offers of peace, tributes, bombed economies and what
// a war costs at home (step 4) against a model written here. It takes its
// numbers from the countries (the army after the upkeep, what they hold before and after the battles), not from the log.
// Many countries have allies (step 9): a Military ally helps the attacked country, so there are countries with several fronts at once.
// Two countries may attack the same one here (in the game one, step 9b), so that there are three fronts too; the war results of step 9b are in the model.
// Military allies are asked before an attack and fight beside the attacker (step 9c).
// Wars may start on turn 3 here and a peace lasts 4 turns, less morale after a lost war 3 years, so that a short game has many of both.
import { noUprisings } from './calm.ts';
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
import { capitalKm } from '../src/maps/distance.ts';
import type { WarOrder } from '../src/game/wars.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

type Units = Record<ForceKey, number>;
interface Before { army: Units; soldiers: number; people: number; workingAge: number; workforce: number; happiness: number; level: Record<string, number>; economy: Record<string, number> }
interface War { a: string; d: string; since: number; front: number; won: string; offer: { by: string; payer: string | null } | null; helper: string; beside: string; tried: boolean }
/** A war that is over: whether the attacker was ever on the attack, and whether it got the country or a tribute. */
interface Over { a: string; d: string; tried: boolean; sea: boolean; won: boolean; beside: string }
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
const YEARS_OF_DEFEAT = 3;
const AT_ONCE = 2;
/** Shares of the countries that offer peace in a turn, and with tribute. */
const [OFFERS, TRIBUTE] = [0.2, 0.12];
/** Machines, mines and infrastructure, by name. */
const economyOf = (c: CountryState): Record<string, number> => ({ infrastructure: c.infrastructure, ...c.capital, ...Object.fromEntries(resourceKeys.map((r) => [`mine ${r}`, c.extractionCapacity[r]])) });

test('17 turns of random wars follow a model written here', () => {
  const seen: Record<string, number> = {};
  function count(k: string, when = true): void { if (when) seen[k] = (seen[k] ?? 0) + 1; }
  const nation = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
  const wars: War[] = [];
  /** The wars a country declared or was attacked in, and all its fronts, those where it only helps too; the oldest first. */
  const ownWars = (id: string): War[] => wars.filter((w) => w.a === id || w.d === id);
  const fronts = (id: string): War[] => wars.filter((w) => [w.a, w.d, w.helper, w.beside].includes(id));
  const at = (id: string): War | undefined => fronts(id)[0];
  const between = (x: string, y: string): War | undefined => wars.find((w) => (w.a === x && w.d === y) || (w.a === y && w.d === x));
  const helps = (w: War, id: string): boolean => w.helper === id || w.beside === id;
  /** The country beside which it fights, or itself. */
  const bossOf = (w: War, id: string): string => (w.helper === id ? w.d : w.beside === id ? w.a : id);
  const keyOf = (w: War, id: string): string => (helps(w, id) ? `${w.a}|${w.d}` : w.a === id ? w.d : w.a);
  const lost = (id: string): number => ownWars(id).reduce((n, w) => n + Math.max(0, w.a === id ? -w.front : w.front), 0);
  /** How each country splits its army over its fronts; missing = all at its only front. */
  const splits = new Map<string, Record<string, number>>();
  const cut = (f: Units, soldiers: number): Units => (soldiers >= heads(f) ? { ...f } : Object.fromEntries(forceKeys.map((k) => [k, Math.floor((f[k] * soldiers) / heads(f))])) as Units);
  const overSea = (w: War): boolean => !nation(game.state, w.a).landNeighbours.some((n) => n.id === w.d);
  const SHIPS = ['destroyers', 'battleships', 'carriers'];
  /** The part of these units that stands at this front. */
  const placed = (id: string, units: Units, w: War): Units => {
    const split = splits.get(id);
    if (split === undefined) return { ...units };
    const mine = fronts(id).map((f) => [f, split[keyOf(f, id)] ?? 0] as const);
    const total = mine.reduce((n, [, x]) => n + x, 0);
    const wet = mine.reduce((n, [f, x]) => n + (overSea(f) ? x : 0), 0);
    const here = split[keyOf(w, id)] ?? 0;
    return Object.fromEntries(forceKeys.map((k) => [k, Math.floor(1e-9 + units[k] * (!SHIPS.includes(k) ? here : overSea(w) && wet > 0 ? (total * here) / wet : 0))])) as Units;
  };
  const planOf = (id: string, w: War): (typeof PLANS)[number] => {
    const boss = bossOf(w, id);
    const o = valid.get(boss);
    return o?.fronts?.[keyOf(w, boss)]?.plan ?? o?.plan ?? 'strongDefence';
  };
  /** What goes on the attack at this front, or null: everybody stays at home. */
  const party = (id: string, w: War, unitsOf: (x: string) => Units): Units | null => {
    if (w.beside === id) { // the order of the attacker counts
      const o = valid.get(w.a);
      const units = placed(id, unitsOf(id), w);
      const goes = Object.fromEntries(forceKeys.map((k) => [k, SHIPS.includes(k) && !overSea(w) ? 0 : Math.floor(units[k] * (o?.fronts?.[w.d]?.attack !== undefined ? o.fronts[w.d].attack?.[k] ?? 1 : o?.attack?.[k] ?? 1))])) as Units;
      return w.front > 0 || (w.front === 0 && planOf(id, w) !== 'strongDefence' && all(goes) > 0) ? goes : null;
    }
    const o = valid.get(id);
    const here = o?.fronts?.[keyOf(w, id)]?.attack;
    const units = placed(id, unitsOf(id), w);
    const goes = Object.fromEntries(forceKeys.map((k) => [k, SHIPS.includes(k) && !overSea(w) ? 0 : Math.floor(units[k] * (here !== undefined ? here[k] ?? 1 : helps(w, id) ? 0 : o?.attack?.[k] ?? 1))])) as Units;
    if (helps(w, id)) return all(goes) > 0 && party(w.d, w, unitsOf) !== null ? goes : null;
    if (w.front !== 0) return (w.front > 0) === (w.a === id) ? goes : null;
    return planOf(id, w) !== 'strongDefence' && all(goes) > 0 ? goes : null;
  };
  const index = new Map<string, number>();
  let oldArmy = new Map<string, Units>();
  let purse = new Map<string, number>();
  let orders = new Map<string, WarOrder>();
  let valid = new Map<string, WarOrder>();
  let rockets = new Map<string, number>();
  let deadThisTurn = 0;
  const peaces: Peace[] = [];
  const peaceOf = (x: string, y: string): Peace | undefined => peaces.find((p) => (p.from === x && p.to === y) || (p.from === y && p.to === x));
  const wavesOf = (id: string): number => { return Math.min(4, Math.floor(4 * lost(id) + 1e-9)); };
  /** The helper goes home; it and the attacker leave each other alone for some years. */
  const rest = (x: string, y: string, gone: string): void => {
    if (![x, y].includes(gone) && ![x, y].includes('') && peaceOf(x, y) === undefined && between(x, y) === undefined) { peaces.push({ from: x, to: y, tribute: false, left: YEARS_OF_PEACE, missed: 0 }); count('truce for the helper'); }
  };
  const goHome = (w: War, gone = ''): void => {
    if (w.helper === '') return;
    const y = w.helper;
    w.helper = '';
    count('a helper goes home');
    for (const x of [w.a, w.beside]) rest(x, y, gone);
  };
  /** The same for the ally beside the attacker: only when the war is over or one of the two countries is gone. */
  const leaves = (w: War, gone = ''): void => {
    if (w.beside === '') return;
    const x = w.beside;
    w.beside = '';
    for (const y of [w.d, w.helper]) rest(x, y, gone);
  };
  const endWar = (w: War, payer: string | null): void => {
    over.push({ a: w.a, d: w.d, tried: w.tried, sea: overSea(w), won: payer === w.d, beside: w.beside });
    count('both lose the war', w.beside !== '' && payer !== w.d); count('both win the war', w.beside !== '' && payer === w.d);
    goHome(w); leaves(w);
    wars.splice(wars.indexOf(w), 1);
    peaces.push({ from: payer ?? w.a, to: payer === w.a || payer === null ? w.d : w.a, tribute: payer !== null, left: YEARS_OF_PEACE, missed: 0 });
    count('peace with tribute', payer !== null); count('peace without tribute', payer === null);
  };
  /** Step 6: who has the land of each conquered country now, and all parts of a country. */
  const taken = new Map<string, string>();
  const parts = (id: string): string[] => [id, ...[...taken].filter(([, by]) => by === id).map(([x]) => x)];
  /** At the end of the turn: a fallen capital makes one country of two, without a peace. */
  const conquests = (g: GameState): void => {
    const start = wars.map((w) => ({ ...w }));
    for (;;) {
      // Who has lost most falls first, of equal ones the one that declared the war; it goes to the enemy in its oldest war, of two of one year to the one with the nearer capital.
      const down = [...index.keys()].filter((id) => !taken.has(id) && lost(id) >= 1 - 1e-9).map((id) => {
        const by = ownWars(id).map((w) => ({ w, n: Math.max(0, w.a === id ? -w.front : w.front) }));
        const first = Math.min(...by.map((x) => x.w.since));
        const most = by.filter((x) => x.w.since === first).reduce((x, y) => (capitalKm(y.w.a, y.w.d) < capitalKm(x.w.a, x.w.d) ? y : x));
        count('the first gets it without the most land', by.some((x) => x.n > most.n)); count('one that never held land gets it', most.n === 0);
        return { id, lost: lost(id), w: most.w, several: by.filter((x) => x.n > 0).length };
      });
      if (down.length === 0) break;
      count('two fall in one year', down.length > 1);
      const top = Math.max(...down.map((x) => x.lost));
      const equal = down.filter((x) => x.lost >= top - 1e-9);
      const { id: loser, w: how, several } = equal.find((x) => x.w.a === x.id) ?? equal[0];
      const winner = how.a === loser ? how.d : how.a;
      count('taken by several', several > 1); count('a helper is conquered', wars.some((w) => w.helper === loser)); count('the helped country is conquered', how.d === loser && how.helper !== '');
      count('conquest'); count('the attacker is conquered', loser === how.a); count('a conqueror is conquered', parts(loser).length > 1); count('a second conquest', parts(winner).length > 1);
      for (const w of wars) { if (w.a === loser || w.d === loser) { goHome(w, loser); leaves(w, loser); } else if (w.helper === loser) goHome(w, loser); else if (w.beside === loser) { leaves(w, loser); count('an attacking ally is conquered'); } }
      for (const x of parts(loser)) taken.set(x, winner);
      for (const [k, q] of [...questions]) if ([k, q.ally, q.target].includes(loser)) questions.delete(k);
      for (const w of ownWars(loser)) { wars.splice(wars.indexOf(w), 1); count('other wars end with the country', w !== how); }
      for (const p of peaces.filter((x) => x.from === loser || x.to === loser)) { peaces.splice(peaces.indexOf(p), 1); count('a peace ends with the country'); }
    }
    for (const w of start) if (!wars.some((x) => x.a === w.a && x.d === w.d)) over.push({ a: w.a, d: w.d, tried: w.tried, sea: seas.has(`${w.a}|${w.d}`), won: g.conquered[w.d]?.turn === g.turn - 1 && g.conquered[w.d].conqueror === w.a, beside: w.beside });
    // What the wars of the year leave behind: less morale for attackers that got nothing, and levels for the attacked countries.
    const beaten = new Set(over.filter((x) => !x.won).flatMap((x) => [x.a, x.beside]));
    for (const x of over) { count(x.won ? 'the attacker won' : 'the attacker lost'); count('lost before any battle', !x.won && !x.tried); }
    const learned = new Map<string, Record<string, number>>();
    for (const x of over) if (!x.won && x.tried && !taken.has(x.d)) for (const k of x.sea ? ['land', 'air', 'sea'] : ['land', 'air']) {
      const more = learned.get(x.d) ?? {};
      const own = ((before.get(x.d) as Before).level[k] ?? 0) + (more[k] ?? 0);
      if (((before.get(x.a) as Before).level[k] ?? 0) > own) { more[k] = (more[k] ?? 0) + 1; learned.set(x.d, more); count(`learned ${k}`); count('learned from a conquered country', taken.has(x.a)); }
    }
    for (const c of g.countries) {
      const id = c.data.id;
      const was = sore.get(id) as number;
      count('beaten again', was > 0 && beaten.has(id)); count('the defeat is forgotten', was === 1 && !beaten.has(id));
      sore.set(id, beaten.has(id) ? YEARS_OF_DEFEAT : Math.max(0, was - 1));
      assert.equal(c.defeatYears, sore.get(id), `${id}: years after a defeat in turn ${g.turn - 1}`);
      const then = (before.get(id) as Before).level;
      for (const k of ['land', 'sea', 'air', 'space']) {
        const more = learned.get(id)?.[k] ?? 0;
        assert.equal(c.research.level[k as 'land'] ?? 0, (then[k] ?? 0) + more, `${id}: ${k} in turn ${g.turn - 1}`);
        if (more > 0) assert.equal(c.research.points[k as 'land'] ?? 0, 0);
      }
      assert.equal(c.science, Object.values(c.research.level).reduce((n, x) => n + x, 0), id);
      if (g.turn % 5 === 0) { // the year that is just over
        const r = yearlyReport(g, g.turn - 1, id);
        assert.deepEqual([r.defeat.years, r.defeat.against.length, r.lessons.length > 0], [c.defeatYears, over.filter((x) => !x.won && [x.a, x.beside].includes(id)).length, learned.has(id)], `report of ${id}`);
      }
    }
    over.length = 0;
    assert.deepEqual(Object.fromEntries(Object.entries(g.conquered).map(([id, x]) => [id, x.by])), Object.fromEntries(taken));
    assert.equal(g.countries.length, 140 - taken.size);
    for (const c of g.countries) {
      assert.equal(taken.has(c.data.id), false);
      for (const n of [...c.landNeighbours, ...c.seaNeighbours]) assert.ok(n.id !== c.data.id && !taken.has(n.id), `${c.data.id} has the neighbour ${n.id}`);
    }
    assert.equal(Object.keys(g.wars).length, wars.length);
    assert.equal(Object.keys(g.peaces).length, peaces.length);
  };
  let friends = new Map<string, string>(); // alliances, by pair
  const pair = (x: string, y: string): string => [x, y].sort().join('|');
  const enemies = (x: string, y: string): boolean => between(x, y) !== undefined || wars.some((w) => [[x, y], [y, x]].some(([p, q]) => p !== '' && q !== '' && [w.a, w.beside].includes(p) && [w.d, w.helper].includes(q)));
  const together = (x: string, y: string): boolean => wars.some((w) => [[w.a, w.beside], [w.d, w.helper]].some((s) => s.includes(x) && s.includes(y)));
  /** Step 9c: the question of each country to its military ally; yes = null while it is open. */
  const questions = new Map<string, { ally: string; target: string; yes: boolean | null; answered: number }>();
  let replies: string[] = [];
  const militaryAlly = (id: string): string | undefined => [...friends].find(([k, type]) => type === 'military' && k.split('|').includes(id))?.[0].split('|').find((x) => x !== id);
  const dear = (x: string, y: string): boolean => friends.has(pair(x, y)) || peaceOf(x, y) !== undefined || together(x, y);
  /** Whether a country could declare this war, apart from the question to its ally. */
  const could = (g: GameState, id: string, target: string): boolean => {
    const c = nation(g, id);
    const calm = c.system === 'marketDemocracy' || c.system === 'socialDemocracy';
    const worn = 1 + 0.002 * c.happiness - tiring(id) - hurt(id) < 0.5;
    count('too tired for war', worn);
    return wars.filter((w) => w.d === target).length < AT_ONCE && g.turn >= FIRST && !(calm && c.happiness <= 0) && wars.every((w) => w.a !== id) && between(id, target) === undefined && !worn && !dear(id, target);
  };
  const years = new Map<string, number>(); // of war weariness
  const sore = new Map<string, number>(); // years with less morale after a lost war
  const over: Over[] = [];
  let seas = new Set<string>(); // the wars across the sea before the conquests of the year
  let drawn = new Map<string, number>();
  let asked = new Map<string, string>(); // with whom each country talks about peace this year: the enemy in its oldest own war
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
      asked = new Map(g.countries.map((c) => { const w = ownWars(c.data.id)[0]; return [c.data.id, w === undefined ? '' : w.a === c.data.id ? w.d : w.a]; }));
      return (id) => {
      const i = index.get(id) as number;
      if (i % 7 === 3) return null;
      const helped = fronts(id).find((w) => helps(w, id));
      const other = asked.get(id) !== '' ? asked.get(id) as string : helped !== undefined ? (helped.beside === id ? helped.d : helped.a) : g.countries[(i + 1) % g.countries.length].data.id;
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
        return w.offer?.payer === id ? wavesOf(id) >= 2 : w.offer?.payer != null || held < 2 || (years.get(id) as number) >= 5;
      };
      const settle = (w: War, id: string, yes: boolean, how: string): void => {
        expected.push(`${id} ${yes ? 'accept' : 'refuse'} true`);
        count(`${how}: ${yes ? 'yes' : 'no'}`); count(`${how}, tribute asked: ${yes ? 'yes' : 'no'}`, w.offer?.payer === id);
        if (yes) endWar(w, w.offer?.payer ?? null); else w.offer = null;
      };
      // 1. Answers. Those that fit no offer are refused; who does not answer says no.
      for (const what of ['refuse', 'accept']) for (const c of g.countries) if (does(c.data.id) === what) {
        const w = between(c.data.id, asked.get(c.data.id) as string);
        if (w?.offer != null && w.offer.by !== c.data.id) settle(w, c.data.id, what === 'accept', 'answer');
        else { expected.push(`${c.data.id} ${what} false`); count('peace order refused'); }
      }
      for (const w of [...wars]) if (w.offer !== null) { const id = rivalOf(w, w.offer.by); if (robot(id)) settle(w, id, robotSays(w, id), 'robot'); else settle(w, id, false, 'no answer'); }
      // 2. New proposals, those of attacked countries first; one a year in each war.
      const attacked = new Set(wars.map((w) => w.d));
      for (const first of [true, false]) for (const c of g.countries) {
        const id = c.data.id;
        if (attacked.has(id) !== first || does(id) !== 'offer') continue;
        const w = between(id, asked.get(id) as string);
        count('a helper talks of peace', w === undefined && at(id) !== undefined);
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
    spying: (g) => (id) => { const w = at(id); return w !== undefined && pick(g.turn, index.get(id) as number, 7) < 0.5 ? { [w.a === id || w.beside === id ? w.d : w.a]: 1 } : null; },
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
        const w = ownWars(c.data.id)[0];
        const leaves = w !== undefined && w.front !== 0 && (w.front > 0) === (w.a === c.data.id) && pick(g.turn, i, 59) < 0.25; // everybody goes home
        orders.set(c.data.id, leaves ? { plan: PLANS[i % 3 === 1 ? 0 : 2], attack: Object.fromEntries(forceKeys.map((k) => [k, 0])) } : { ...(pick(g.turn, i, 50) < 0.5 ? { attack: Object.fromEntries(forceKeys.filter((_, n) => pick(g.turn, i, 51 + n) < 0.6).map((k, n) => [k, pick(g.turn, i, 60) < 0.3 ? 0 : Math.round(4 * pick(g.turn, i, 61 + n)) / 4])) } : {}), plan: PLANS[Math.floor(3 * pick(g.turn, i, 9))], missiles: (c.research.level.space ?? 0) >= 2 && pick(g.turn, i, 11) < 0.7 });
        // Orders for single fronts, some of them impossible.
        const mine = fronts(c.data.id);
        if (!leaves && (mine.length > 1 || mine.some((x) => helps(x, c.data.id))) && pick(g.turn, i, 70) < 0.7) Object.assign(orders.get(c.data.id) as WarOrder, { fronts: Object.fromEntries(mine.map((x, n) => [keyOf(x, c.data.id), {
          ...(pick(g.turn, i, 71 + n) < 0.45 ? { army: Math.round((mine.length > 1 ? 5.5 : 10) * pick(g.turn, i, 75 + n)) / 10 } : {}), ...(!helps(x, c.data.id) && pick(g.turn, i, 79 + n) < 0.4 ? { plan: PLANS[Math.floor(3 * pick(g.turn, i, 83 + n))] } : {}),
          ...(pick(g.turn, i, 87 + n) < (helps(x, c.data.id) ? 0.7 : 0.4) ? { attack: { ground: Math.round(4 * pick(g.turn, i, 91 + n)) / 4, ...(n % 2 === 0 ? { airDefence: 0 } : {}) } } : {}) }])) });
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
        const mine = fronts(id);
        const named = Object.entries(o?.fronts ?? {}).filter(([, x]) => x.army !== undefined).map(([k, x]) => [k, x.army as number] as const);
        const said = named.reduce((n, [, x]) => n + x, 0);
        const leads = ownWars(id).length > 0;
        const shares = said <= 1 + 1e-9 && (named.length < mine.length || said >= (leads ? 1e-9 : 0.5 - 1e-9));
        count('impossible split', !shares && named.length > 0);
        const meddles = mine.some((w) => w.beside === id && o?.fronts?.[keyOf(w, id)]?.attack !== undefined);
        const fine = o !== undefined && war !== undefined && !meddles && (shares || named.length === 0) && !(o.missiles && ((c.research.level.space ?? 0) < 3 || army.bombers === 0)) && !([o.plan, ...Object.values(o.fronts ?? {}).map((x) => x.plan)].includes('bombing') && (planes === 0 || planes < 0.1 * all(army)));
        count('only the attacker says what attacks', meddles);
        if (o !== undefined) { assert.equal(r?.refusal === '', fine, `${id}: ${r?.refusal}`); count('refused', !fine); }
        assert.equal(c.warPlan, war === undefined ? 0 : fine ? PLANS.indexOf(o.plan) + 1 : 3, id);
        // The split: what the order names, the rest by the armies of the enemies.
        splits.delete(id);
        if (mine.length > 1 || (mine.length === 1 && !leads)) {
          const about = (x: string): number => (x === '' ? 0 : Number(all(cut(oldArmy.get(x) as Units, military(nation(g, x)))).toPrecision(1)));
          const names = new Map(fine ? named : []);
          const sum = fine ? said : 0;
          const against = mine.map((w) => [keyOf(w, id), [w.a, w.beside].includes(id) ? about(w.d) + about(w.helper) : about(w.a) + about(w.beside)] as const);
          const open = against.filter(([k]) => !names.has(k));
          const weight = open.reduce((n, [, x]) => n + x, 0);
          splits.set(id, Object.fromEntries(against.map(([k, x]) => [k, names.has(k) ? (names.get(k) as number) / (leads && open.length === 0 ? sum : 1) : Math.max(0, (leads ? 1 : 0.5) - sum) * (weight > 0 ? x / weight : 1 / open.length)])));
          count('several fronts', mine.length > 1); count('only helps', !leads); count('own split', names.size > 0); count('three fronts', mine.length > 2); count('helps and has a war', leads && mine.some((w) => helps(w, id)));
        }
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
    questions: (g) => {
      friends = new Map(Object.entries(g.alliances).filter(([, x]) => x.status === 2).map(([k, x]) => [k, x.type]));
      const robot = (id: string): boolean => (index.get(id) as number) % 7 === 3;
      const draw = (id: string, k: number): number => pick(g.turn, index.get(id) as number, k);
      const feeling = (x: string, y: string): number => g.relations[pair(x, y)] ?? 0;
      const wish = (id: string): string | undefined => {
        const c = nation(g, id);
        const n = [...c.landNeighbours, ...c.seaNeighbours];
        const enemy = ownWars(id)[0];
        return robot(id) || militaryAlly(id) === undefined || n.length === 0 || draw(id, 110) > 0.8 ? undefined : enemy !== undefined && draw(id, 113) < 0.1 ? enemy.d : n[Math.floor(n.length * draw(id, 111))].id;
      };
      const says = (id: string): boolean | undefined => (robot(id) || draw(id, 112) < 0.1 ? undefined : draw(id, 112) < 0.85);
      const wishes = new Map(g.countries.map((c) => [c.data.id, wish(c.data.id)])); // before a no ends an alliance
      // The model: what is over, the answers, the new questions, and the answers of countries without orders.
      replies = [];
      const reply = (asker: string, yes: boolean): void => {
        const q = questions.get(asker) as { ally: string; target: string; yes: boolean | null; answered: number };
        q.yes = yes; q.answered = g.turn;
        replies.push(`${q.ally} ${yes ? 'yes' : 'no'} true`);
        if (!yes) { friends.delete(pair(asker, q.ally)); count('a no ends the alliance'); }
      };
      for (const [asker, q] of [...questions]) if (q.yes === false || militaryAlly(asker) !== q.ally || between(asker, q.target) !== undefined || peaceOf(asker, q.target) !== undefined || dear(q.ally, q.target)) { questions.delete(asker); count('a yes is over', q.yes === true); count('an open question is over', q.yes === null); }
      const did = new Set<string>();
      for (const [asker, q] of [...questions]) if (q.yes === null) { const said = says(q.ally); if (said !== undefined) did.add(q.ally); count('no answer to a question', said === undefined); if (militaryAlly(asker) === q.ally) reply(asker, said === true); else { questions.delete(asker); count('both asked, one said no'); } }
      const fresh: string[] = [];
      for (const c of g.countries) {
        const id = c.data.id;
        if (robot(id)) continue;
        if (says(id) !== undefined && !did.has(id)) replies.push(`${id} ${says(id) ? 'yes' : 'no'} false`);
        const target = wishes.get(id);
        if (target === undefined) continue;
        const [ally, q] = [militaryAlly(id), questions.get(id)];
        const fine = could(g, id, target) && ally !== undefined && !dear(ally, target) && ally !== target && q?.yes !== null && !(q?.yes === true && q.target === target);
        count('a friend is not asked', ally !== undefined && dear(ally, target)); count('question refused', !fine); count('asked about another war', fine && q !== undefined && q.yes === true);
        replies.push(`${id} ask ${fine}`);
        if (fine) { questions.delete(id); questions.set(id, { ally: ally as string, target, yes: null, answered: 0 }); fresh.push(id); count('question'); }
      }
      for (const id of fresh) { const q = questions.get(id) as { ally: string; target: string }; if (robot(q.ally) && militaryAlly(id) === q.ally) { reply(id, feeling(q.ally, id) > feeling(q.ally, q.target)); count('answer without orders'); } }
      return (id) => { const [ask, answer] = [wishes.get(id), says(id)]; return robot(id) ? null : { ...(ask === undefined ? {} : { ask }), ...(answer === undefined ? {} : { answer }) }; };
    },
    afterQuestions: (g, results) => {
      assert.deepEqual(results.map((r) => `${r.countryId} ${r.what} ${r.refusal === ''}`), replies, `questions in turn ${g.turn}`);
      assert.deepEqual(Object.values(g.warQuestions).map((q) => [q.asker, q.ally, q.target, q.status]).sort(), [...questions].map(([asker, q]) => [asker, q.ally, q.target, q.yes === null ? 1 : q.yes ? 2 : 3]).sort(), `questions of turn ${g.turn}`);
      assert.deepEqual(Object.entries(g.alliances).filter(([, x]) => x.status === 2).map(([k]) => k), [...friends.keys()], `alliances of turn ${g.turn}`);
    },
    declare: (g) => {
      return (id) => {
      const i = index.get(id) as number;
      const c = nation(g, id);
      const q = questions.get(id);
      if (q?.yes === true && pick(g.turn, i, 114) < 0.8) return q.target;
      if (i % 7 === 3 || pick(g.turn, i, 12) > 0.42) return null;
      const near_ = [...c.landNeighbours, ...c.seaNeighbours];
      return near_.length > 0 ? near_[Math.floor(near_.length * pick(g.turn * 3 + 7013, i, 7013))].id : null;
      };
    },
    afterDeclare: (g, results) => {
      const ways = results.map((r) => (taken.has(r.target) ? Infinity : capitalKm(r.countryId, r.target)));
      assert.deepEqual(ways, [...ways].sort((x, y) => x - y), 'the shortest way first');
      count('two want the same country', new Set(results.map((r) => r.target)).size < results.length);
      for (const r of results) {
        const [ally, q] = [militaryAlly(r.countryId), questions.get(r.countryId)];
        const early = q !== undefined && q.answered === g.turn && (q.target === r.target || q.yes === false);
        const alone = ally === undefined || ally === r.target || dear(ally, r.target);
        const joined = !alone && q?.yes === true && q.target === r.target;
        const free = could(g, r.countryId, r.target);
        count('the ally is not asked yet', free && !alone && !joined); count('answered only this year', free && early); count('attacks alone after a no', free && !early && q?.yes === false);
        count('already attacked', r.refusal.includes('already attacked'));
        const fine = free && !early && (alone || joined);
        count('peace stops a war', r.refusal.includes('peace'));
        assert.equal(r.refusal === '', fine, `${r.countryId} ${r.target}: ${r.refusal}`);
        count('war refused', !fine); count('unhappy democracy', r.refusal.includes('democracy'));
        if (fine) { wars.push({ a: r.countryId, d: r.target, since: g.turn, front: 0, won: '', offer: null, helper: '', beside: '', tried: false });
          const war = wars[wars.length - 1];
          count('war'); count('a second attacker', wars.filter((w) => w.d === r.target).length > 1); count('attacks while attacked', wars.some((w) => w.d === r.countryId));
          for (const [k, type] of [...friends]) if (k.split('|').includes(r.target)) {
            const ally = k.split('|').find((x) => x !== r.target) as string;
            if (friends.get(pair(ally, r.countryId)) !== 'military' && friends.delete(pair(ally, r.countryId))) count('an ally of both leaves the attacker');
            if (joined && friends.delete(pair(ally, q.ally))) count('an ally of both leaves the attacking ally');
            if (type !== 'military') continue;
            wars[wars.length - 1].helper = ally;
            const old = peaceOf(ally, r.countryId);
            if (old !== undefined) { peaces.splice(peaces.indexOf(old), 1); count('the helper breaks a peace'); }
            count('an ally joins');
          }
          if (joined) {
            war.beside = q.ally;
            questions.delete(r.countryId);
            const old = war.helper === '' ? undefined : peaceOf(war.beside, war.helper);
            if (old !== undefined) { peaces.splice(peaces.indexOf(old), 1); count('the attacking ally breaks a peace'); }
            count('an ally attacks too'); count('allies on both sides', war.helper !== '');
          }
        }
      }
      assert.deepEqual(Object.entries(g.alliances).filter(([, x]) => x.status === 2).map(([k]) => k), [...friends.keys()], `alliances of turn ${g.turn}`);
      for (const w of wars) { const real = g.wars[`${w.a}|${w.d}`]; assert.equal(real.helping === 1 ? real.helper : '', w.helper, `who helps ${w.d} against ${w.a}`); assert.equal(real.supporting === 1 ? real.supporter : '', w.beside, `who attacks ${w.d} with ${w.a}`); }
    },
    afterSpyActions: (g) => {
      // In some countries a third of the soldiers go home before the battle.
      for (const id of new Set(wars.flatMap((w) => [w.a, w.d, w.helper, w.beside]))) if (id !== '') {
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
      const meal = g.calcLog.entries.find((e) => e.turn === g.turn && e.rule === 'homeFood' && e.subject === id);
      const burned = g.ledger.moves.filter((m) => m.turn === g.turn && m.reason === 'supplies of the attack' && m.from === `${id}.stocks.oilKbd`).reduce((n, m) => n + m.amount, 0);
      const extra = c.food.needed - (meal?.inputs.people as number);
      // The soldiers of stage 4: those of now without the moves since the meal.
      const armyThen = (x: string): Units => {
        let there = military(nation(g, x));
        for (const m of g.ledger.moves) if (m.turn === g.turn && (m.calcId as number) > (meal?.id as number)) there += (m.from.startsWith(`${x}.`) && m.from.endsWith('.military') ? m.amount : 0) - (m.to.startsWith(`${x}.`) && m.to.endsWith('.military') ? m.amount : 0);
        return cut(oldArmy.get(x) as Units, there);
      };
      let eaters = 0; // twice as many as there are across the sea
      const trips = fronts(id).filter((w) => w.since < g.turn);
      for (const w of trips) {
        const sent = party(id, w, armyThen);
        if (sent === null || heads(sent) === 0) continue;
        eaters += heads(sent) * (overSea(w) ? 2 : 1);
        count('supplies across the sea', overSea(w)); count('supplies of a helper', helps(w, id));
      }
      assert.equal(extra, eaters, `${id} food in turn ${g.turn}`);
      assert.ok(burned <= eaters * 5, `${id} oil`);
      if (eaters === 0) continue;
      const oil = c.stocks.oilKbd > 0 ? 1 : burned / (eaters * 5);
      if (c.stocks.oilKbd > 0) assert.equal(burned, eaters * 5, `${id} oil in turn ${g.turn}`);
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
  /** Morale lost by a lost war. */
  const hurt = (id: string): number => ((sore.get(id) as number) > 0 ? 0.1 : 0);
  /** One country's troops at one front: those there (`all_`), those that fight (`u`, as they shrink) and what one unit is worth. */
  interface Troop { id: string; b: Before; helper: boolean; all_: Units; sent: Units | null; start: Units; u: Units; fly: { bombers: number; drones: number }; men: number; mayStay: number; guns: number; land: number; air: number; sea: number; home: number; armed: number }
  const total = (x: Troop[], of: (y: Troop) => number): number => x.reduce((n, y) => n + of(y), 0);
  /** Morale without science, and with it. `out` = its supplies count. */
  const moodOf = (id: string, w: War, out: boolean): number => 1 + 0.002 * (before.get(id) as Before).happiness + (w.won === id || (w.won !== '' && helps(w, id) && w.won === bossOf(w, id)) ? 0.1 : 0) - tiring(id) - hurt(id) - (out ? 0.4 * (1 - (supply.get(id) ?? 1)) : 0);
  const spirit = (id: string, w: War, out: boolean): number => { const l = (before.get(id) as Before).level; return Math.max(0.1, moodOf(id, w, out) + Math.min(0.6, 0.03 * ((l.land ?? 0) + (l.sea ?? 0) + (l.air ?? 0) + (l.space ?? 0)))); };

  function predict(g: GameState): Map<string, Units> {
    before = new Map(g.countries.map((c) => [c.data.id, { army: { ...c.forces }, soldiers: military(c), people: people(c), workingAge: c.people.workingAge, workforce: c.workforce, happiness: c.happiness, level: { ...c.research.level }, economy: economyOf(c) }]));
    raids.clear();
    const prices = basePrices(g);
    const out = new Map([...before].map(([id, b]) => [id, { ...b.army }]));
    // What fights was there before the first battle, whatever the order of the wars.
    const can = (id: string): Units => cut(oldArmy.get(id) as Units, (before.get(id) as Before).soldiers);
    const bombed = new Map<string, number>(); // the shares of the year, added
    const attacked = new Map<War, string[]>();
    const fighting = wars.filter((w) => w.since < g.turn && [w.a, w.d].every((id) => lost(id) < 1 - 1e-9)); // whoever has fallen fights no more
    for (const w of fighting) attacked.set(w, battle(g, w, out, can, prices as Record<string, number>, bombed));
    // One year of weariness at most, for those on foreign land and at the border for the one that declared the war.
    const tired = new Set<string>();
    for (const w of fighting) {
      tired.add(w.front < 0 ? w.d : w.a);
      count('the defender is tired', w.front < 0);
      if (w.front < 0 && w.helper !== '' && attacked.get(w)?.includes(w.helper)) { tired.add(w.helper); count('a helper is tired'); }
      if (w.front >= 0 && w.beside !== '') { const out_ = attacked.get(w)?.includes(w.beside) === true; if (out_) tired.add(w.beside); count(out_ ? 'an attacking ally is tired' : 'an attacking ally stays at home'); }
    }
    for (const [id, n] of years) {
      if (tired.has(id)) years.set(id, Math.min(15, n + 1));
      else if (n > 0 && at(id) === undefined) { years.set(id, Math.max(0, n - 0.5)); count('weariness fades'); }
    }
    // An army whose mood is below one half gives up; the worse one of the two, the one on foreign land if they are equal, else that of the attacker. A helper goes alone.
    for (const w of fighting) {
      if ([w.a, w.d].some((id) => lost(id) >= 1 - 1e-9)) { count('capital'); continue; }
      const mood = [w.a, w.d].map((id) => moodOf(id, w, attacked.get(w)?.includes(id) === true));
      const holder = w.front > 0 ? 0 : w.front < 0 ? 1 : -1;
      const who = mood[0] < mood[1] || (mood[0] === mood[1] && holder !== 1) ? 0 : 1;
      if (mood[who] < 0.5) {
        count('gives up', holder !== who); count('goes home', holder === who); count('both would give up', mood[1 - who] < 0.5);
        endWar(w, holder === who ? null : who === 0 ? w.a : w.d);
      } else {
        count('an attacking ally never gives up', w.beside !== '' && moodOf(w.beside, w, attacked.get(w)?.includes(w.beside) === true) < 0.5);
        if (w.helper !== '' && moodOf(w.helper, w, attacked.get(w)?.includes(w.helper) === true) < 0.5) { goHome(w); count('a helper gives up'); }
      }
    }
    return out;
  }

  /** One battle; returns who was on the attack. */
  function battle(g: GameState, w: War, out: Map<string, Units>, can: (id: string) => Units, prices: Record<string, number>, bombed: Map<string, number>): string[] {
    const over = overSea(w);
    const plan = [planOf(w.a, w), planOf(w.d, w)];
    const effect = [0, 1].map((i) => (WINS[plan[i]] === plan[1 - i] ? 1.25 : WINS[plan[1 - i]] === plan[i] ? 0.8 : 1));
    const sides = [w.beside === '' ? [w.a] : [w.a, w.beside], w.helper === '' ? [w.d] : [w.d, w.helper]].map((ids) => ids.map((id): Troop => {
      const b = before.get(id) as Before;
      count('short of soldiers', b.soldiers < heads(oldArmy.get(id) as Units));
      count('new power waits', all(b.army) > all(oldArmy.get(id) as Units));
      const none = Object.fromEntries(forceKeys.map((k) => [k, 0])) as Units;
      return { id, b, helper: helps(w, id), all_: placed(id, can(id), w), sent: party(id, w, can), start: none, u: none, fly: { bombers: 0, drones: 0 }, men: 0, mayStay: 0, guns: 0, land: 0, air: 0, sea: 0, home: 1, armed: 0 };
    }));
    // Who attacks: whoever stands on foreign land, else whoever wants to; both across the sea: the stronger fleet, and only with carriers.
    const goes = [0, 1].map((i) => sides[i][0].sent !== null || (i === 0 && sides[0][1] !== undefined && sides[0][1].sent !== null));
    const crew = (i: number): Troop[] => sides[i].filter((x) => x.sent !== null);
    let guest = w.front > 0 ? 0 : w.front < 0 ? 1 : -1;
    if (guest < 0) {
      const lands = goes[1] && (!over || total(crew(1), (x) => (x.sent as Units).carriers) > 0);
      if (goes[0] && !(over && lands)) guest = 0;
      else if (!goes[0] && lands) guest = 1;
      else if (goes[0]) {
        const f = [0, 1].map((i) => total(crew(i), (x) => fleet(x.sent as Units) * (1 + 0.1 * (x.b.level.sea ?? 0)) * spirit(x.id, w, true) * effect[i]));
        guest = f[1] > f[0] ? 1 : 0;
      }
      count('the defender lands', over && guest === 1); count('the defender attacks', !over && guest === 1);
    }
    if (guest === 0) w.tried = true;
    count('fights after a defeat', hurt(w.a) + hurt(w.d) > 0);
    if (guest < 0) { count('quiet year'); w.won = ''; return []; }
    const old = w.front;
    for (const [i, side] of sides.entries()) for (const x of side) {
      const away = i === guest && x.sent !== null;
      const units = i === guest ? x.sent ?? x.u : x.all_;
      Object.assign(x, { start: { ...units }, u: { ...units }, fly: { bombers: units.bombers, drones: units.drones }, men: units.ground, mayStay: x.sent?.ground ?? 0, home: i === guest || x.helper ? 1 : 1.2 });
      const worth = spirit(x.id, w, away) * effect[i] * x.home;
      const l = x.b.level;
      x.land = (1 + 0.1 * (l.land ?? 0)) * worth; x.sea = (1 + 0.1 * (l.sea ?? 0)) * worth; x.air = (1 + 0.1 * (l.air ?? 0) + 0.03 * (l.semiconductors ?? 0)) * worth;
      const planes = can(x.id).bombers;
      x.armed = units.bombers > 0 ? Math.min(1, ((rockets.get(x.id) ?? 0) * (x.all_.bombers / planes)) / units.bombers) : 0;
      if (w.beside === x.id) { count('an attacking ally fights', away && all(units) > 0); count('the ally attacks alone', away && sides[0][0].sent === null); count('an attacking ally lands', over && away && units.ground > 0); count('an attacking ally defends the attacker', i !== guest && all(units) > 0); }
      else if (x.helper) { count('a helper fights', all(units) > 0); count('a helper crosses', away); count('a helper stays behind', i === guest && !away); }
      if (away) { count('part of the army', all(units) < all(x.all_)); count('withdrawal', all(units) === 0); count('short of supplies', (supply.get(x.id) ?? 1) < 1); }
    }
    const waiting = total(sides[guest], (x) => x.all_.ground - x.start.ground);
    let shells = 0; // battleships of the guest that bombard the coast
    if (over) {
      count('sea battle');
      const power = (i: number): number => total(sides[i], (x) => fleet(x.u) * x.sea);
      const s = [power(0), power(1)];
      if (s[0] + s[1] > 0) for (const i of [0, 1]) {
        const sunk = (0.3 * s[1 - i]) / (s[0] + s[1]);
        const carriers = total(sides[i], (x) => x.u.carriers);
        const alone = Math.max(0, carriers - total(sides[i], (x) => x.u.destroyers));
        count('carrier alone', sunk > 0 && alone > 0);
        for (const x of sides[i]) { if (carriers > 0) x.u.carriers -= Math.round(x.u.carriers * sunk * (1 + alone / carriers)); x.u.destroyers -= Math.round(x.u.destroyers * sunk); x.u.battleships -= Math.round(x.u.battleships * sunk); }
      }
      const t = [power(0), power(1)];
      const through = t[guest] > t[1 - guest] ? (t[guest] - t[1 - guest]) / t[guest] : 0;
      const ours = sides[guest];
      const seats = Math.floor(8 * total(ours, (x) => x.u.carriers) * through);
      const km = Math.min(...parts(w.a).flatMap((x) => { const from = sea140.find((c) => c.id === x) as (typeof sea140)[number]; return from.seaNeighbours.flatMap((y, n) => (parts(w.d).includes(y) ? [from.coastKm[n]] : [])); }));
      count('a coast of a region', parts(w.a).length + parts(w.d).length > 2);
      const [men, planes] = [total(ours, (x) => x.men), total(ours, (x) => x.fly.bombers + x.fly.drones)];
      const fit = km > 400 && planes > 0 ? Math.min(1, seats / (men + planes)) : null;
      count('planes on carriers', fit !== null && fit > 0); count('planes stay', fit !== null && fit < 1);
      for (const x of ours) {
        const seat = men > 0 ? Math.floor((seats * x.men) / men) : seats;
        x.mayStay = Math.min(x.mayStay, seat);
        if (fit !== null) { x.mayStay = Math.min(x.mayStay, Math.floor(x.men * fit)); x.fly = { bombers: Math.floor(x.fly.bombers * fit), drones: Math.floor(x.fly.drones * fit) }; }
        x.men = Math.min(x.men, x.mayStay);
        if (Math.abs(old) < 0.25) x.guns = x.u.battleships * through;
        count('landing', x.men > 0); count('a helper lands', x.helper && x.men > 0);
      }
      shells = total(ours, (x) => x.guns * x.sea);
      count('shells', shells > 0); count('coast lost', through > 0 && Math.abs(old) >= 0.25);
    }
    const drop = (x: Troop, k: 'bombers' | 'drones', n: number): void => { x.fly[k] -= n; x.u[k] -= n; };
    for (const i of [0, 1]) {
      const [flying, shooting] = [total(sides[i], (x) => (x.fly.bombers + x.fly.drones) * x.air), total(sides[1 - i], (x) => x.u.airDefence * x.air)];
      if (flying === 0 || shooting === 0) continue;
      count('shot down');
      for (const x of sides[i]) {
        count('missile bombers shot at', x.armed > 0);
        drop(x, 'bombers', Math.round(x.fly.bombers * (0.4 - 0.2 * x.armed) * (shooting / (shooting + flying))));
        drop(x, 'drones', Math.round(x.fly.drones * 0.8 * (shooting / (shooting + flying))));
      }
    }
    for (const i of [0, 1]) {
      const victim = [w.a, w.d][1 - i];
      const raid = plan[i] === 'bombing' ? total(sides[i], (x) => x.fly.bombers * (1 + x.armed / 2) * x.air) : 0;
      if (raid === 0) continue;
      let worth = 0;
      for (const [k, n] of Object.entries((before.get(victim) as Before).economy)) worth += k.startsWith('mine ') ? n * 3 * (prices[k.slice(5)] ?? 0) : n;
      worth *= 1 - (raids.get(victim) ?? 0);
      const [share, room] = [(raid * 100_000) / worth, 0.1 - (bombed.get(victim) ?? 0)];
      count('economy bombed'); count('bombed to the limit', share > room); count('bombed by two', bombed.has(victim));
      const done = Math.min(room, share);
      bombed.set(victim, (bombed.get(victim) ?? 0) + done);
      raids.set(victim, 1 - (1 - (raids.get(victim) ?? 0)) * (1 - done));
    }
    const care = plan.map((p) => (p === 'fastAttack' ? 1.25 : p === 'strongDefence' ? 0.5 : 1));
    const push = (i: number): number => total(sides[i], (x) => x.men * x.land);
    const hits = [0, 1].map((i) => {
      const e = sides[1 - i];
      const guns = 1 - i === guest ? shells : 0;
      const punch = total(e, (x) => (x.fly.bombers + x.fly.drones) * x.air) + guns;
      if (total(sides[i], (x) => x.men) === 0 || punch === 0) return 0;
      count('missiles hit', e.some((x) => x.armed > 0 && x.fly.bombers > 0));
      const force = total(e, (x) => (x.fly.bombers * (1 + x.armed / 2) + x.fly.drones) * x.air) + guns;
      return Math.min(1, 0.7 * (force / (punch + push(i))) * care[i]);
    });
    const met = [0, 1].map((i) => total(sides[i], (x) => x.men) > 0);
    for (const i of [0, 1]) if (met[1 - i]) for (const x of sides[i]) drop(x, 'drones', Math.round(x.fly.drones / 2));
    for (const i of [0, 1]) for (const x of sides[i]) { const n = Math.min(x.men, Math.round(x.men * hits[i])); x.men -= n; x.u.ground -= n; }
    const force = [push(0), push(1)];
    const both = force[0] + force[1];
    let to = old;
    let winner = -1;
    if (both > 0) {
      for (const i of [0, 1]) for (const x of sides[i]) x.u.ground -= Math.round(x.men * Math.min(1, 0.3 * (force[1 - i] / both) * care[i]));
      const way = force[0] / both - 0.5;
      if (way !== 0) {
        winner = way > 0 ? 0 : 1;
        to += 4 * way * (plan[winner] === 'fastAttack' ? 1.25 : plan[winner] === 'bombing' ? 0.5 : 1);
        if (plan[winner] === 'strongDefence') { if (winner === 0 && to > 0) to = Math.max(old, 0); if (winner === 1 && to < 0) to = Math.min(old, 0); count('held'); }
      }
    }
    // Nobody passes the border from foreign land in one year, nor while a part of the other army waits at home.
    if (over || old !== 0 || waiting > 0) to = guest === 0 ? Math.max(0, to) : Math.min(0, to);
    count('stopped at the border', !over && old !== 0 && to === 0); count('home army stops them', !over && old === 0 && waiting > 0 && to === 0);
    const free = to > 0 ? 0 : 1;
    const there = total(sides[free], (x) => Math.min(x.u.ground, x.mayStay));
    // The people of now: soldiers who fell in another war this year are gone.
    const host = [w.a, w.d][1 - free];
    const left = (before.get(host) as Before).people - (heads((before.get(host) as Before).army) - heads(out.get(host) as Units));
    const deep = Math.min(1, (there * 2000) / left);
    count('cannot hold', Math.abs(to) > deep && deep < 1);
    to = Math.sign(to) * Math.min(Math.abs(to), deep);
    count('front moved', to !== old); count('over the border', to < 0);
    w.front = to + 0;
    w.won = winner < 0 ? '' : [w.a, w.d][winner];
    count('battle');
    for (const x of sides.flat()) { const m = out.get(x.id) as Units; for (const k of forceKeys) m[k] -= x.start[k] - x.u[k]; }
    return crew(guest).map((x) => x.id);
  }

  function check(g: GameState): void {
    seas = new Set(wars.filter(overSea).map((w) => `${w.a}|${w.d}`));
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
      for (const k of Object.keys(then)) assert.ok(Math.abs(then[k] - now[k] - then[k] * raid) <= 1 + 1e-8 * then[k], `${what} ${k}: ${then[k]} → ${now[k]}, bombed ${raid}`);
      assert.equal(c.warYears, years.get(id), `${what} years of weariness`);
      near(c.strike, closed.get(id) as number, `${what} stands still`);
      count('output lost', wavesOf(id) > 0 && c.strike > 0);
      count('soldiers died', dead > 0);
    }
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

  const game = playedGame(testSeed, true, 2, own, { settings: noUprisings });
  const g = game.state;
  g.settings = { ...g.settings, war: { ...g.settings.war, firstTurn: FIRST as 11, attackersAtOnce: AT_ONCE as 1, defeat: { ...g.settings.war.defeat, years: YEARS_OF_DEFEAT as 10 }, peace: { ...g.settings.war.peace, turns: YEARS_OF_PEACE as 10 } }, alliances: { ...g.settings.alliances, endRelation: -100 as 40 } };
  g.countries.forEach((c, i) => {
    index.set(c.data.id, i);
    c.system = systemKeys[i % systemKeys.length];
    c.warYears = i % 4 === 1 ? 15 : i % 4 === 2 ? 7 : 0; // so that a short game reaches the steep part and the limit
    years.set(c.data.id, c.warYears);
    c.defeatYears = i % 6 === 5 ? 8 : 0; // so that some are beaten again
    sore.set(c.data.id, c.defeatYears);
    if (i % 3 !== 0) {
      for (const [n, k] of (['land', 'sea', 'air', 'space', 'semiconductors'] as const).entries()) { const l = Math.floor(6 * pick(2, i, 20 + n)); if (l > 0) c.research.level[k] = l; }
      c.science = Object.values(c.research.level).reduce((n, x) => n + x, 0);
    }
  });
  for (let turn = 1; turn <= 17; turn++) {
    if (turn % 4 === 1) for (const c of g.countries) for (const [k, type] of (['military', 'trade', 'research'] as const).entries()) {
      // New alliances, whatever the relation; every country at most one of a type.
      const near_ = [...c.landNeighbours, ...c.seaNeighbours];
      const other = near_[Math.floor(near_.length * pick(turn, index.get(c.data.id) as number, 100 + k))]?.id;
      if (other === undefined || (k > 0 && pick(turn, index.get(c.data.id) as number, 103) > 0.3)) continue;
      const has = (x: string): boolean => Object.entries(g.alliances).some(([p, a]) => a.type === type && p.split('|').includes(x));
      if (!has(c.data.id) && !has(other) && !enemies(c.data.id, other) && g.alliances[pair(c.data.id, other)] === undefined) g.alliances[pair(c.data.id, other)] = { type, status: 2, proposedBy: c.data.id, proposedTurn: turn, ends: turn + 10, renewal: 0 };
    }
    // Some fronts are deep in one of the two countries, so that a short game has all of that too.
    if (turn % 3 === 1) wars.forEach((w, n) => { if (n % 2 === 0 && w.front === 0 && lost(w.a) + lost(w.d) === 0) w.front = g.wars[`${w.a}|${w.d}`].front = n % 4 === 0 ? 0.55 : -0.55; });
    // Two attackers hold most of one country together, and a helper is nearly lost in a war of its own.
    const deep = (w: War, front: number): void => { w.front = g.wars[`${w.a}|${w.d}`].front = front; };
    if (turn % 3 !== 2) for (const [id] of index) { const by = wars.filter((w) => w.d === id && w.front >= 0); if (by.length > 1 && lost(id) < 0.9 && ownWars(id).every((w) => w.d === id || w.front >= 0)) by.forEach((w, n) => deep(w, n === 0 ? 0.5 : 0.48 / (by.length - 1))); }
    if (turn % 3 !== 2) for (const w of wars) { const x = wars.find((y) => w.helper !== '' && y.d === w.helper); if (x !== undefined && lost(x.d) < 0.9) deep(x, x.front + (turn % 5 === 1 ? 1 : 0.97) - lost(x.d)); }
    game.play();
    const killed = g.ledger.moves.filter((m) => m.turn === turn && m.reason === 'soldiers killed in war').reduce((n, m) => n + m.amount, 0);
    assert.equal(killed, deadThisTurn);
    const trade = tradeInTurn(g, turn);
    // Trade of a country conquered this year counts for its new owner, so the year of a conquest is left out.
    const grown = new Set(Object.values(g.conquered).filter((x) => x.turn === turn).map((x) => x.by));
    for (const w of wars) if (![w.a, w.d, w.helper, w.beside].some((id) => grown.has(id))) { if (w.beside !== '') for (const x of [w.d, w.helper]) if (x !== '') assert.equal(trade.get(pair(w.beside, x)), undefined, `${w.beside} and ${x} traded in turn ${turn}`); assert.equal(trade.get([w.a, w.d].sort().join('|')), undefined, `${w.a} and ${w.d} traded in turn ${turn}`); if (w.helper !== '') assert.equal(trade.get(pair(w.a, w.helper)), undefined, `${w.a} and the helper ${w.helper} traded in turn ${turn}`); count('traded the turn before', tradeInTurn(g, turn - 1).has([w.a, w.d].sort().join('|'))); }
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
      assert.deepEqual(r.wars.filter((x) => x.enemy === w.d && x.helps === '').map((x) => [x.enemy, x.enemyLost, x.ownLost]), [[w.d, Math.max(0, w.front), Math.max(0, -w.front)]]);
      assert.ok(reportText(r).some((l) => l.startsWith(`war with ${w.d}`)));
    }
  }
  for (const k of ['question', 'question refused', 'a friend is not asked', 'answer without orders', 'no answer to a question', 'a no ends the alliance', 'a yes is over', 'the ally is not asked yet', 'answered only this year', 'an ally attacks too', 'allies on both sides', 'an attacking ally fights', 'an attacking ally is tired', 'both lose the war', 'both win the war', 'only the attacker says what attacks', 'two want the same country', 'already attacked', 'the first gets it without the most land', 'the attacker won', 'the attacker lost', 'lost before any battle', 'learned land', 'learned air', 'learned sea', 'learned from a conquered country', 'beaten again', 'the defeat is forgotten', 'fights after a defeat', 'war', 'war refused', 'refused', 'battle', 'sea battle', 'landing', 'missiles', 'missiles hit', 'missile bombers shot at', 'shot down', 'held', 'front moved', 'over the border', 'capital', 'conquest', 'a peace ends with the country', 'cannot hold', 'short of soldiers', 'new power waits', 'soldiers died', 'the defender lands', 'carrier alone', 'planes on carriers', 'planes stay', 'shells', 'coast lost', 'peace with tribute', 'peace without tribute', 'both proposed', 'proposal', 'answer: yes', 'answer: no', 'no answer: no', 'robot: yes', 'robot: no', 'robot, tribute asked: yes', 'robot, tribute asked: no', 'peace order refused', 'peace stops a war', 'asked for tribute', 'the defender is tired', 'weariness fades', 'steep weariness', 'tribute paid', 'tribute missed', 'part of a tribute', 'peace broken', 'peace over', 'economy bombed', 'bombed to the limit', 'output lost', 'traded the turn before', 'war and tribute', 'tribute in peace', 'the defender attacks', 'quiet year', 'part of the army', 'withdrawal', 'short of supplies', 'stopped at the border', 'home army stops them', 'gives up', 'goes home', 'supplies across the sea', 'some oil', 'an ally joins', 'an ally of both leaves the attacker', 'the helper breaks a peace', 'a second attacker', 'attacks while attacked', 'several fronts', 'three fronts', 'only helps', 'helps and has a war', 'own split', 'impossible split', 'a helper talks of peace', 'supplies of a helper', 'a helper fights', 'a helper crosses', 'a helper stays behind', 'a helper lands', 'a helper is tired', 'a helper gives up', 'a helper goes home', 'truce for the helper', 'bombed by two', 'taken by several', 'two fall in one year', 'a helper is conquered', 'the helped country is conquered', 'other wars end with the country']) assert.ok((seen[k] ?? 0) > 0, `${k} never happened: ${JSON.stringify(seen)}`);
  if (process.env.SHOW) console.log(JSON.stringify(seen));
});
