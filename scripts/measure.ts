// The measuring tool (Phase 12 step 5e-4, CLAUDE.md section 6m; owner, 24 December 2026): boredom, excitement and fairness of the game,
// for every step that changes a rule. It changes nothing in the game. Four games at a time, about 5 minutes for two versions.
//   node scripts/measure.ts                                   the game as it is
//   node scripts/measure.ts now before:qualityOfLife.power=0  two versions side by side; <name>:<setting>=<number>,<setting>=<number>
//   options: --turns=40 --runs=2 --only=normal,good,mixed,wars --mean (one average with the lowest and highest run instead of every run)
// Games of each version, `runs` of each with start taxes 1% apart, all with the test plan of dev-plan.ts:
// - normal: every country plays the same way;
// - good: 14 countries of all sizes (every tenth by population) play well: market democracy and research on five sub-branches;
// - mixed: the six systems, half of the countries with the highest tax of their system and half with 5%, so that people migrate;
// - wars: every country has an army and up to 25 wars begin on turn 11. A conquered country is gone; its years no longer count.
// - rounds (only when named: --only=rounds --turns=100): the worst case for conquest. Every country has an army and, from war.firstTurn on, whenever it
//   is free it attacks its weakest neighbour if it has 1.5 times its GDP and 1.5 times its army; random loans too (Phase 12 step 7, trial 2).
// - blocks (only when named, as rounds): constant wars with Military alliances (Phase 12 step 9). As rounds, but a country also attacks one that others
//   attack already, leads up to war.ownWars wars, and counts the army it will meet: that of the enemy, shared over its fronts, and half of its ally's.
//   Everybody wants a Military alliance with its strongest neighbour, once a relation allows it, and renews it. The same without alliances:
//   <name>:alliances.startRelation=100.
//   Since step 9c a robot asks its ally before it attacks, counts half of the ally's army too, and attacks from the next year on.
//   Since step 10 a country without ally, vassals and protector that a neighbour could attack (1.5 times its GDP and its army) asks the strongest neighbour it may for protection; everybody
//   says yes and nobody ends it. A protector without a Military ally asks its strongest vassal to attack with it if it is too weak alone. Without vassals:
//   <name>:vassals.startRelation=100.
//   Since step 11 a protector's normal purchases go to its vassals first, at half price.
//   Since step 9b only one country can attack another at a time; as before: <name>:war.attackersAtOnce=99.
//   Since step 12 conquered countries can rise. Without uprisings: <name>:war.uprising.startBelow=-200.
// - resale (only when named, as rounds): as blocks, but a protector also orders all the surplus of its vassals that its money allows, to sell it next year.
// - all (only when named, as rounds): trial 4 (Phase 12 step 13), everything together. As blocks, and: the six systems, taxes from 15 to 25%, Research and Trade alliances, spies
//   that steal, civil satellites; every second country also researches Land, Air, Military space and Sea, and wants 2 military satellites and 3 atomic bombs, which it uses only as a
//   last stand or as an answer. Its rows also say who conquers whom, how the systems do, and what happens to the 10 largest countries and the 24 of the European Union. Without
//   war: <name>:war.firstTurn=1000. Without the ties and uprisings that protect: <name>:alliances.startRelation=100,vassals.startRelation=100,war.uprising.startBelow=-200.
// In all games with wars the robots know what a defeat costs (step 9b): while war.defeat.morale is above 0, a country that declared a war never proposes peace without
// tribute, and nobody attacks a country whose land would go to somebody else.
// - deter, strike (only when named, as rounds): constant wars with atomic bombs (Phase 12 step 8). Everybody spends 10% on defence, researches Air and
//   Military space, wants 5 bombs and answers a strike with all it has. In deter a country strikes first only if its enemy has no bombs or holds two
//   of its waves; in strike always. The same without bombs: <name>:atomicBombs.price=1e15.
// What the numbers mean, for the ranking by the fair score (score.ts) and, for comparison, by GDP:
// - boredom: share of all country years, from year 2, in which a country keeps its place; "empty" = and also has no new science level, no
//   revolt and no food crisis;
// - excitement: how often the first place changes hands, and how many countries ever had it;
// - fairness: countries of the smaller half (by people at the start) among the first ten at the end; link between population and place at the
//   end (rank correlation: 1 = the largest country is always first, 0 = none); places that good play gains against the same run of `normal`.
// Single wars: on the last turn of `normal`, every pair of neighbours on land of which none has 3 times the people of the other fights 5 years with the code of the game, random plans, 10%
// new forces a year and all supplies, with 1, 1.5 and 2 times the money for the attacker.
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { loanPlan } from '../src/dev/loan-plan.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';
import { playerOrders } from '../src/dev/player.ts';
import { allianceRefusal } from '../src/game/alliances.ts';
import { protectorOf, vassalages, vassalsOf } from '../src/game/vassal-terms.ts';
import { risingIn } from '../src/game/uprising-terms.ts';
import { startRefusal } from '../src/game/vassals.ts';
import { satelliteKinds, satelliteProblem, type SatelliteKind } from '../src/game/satellite-terms.ts';
import { civilSubBranches } from '../src/game/science.ts';
import { relation } from '../src/game/relations.ts';
import { allyOf } from '../src/game/alliance-terms.ts';
import { conquestRule, heirOf, regionsOf } from '../src/game/conquest-terms.ts';
import { soldiersFor, totalPower, type Forces } from '../src/game/force-terms.ts';
import { allyToAsk, hasYes } from '../src/game/question-terms.ts';
import { relativePlace, trialRanking, TrialHistory } from './measurement.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import { frontsOf, helperOf, lastStand, oldestWar, planProblem, supporterOf, warPlans, type WarPlan } from '../src/game/war-terms.ts';
import { askRefusal, type QuestionOrder } from '../src/game/war-questions.ts';
import { battleStage, declareRefusal, warOrderStage, warRefusal } from '../src/game/wars.ts';
import { resourceKeys, subBranchKeys, systemKeys, type CountryState, type ResourceKey, type SubBranchKey } from '../src/game/world-turn1.ts';

const kinds = ['normal', 'good', 'mixed', 'wars', 'rounds', 'blocks', 'resale', 'deter', 'strike', 'all'] as const;
type Kind = (typeof kinds)[number];
interface Job { version: string; kind: Kind; run: number; turns: number }
type Numbers = Record<string, number>;
interface Result { numbers: Numbers; /** Places at the end by the fair score, by country. */ places: Record<string, number> }

const goodResearch: readonly SubBranchKey[] = ['services', 'computing', 'manufacturing', 'industry', 'wellbeing'];
const warsWanted = 25;
const europe = ['austria', 'belgium-luxembourg', 'bulgaria', 'croatia', 'czechia', 'denmark', 'estonia', 'finland', 'france', 'germany', 'greece', 'hungary', 'ireland', 'italy', 'latvia', 'lithuania', 'netherlands', 'poland', 'portugal', 'romania', 'slovakia', 'slovenia', 'spain', 'sweden'];
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;

/** The settings with "a.b=1,c=2" changed. */
function changed(version: string): Settings {
  const out = structuredClone(settings) as Settings;
  const list = version.split(':')[1];
  if (list === undefined) return out;
  for (const part of list.split(',')) {
    const [path, value] = part.split('=');
    const keys = path.split('.');
    let at = out as unknown as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) at = at?.[k] as Record<string, unknown>;
    const last = keys.at(-1) as string;
    if (at === undefined || typeof at[last] !== 'number' || !Number.isFinite(Number(value))) throw new Error(`Not a number setting: ${part}`);
    at[last] = Number(value);
  }
  return out;
}

/** The same every time for the same words. */
function dice(...words: (string | number)[]): () => number {
  let n = 1;
  for (const ch of words.join('|')) n = (Math.imul(n, 31) + ch.charCodeAt(0)) >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rank correlation of two lists of places. */
function link(a: readonly number[], b: readonly number[]): number {
  const n = a.length;
  if (n < 2) return NaN;
  return 1 - (6 * a.reduce((sum, x, i) => sum + (x - b[i]) * (x - b[i]), 0)) / (n * (n * n - 1));
}
/** Places from 1, the highest value first. */
function placesOf(values: readonly number[]): number[] {
  const order = values.map((v, i) => i).sort((x, y) => values[y] - values[x]);
  const out: number[] = [];
  order.forEach((i, place) => { out[i] = place + 1; });
  return out;
}

const mostGround = { ground: 70, bombers: 20, drones: 5, airDefence: 5 };

/** The pairs of neighbours on land of about the same size, 5 years, the attacker with `ratio` times the money: the share of wars it wins by the capital. */
function singleWars(state: GameState, ratio: number): number {
  const s = state.settings;
  const byId = new Map(state.countries.map((c) => [c.data.id, c]));
  const size = (id: string): number => (byId.get(id) as CountryState).data.population;
  let waiting = state.countries.flatMap((c) => c.landNeighbours.map((n) => [c.data.id, n.id] as const)).filter(([a, d]) => size(a) < 3 * size(d) && size(d) < 3 * size(a));
  const all = waiting.length;
  let won = 0;
  const army = (money: number): Forces => {
    const units = (share: number, price: number): number => Math.round((money * share) / 100 / price);
    const k = s.forces.kinds;
    return { ground: units(mostGround.ground, k.ground.price), bombers: units(mostGround.bombers, k.bombers.price), drones: units(mostGround.drones, k.drones.price), airDefence: units(mostGround.airDefence, k.airDefence.price), destroyers: 0, battleships: 0, carriers: 0 };
  };
  const arm = (c: CountryState, f: Forces): void => {
    c.forces = f;
    c.military = totalPower(f);
    c.jobs.unskilled.military = soldiersFor(f, s);
  };
  while (waiting.length > 0) {
    // As many wars at once as there are pairs without a country in common.
    const busy = new Set<string>();
    const now = waiting.filter(([a, d]) => !busy.has(a) && !busy.has(d) && busy.add(a).add(d));
    waiting = waiting.filter((x) => !now.includes(x));
    const g = structuredClone({ ...state, ledger: { ...state.ledger, moves: [] }, calcLog: { ...state.calcLog, entries: [] } }) as GameState;
    const here = new Map(g.countries.map((c) => [c.data.id, c]));
    g.wars = {};
    g.peaces = {};
    const refill = new Map<string, Forces>();
    for (const [a, d] of now) {
      const money = 0.1 * (byId.get(d) as CountryState).gdp;
      g.wars[`${a}|${d}`] = { attacker: a, defender: d, sinceTurn: g.turn - 1, status: 1, front: 0, winner: 0, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0 };
      for (const [id, m] of [[a, money * ratio], [d, money]] as const) {
        arm(here.get(id) as CountryState, army(m));
        refill.set(id, army(m / 10));
      }
    }
    for (let year = 0; year < 5; year++) {
      warOrderStage(g, (id) => {
        if (!Object.keys(g.wars).some((k) => k.split('|').includes(id))) return null;
        const plan = warPlans[Math.floor(dice(id, year, ratio)() * 3)] as WarPlan;
        return { plan: planProblem(plan, (here.get(id) as CountryState).forces, s) === '' ? plan : 'strongDefence' };
      });
      const before = g.calcLog.entries.length;
      battleStage(g);
      for (const e of g.calcLog.entries.slice(before)) if (e.rule === 'battle' && e.result.capitalLost === 1 && e.result.front > 0) won++;
      for (const [id, more] of refill) {
        const c = here.get(id) as CountryState;
        arm(c, Object.fromEntries(Object.entries(c.forces).map(([k, n]) => [k, n + more[k as keyof Forces]])) as Forces);
      }
      g.turn += 1;
    }
  }
  return won / all;
}

/** Plays one game and measures it. */
function measure(job: Job): Result {
  const s = changed(job.version);
  const start = newGame(testSeed, s).countries;
  const ids = start.map((c) => c.data.id);
  const bySize = [...start].sort((a, b) => people(b) - people(a)).map((c) => c.data.id);
  const small = new Set(bySize.slice(70));
  const good = job.kind === 'good' ? bySize.filter((_, i) => i % 10 === 5) : [];
  const all = job.kind === 'all';
  const systems = job.kind === 'mixed' || all ? Object.fromEntries(ids.map((id, i) => [id, systemKeys[i % 6]])) : Object.fromEntries(good.map((id) => [id, 'marketDemocracy' as const]));
  const base = 0.2 - 0.01 * job.run;
  const atomic = job.kind === 'deter' || job.kind === 'strike';
  const blocks = job.kind === 'blocks' || job.kind === 'resale' || all;
  const constant = job.kind === 'rounds' || blocks || atomic;
  const armed = job.kind === 'wars' || constant ? playerOrders({ id: null, orders: {}, refused: [] }, true) : null;
  const history = new TrialHistory();
  const inWar = new Map<string, string>(); // attacker by attacker and enemy by enemy
  const own: TestOrders = {
    ...armed,
    repay: () => () => null,
    orders: () => () => null,
    rules: (g) => (id) => (g.turn > 1 ? {} : { taxRate: all ? base + 0.05 * ((Math.floor(ids.indexOf(id) / 6) % 3) - 1) : job.kind !== 'mixed' ? base : Math.floor(ids.indexOf(id) / 6) % 2 === 0 ? s.systems[systemKeys[ids.indexOf(id) % 6]].highestTaxRate - 0.01 * job.run : 0.05 + 0.01 * job.run }),
    science: (g) => (id) => (g.turn === 1 && good.includes(id) ? Object.fromEntries(goodResearch.map((k) => [k, 1])) : null),
  };
  if (armed !== null) {
    own.forces = (g) => (_id) => (g.turn === 1 ? mostGround : null);
    if (s.war.defeat.morale > 0) own.peace = (g) => (id) => {
      const order = armed.peace?.(g)(id) ?? null;
      return order?.offer === undefined ? order : { ...order, offer: order.offer.filter((x) => x.tribute || g.wars[`${id}|${x.to}`] === undefined) };
    };
    if (atomic) {
      const enough = (c: CountryState): boolean => (c.research.level.air ?? 0) >= s.atomicBombs.needsLevel.air && (c.research.level.space ?? 0) >= s.atomicBombs.needsLevel.space;
      own.defence = (g) => () => (g.turn === 1 ? 0.1 : null);
      own.science = (g) => () => (g.turn === 1 ? { air: 5, space: 5, semiconductors: 1, services: 1, computing: 1 } : null);
      own.retaliation = (g) => () => (g.turn === 1 ? 5 : null);
      own.atomicBombs = (g) => (id) => { const c = g.countries.find((x) => x.data.id === id) as CountryState; return c.atomicBombGoal === 0 && enough(c) ? 5 : null; };
      own.war = (g) => (id) => {
        const order = armed.war?.(g)(id) ?? null;
        const war = Object.values(g.wars).find((w) => w.attacker === id || w.defender === id);
        if (order === null || war === undefined) return order;
        const [c, enemy] = [id, war.attacker === id ? war.defender : war.attacker].map((x) => g.countries.find((y) => y.data.id === x) as CountryState);
        const lost = war.attacker === id ? -war.front : war.front;
        return job.kind === 'strike' || enemy.atomicBombs === 0 || lost >= 0.5 ? { ...order, bombs: Math.min(c.atomicBombs, c.forces.bombers) } : order;
      };
    }
    if (job.kind === 'resale') own.purchases = (g, planned) => {
      const byId = new Map(g.countries.map((c) => [c.data.id, c]));
      const out = [...planned];
      for (const c of g.countries) {
        const vassals = vassalsOf(g, c.data.id).map((v) => byId.get(v) as CountryState);
        if (vassals.length === 0) continue;
        const price = (r: ResourceKey): number => g.prices[r] as number;
        let left = c.budget.economy - planned.filter((o) => o.countryId === c.data.id).reduce((a, o) => a + 1.1 * o.amount * price(o.resource), 0);
        for (const r of resourceKeys) {
          if (g.prices[r] === undefined) continue;
          const mine = out.findIndex((o) => o.countryId === c.data.id && o.resource === r);
          const has = mine < 0 ? 0 : out[mine].amount;
          const more = Math.min(vassals.reduce((a, v) => a + v.stocks[r], 0) - has, Math.floor(left / (price(r) * s.vassals.surplusPrice)));
          if (more <= 0) continue;
          left -= more * price(r) * s.vassals.surplusPrice;
          if (mine < 0) out.push({ countryId: c.data.id, resource: r, amount: more });
          else out[mine] = { ...out[mine], amount: has + more };
        }
      }
      return out;
    };
    if (blocks) {
      own.vassals = (g) => {
        const byId = new Map(g.countries.map((c) => [c.data.id, c]));
        return (id) => {
          if (allyOf(g, id, 'military') !== null || protectorOf(g, id) !== null || vassalsOf(g, id).length > 0) return null;
          const c = byId.get(id) as CountryState;
          const near = [...c.landNeighbours, ...c.seaNeighbours].map((x) => byId.get(x.id) as CountryState);
          if (!near.some((x) => x.gdp >= 1.5 * c.gdp && x.military >= 1.5 * c.military)) return null;
          const [best] = near.filter((x) => startRefusal(g, x.data.id, id) === '').sort((x, y) => y.military - x.military || (x.data.id < y.data.id ? -1 : 1));
          return best === undefined ? null : { propose: [{ with: best.data.id, as: 'vassal' }] };
        };
      };
      own.alliances = (g) => {
        const byId = new Map(g.countries.map((c) => [c.data.id, c]));
        const free = (id: string): boolean => allyOf(g, id, 'military') === null;
        const strongest = (list: string[]): string[] => list.sort((x, y) => (byId.get(y) as CountryState).military - (byId.get(x) as CountryState).military || (x < y ? -1 : 1));
        return (id) => {
          const c = byId.get(id) as CountryState;
          const friend = allyOf(g, id, 'military');
          if (friend !== null) return allianceRefusal(g, id, 'accept', friend, 'military') === '' ? { accept: [friend] } : allianceRefusal(g, id, 'propose', friend, 'military') === '' ? { propose: [{ with: friend, type: 'military' }] } : {};
          if (protectorOf(g, id) !== null) return {};
          const near = [...c.landNeighbours, ...c.seaNeighbours].map((x) => x.id).filter((x) => free(x) && protectorOf(g, x) === null);
          const [offer] = strongest(near.filter((x) => allianceRefusal(g, id, 'accept', x, 'military') === ''));
          if (offer !== undefined) return { accept: [offer] };
          const [wish] = strongest(near.filter((x) => allianceRefusal(g, id, 'propose', x, 'military') === ''));
          return wish === undefined ? {} : { propose: [{ with: wish, type: 'military' }] };
        };
      };
    }
    if (all) {
      const soldierly = (id: string): boolean => ids.indexOf(id) % 2 === 0;
      own.science = (g) => (id) => (g.turn !== 1 || !soldierly(id) ? null : { ...Object.fromEntries(civilSubBranches.map((k) => [k, 1])), semiconductors: 3, land: 3, air: 3, space: 3, sea: (g.countries.find((c) => c.data.id === id) as CountryState).data.coastal ? 1 : 0 });
      const wants = (kind: SatelliteKind, n: number) => (g: GameState) => (id: string): number | null => {
        const c = g.countries.find((x) => x.data.id === id) as CountryState;
        return (kind === 'civil' || soldierly(id)) && c[satelliteKinds[kind].goal] === 0 && satelliteProblem(c, s, kind) === '' ? n : null;
      };
      Object.assign(own, { satellites: wants('military', 2), civilSatellites: wants('civil', 2), atomicBombs: wants('atomic', 3), retaliation: (g: GameState) => () => (g.turn === 1 ? 3 : null) });
      own.war = (g) => (id) => {
        const order = armed.war?.(g)(id) ?? null;
        const c = g.countries.find((x) => x.data.id === id) as CountryState;
        const target = Object.values(g.wars).find((w) => w.defender === id)?.attacker;
        return order !== null && target !== undefined && lastStand(g, id, target) && c.atomicBombs > 0 && c.forces.bombers > 0 ? { ...order, bombs: { [target]: Math.min(c.atomicBombs, c.forces.bombers) } } : order;
      };
      own.spying = (g) => (id) => {
        if (g.turn % 10 !== 1) return null;
        const c = g.countries.find((x) => x.data.id === id) as CountryState;
        const near = [...c.landNeighbours, ...c.seaNeighbours].map((n) => g.countries.find((x) => x.data.id === n.id) as CountryState).filter((x) => allyOf(g, id, 'noSpying') !== x.data.id);
        const [best] = near.sort((a, b) => b.science - a.science || (a.data.id < b.data.id ? -1 : 1));
        return best === undefined ? null : { counterSpying: 2, actions: 1, [best.data.id]: 1 };
      };
      own.spyActions = (g) => (id) => {
        const c = g.countries.find((x) => x.data.id === id) as CountryState;
        const steal = Object.keys(c.spyingShares).flatMap((from) => {
          const d = g.countries.find((x) => x.data.id === from);
          const ahead = d === undefined ? [] : subBranchKeys.filter((k) => (d.research.level[k] ?? 0) > (c.research.level[k] ?? 0));
          return ahead.length === 0 ? [] : [{ from, subBranch: ahead[(g.turn + ids.indexOf(id)) % ahead.length] }];
        });
        return steal.length === 0 ? null : { steal };
      };
      // Research and Trade alliances beside the Military ones, with the best friend; one alliance per pair.
      const militaryOnly = own.alliances;
      own.alliances = (g) => {
        const base = militaryOnly?.(g);
        const byId = new Map(g.countries.map((c) => [c.data.id, c]));
        return (id) => {
          const c = byId.get(id) as CountryState;
          const first = base?.(id) ?? {};
          const [accept, propose] = [[...(first.accept ?? [])], [...(first.propose ?? [])]];
          const used = new Set([...accept, ...propose.map((x) => x.with)]);
          const near = [...c.landNeighbours, ...c.seaNeighbours].map((x) => x.id).sort((x, y) => relation(g, id, y) - relation(g, id, x) || (x < y ? -1 : 1));
          for (const type of ['research', 'trade'] as const) {
            const friend = allyOf(g, id, type);
            const offer = near.find((x) => !used.has(x) && allianceRefusal(g, id, 'accept', x, type) === '' && (friend === null || friend === x));
            const wish = offer === undefined ? near.find((x) => !used.has(x) && allianceRefusal(g, id, 'propose', x, type) === '' && (friend === null || friend === x)) : undefined;
            if (offer !== undefined) { accept.push(offer); used.add(offer); } else if (wish !== undefined) { propose.push({ with: wish, type }); used.add(wish); }
          }
          return { ...first, accept, propose };
        };
      };
    }
    if (constant) {
      const loans = loanPlan(testSeed + job.run);
      own.repay = (g) => loans.repay(g);
      own.orders = (g) => loans.orders(g);
      // Questions come before the declarations of the same turn, so both are chosen here at once.
      const questions = new Map<string, QuestionOrder>();
      let chosen: ((id: string) => string | null) | null = null;
      own.questions = (g) => { chosen = choose(g); return (id) => questions.get(id) ?? null; };
      own.declare = () => chosen as (id: string) => string | null;
      const choose = (g: GameState): ((id: string) => string | null) => {
        questions.clear();
        const taken = new Set(Object.values(g.wars).flatMap((w) => [w.attacker, w.defender]));
        const plan = new Map<string, string>();
        const roll = dice('rounds', job.run, g.turn);
        const byId = new Map(g.countries.map((c) => [c.data.id, c]));
        for (const c of [...g.countries].map((x) => [roll(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x)) {
          if (blocks) {
            const fronts = frontsOf(g, c.data.id);
            const leads = fronts.filter((f) => f.side === 0).length;
            if (leads >= s.war.ownWars || fronts.length > leads) continue; // whoever is attacked or helps has enough to do
            const meets = (x: CountryState): number => x.military / (frontsOf(g, x.data.id).length + 1) + (byId.get(protectorOf(g, x.data.id) ?? allyOf(g, x.data.id, 'military') ?? '')?.military ?? 0) / 2;
            // Half of the army of its ally counts when that ally must be asked (step 9c); who has a yes keeps to it.
            // A vassal is only asked when the protector is too weak alone.
            const strongest = vassalsOf(g, c.data.id).map((v) => byId.get(v) as CountryState).sort((x, y) => y.military - x.military || (x.data.id < y.data.id ? -1 : 1))[0]?.data.id ?? null;
            const vassalFor = (x: CountryState): string | null => (strongest === null || allyToAsk(g, c.data.id, x.data.id) !== null || (!hasYes(g, c.data.id, strongest, x.data.id) && askRefusal(g, c.data.id, x.data.id, strongest) !== '') ? null : strongest);
            const alone = (x: CountryState): boolean => meets(x) * 1.5 <= c.military / (leads + 1);
            const with_ = (x: CountryState): string | null => allyToAsk(g, c.data.id, x.data.id) ?? (alone(x) ? null : vassalFor(x));
            const comes = (id: string | null): number => (id === null ? 0 : (byId.get(id) as CountryState).military / (frontsOf(g, id).length + 1) / 2);
            const yes = (x: CountryState): boolean => { const ally = with_(x); return ally !== null && hasYes(g, c.data.id, ally, x.data.id); };
            const [prey] = [...c.landNeighbours, ...c.seaNeighbours].map((n) => byId.get(n.id) as CountryState)
              .filter((x) => ((s.war.defeat.morale as number) === 0 || oldestWar(g, x.data.id) === null) && x.gdp * 1.5 <= c.gdp && meets(x) * 1.5 <= c.military / (leads + 1) + comes(with_(x)) && warRefusal(g, c.data.id, x.data.id) === '').sort((a, b) => Number(yes(b)) - Number(yes(a)) || meets(a) - meets(b) || a.gdp - b.gdp);
            if (prey === undefined) continue;
            const vassal = allyToAsk(g, c.data.id, prey.data.id) === null && !alone(prey) && !yes(prey) ? vassalFor(prey) : null;
            if (vassal !== null) { questions.set(c.data.id, { ask: prey.data.id, vassal }); continue; }
            if (declareRefusal(g, c.data.id, prey.data.id) !== '') { if (askRefusal(g, c.data.id, prey.data.id) === '') questions.set(c.data.id, { ask: prey.data.id }); continue; }
            plan.set(c.data.id, prey.data.id);
            continue;
          }
          if (taken.has(c.data.id)) continue;
          const [target] = [...c.landNeighbours, ...c.seaNeighbours].map((n) => byId.get(n.id) as CountryState)
            .filter((x) => !taken.has(x.data.id) && x.gdp * 1.5 <= c.gdp && x.military * 1.5 <= c.military && declareRefusal(g, c.data.id, x.data.id) === '').sort((a, b) => a.military - b.military || a.gdp - b.gdp);
          if (target === undefined) continue;
          plan.set(c.data.id, target.data.id);
          taken.add(c.data.id).add(target.data.id);
        }
        return (id) => plan.get(id) ?? null;
      };
    } else own.declare = (g) => {
    // The richer neighbour attacks one with at least half of its GDP.
      const plan = new Map<string, string>();
      if (g.turn === s.war.firstTurn) {
        const taken = new Set<string>();
        const roll = dice('wars', job.run);
        const order = [...g.countries].map((c) => [roll(), c] as const).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
        for (const c of order) {
          if (plan.size === warsWanted || taken.has(c.data.id)) continue;
          const target = [...c.landNeighbours, ...c.seaNeighbours].map((n) => g.countries.find((x) => x.data.id === n.id) as CountryState)
            .find((x) => !taken.has(x.data.id) && x.gdp < c.gdp && x.gdp > c.gdp / 2 && declareRefusal(g, c.data.id, x.data.id) === '');
          if (target === undefined) continue;
          plan.set(c.data.id, target.data.id);
          taken.add(c.data.id).add(target.data.id);
          inWar.set(c.data.id, target.data.id);
        }
      }
      return (id) => plan.get(id) ?? null;
    };
  }
  const game = playedGame(testSeed, true, 2, own, { settings: s, systems });
  const g = game.state;
  const n: Numbers = { migrants: 0, turnedAway: 0, highestArrivals: 0, revolts: 0, ended: 0, byCapital: 0, tribute: 0, warYears: 0, conquerorRevolts: 0, slowest: 0, absorbed: 0, debts: 0, missedInstalments: 0, firstBomb: 0, owners50: 0, owners75: 0, owners: 0, everOwners: 0, strikes: 0, answers: 0, bombsFell: 0, bombDead: 0, bombDestroyed: 0, worstHarvest: 1, worstHunger: 0, bombWars: 0, bombWarsWon: 0, left25: 0, left50: 0, left75: 0 };
  let years = 0; // of all countries, from year 2
  // For blocks: years and attacks of small countries with [1] and without [0] a Military alliance, how their wars as the attacked ended, and the size of the wars.
  const lived = [0, 0, 0], attacked = [0, 0, 0], defended = [0, 0, 0], fell = [0, 0, 0]; // [2] = with a protector
  Object.assign(n, { vassalsBegun: 0, vassalsUnpaid: 0, vassalsMost: 0, vassalYears: 0, fees: 0, vassalAttacks: 0, surplusWorth: 0, surplusPaid: 0, foodWorth: 0, foodPaid: 0, vassalIncome: 0, vassalGdp: 0, bossIncome: 0 });
  const going = new Map<string, { defender: string; with: number; beside: number }>();
  Object.assign(n, { defeats: 0, lessons: 0, together: 0, landless: 0, gaveUp: 0, longWars: 0 });
  Object.assign(n, { uprisings: 0, fightersMost: 0, uprisingsLost: 0, uprisingYears: 0, uprisingDead: 0, unitsLostAtHome: 0, freed: 0, mostRising: 0, risingShare: 0 });
  Object.assign(n, { mostEnemies: 0, atWar: 0, helpers: 0, biggest: 0, longest: 0, asked: 0, saidNo: 0, supported: 0, supportedWon: 0, smallWith: 0, smallWithWon: 0 });
  const lists = { score: { before: [] as number[], kept: 0, empty: 0, changes: 0, leaders: new Set<number>() }, gdp: { before: [] as number[], kept: 0, empty: 0, changes: 0, leaders: new Set<number>() } };
  const science: number[] = ids.map(() => 0);
  const owners = new Set<string>();
  const struck = new Map<string, string>(); // wars in which a bomb was used first, and by whom
  // For all: conquests by war by the size of the two (GDP of the year before), years and conquests of small and large countries, spies.
  const lastGdp = new Map<string, number>();
  const age = [0, 0], taken = [0, 0];
  Object.assign(n, { byWar: 0, byTwice: 0, byFive: 0, bySmaller: 0, bigGotSmall: 0, thefts: 0, civilOwners: 0, militaryOwners: 0, otherAllies: 0, survivalStrikes: 0 });
  const large10 = bySize.slice(0, 10);
  const union = europe.filter((id) => ids.includes(id));
  if (union.length !== 24) throw new Error('unknown countries of the European Union');
  const shareOf = (list: readonly string[]): number => g.countries.filter((c) => list.includes(c.data.id)).reduce((a, c) => a + c.gdp, 0) / g.countries.reduce((a, c) => a + c.gdp, 0);
  for (let t = 1; t <= job.turns; t++) {
    if (all) for (const c of g.countries) { lastGdp.set(c.data.id, c.gdp); if (t >= s.war.firstTurn) age[small.has(c.data.id) ? 1 : 0]++; }
    const revolts = new Map(g.countries.map((c) => [c.data.id, c.revolt]));
    const started = performance.now();
    const before = blocks ? new Map(g.countries.map((c) => [c.data.id, protectorOf(g, c.data.id) !== null ? 2 : allyOf(g, c.data.id, 'military') !== null ? 1 : 0])) : null;
    game.play();
    history.observe(t, g);
    if (before !== null) {
      if (t >= s.war.firstTurn) for (const [id, status] of before) if (small.has(id)) lived[status]++;
      for (const [key, w] of Object.entries(g.wars)) if (w.sinceTurn === t) {
        if (Object.values(g.wars).some((x) => x !== w && x.defender === w.defender)) n.together++;
        const status = before.get(w.defender) ?? 0;
        n.helpers += w.helping;
        if (w.supporting === 1 && before.get(w.supporter) === 2) n.vassalAttacks++;
        n.supported += w.supporting;
        if (small.has(w.defender)) n.smallWith += w.supporting;
        going.set(key, { defender: w.defender, with: status, beside: w.supporting });
        if (small.has(w.defender)) attacked[status]++;
      }
      for (const [key, x] of [...going]) if (g.wars[key] === undefined) {
        going.delete(key);
        const taken = g.conquered[x.defender];
        if (x.beside === 1 && taken?.turn === t && taken.byWar === 1) { n.supportedWon++; if (small.has(x.defender)) n.smallWithWon++; }
        if (small.has(x.defender)) { defended[x.with]++; if (g.conquered[x.defender]?.turn === t && g.conquered[x.defender].byWar === 1) fell[x.with]++; }
      }
      for (const e of g.calcLog.entries) if (e.turn === t) {
        if (e.rule === 'vassalAnswer' && e.result.agreed === 1) n.vassalsBegun++;
        else if (e.rule === 'vassalFee') { n.vassalYears++; n.fees += e.result.paid; if (e.result.paid < e.result.due) n.vassalsUnpaid++; }
        else if (e.inputs.priceShare !== undefined) { const food = e.rule === 'foodTrade'; n[food ? 'foodWorth' : 'surplusWorth'] += e.result.worldValue; n[food ? 'foodPaid' : 'surplusPaid'] += e.result.paid; }
      }
      for (const c of g.countries) {
        if (protectorOf(g, c.data.id) !== null) { n.vassalIncome += c.nationalIncome; n.vassalGdp += c.gdp; }
        if (vassalsOf(g, c.data.id).length > 0) n.bossIncome += c.nationalIncome;
      }
      for (const c of g.countries) n.vassalsMost = Math.max(n.vassalsMost, vassalsOf(g, c.data.id).length);
      if (t === job.turns >> 1) n.vassals50 = vassalages(g).length / g.countries.length;
      // Countries that fight in one connected war.
      const groups = new Map<string, Set<string>>();
      for (const w of Object.values(g.wars)) {
        const all = new Set([w.attacker, w.defender, helperOf(w), supporterOf(w)].filter((x) => x !== '').flatMap((x) => [x, ...(groups.get(x) ?? [])]));
        for (const x of all) groups.set(x, all);
      }
      n.biggest = Math.max(n.biggest, ...[...groups.values()].map((x) => x.size));
      n.atWar += groups.size / g.countries.length / job.turns;
      for (const c of g.countries) n.mostEnemies = Math.max(n.mostEnemies, frontsOf(g, c.data.id).filter((f) => f.side < 2).length);
      if (t === job.turns >> 1) n.small50 = g.countries.filter((c) => small.has(c.data.id)).length;
      if (t === job.turns >> 1) n.allies50 = g.countries.filter((c) => allyOf(g, c.data.id, 'military') !== null).length / g.countries.length;
    }
    n.slowest = Math.max(n.slowest, performance.now() - started);
    for (const c of g.countries) if (c.revolt === 1 && revolts.get(c.data.id) === 0) { n.revolts++; if (regionsOf(g, c.data.id).length > 0) n.conquerorRevolts++; }
    if (t > 1) years += g.countries.length;
    for (const e of g.calcLog.entries) {
      if (e.turn !== g.turn - 1) continue;
      if (e.rule === 'immigration') {
        n.migrants += e.result.immigrants;
        n.highestArrivals = Math.max(n.highestArrivals, e.result.immigrants / e.inputs.population);
      } else if (e.rule === 'emigration') n.turnedAway += e.result.stayHome ?? 0;
      else if (e.rule === 'loanMissed') n.missedInstalments++;
      else if (e.rule === 'warAnswer' && e.result.yes !== undefined) { n.asked++; if (e.result.yes === 0) n.saidNo++; } else if (e.rule === 'warDefeat') n.defeats += e.result.lost;
      else if (e.rule === 'warLesson') n.lessons++;
      else if (e.rule === 'armyGivesUp') n.gaveUp++;
      else if (e.rule === 'uprising') { if (e.inputs.fightersBefore === 0 && e.result.fighters > 0) { n.uprisings++; n.fightersMost = Math.max(n.fightersMost, e.result.fighters); } else if (e.result.rest === s.war.uprising.restTurns && e.inputs.yearsBefore > 0) n.uprisingsLost++; }
      else if (e.rule === 'uprisingBattle') { n.uprisingYears++; n.uprisingDead += e.result.fightersLost + e.result.dead; n.unitsLostAtHome += e.result.unitsLost; } else if (e.rule === 'freedom') n.freed++;
      else if (e.rule === conquestRule && e.inputs.missed !== undefined) n.absorbed++;
      else if (e.rule === 'peace' || e.rule === conquestRule) {
        if (e.rule === conquestRule && Math.abs(e.inputs.front ?? 1) < 0.01) n.landless++;
        if (e.rule === conquestRule) n.byCapital++;
        else if (e.result.tribute === 1) n.tribute++;
      }
    }
    for (const e of g.calcLog.entries) if (e.turn === g.turn - 1 && e.rule === conquestRule) n.debts += e.result.debts ?? 0;
    if (all) {
      for (const [id, x] of Object.entries(g.conquered)) if (x.turn === t && x.byWar === 1 && lastGdp.has(id)) {
        const times = (lastGdp.get(x.conqueror) ?? 0) / Math.max(1, lastGdp.get(id) ?? 0);
        n.byWar++; if (times >= 2) n.byTwice++; if (times >= 5) n.byFive++; if (times < 1) n.bySmaller++;
        taken[small.has(id) ? 1 : 0]++;
        if (small.has(id) && large10.includes(x.conqueror)) n.bigGotSmall++;
      }
      for (const e of g.calcLog.entries) if (e.turn === t) { if (e.rule === 'spyTheft' && e.result.refused !== 1) n.thefts++; else if (e.rule === 'atomicStrike' && e.result.survival === 1) n.survivalStrikes++; }
      if (t === 10) { n.small10 = shareOf([...small]); n.union10 = shareOf(union); n.large10 = shareOf(large10); }
    }
    let hungry = 0;
    for (const c of g.countries) {
      if (c.atomicBombs > 0) { owners.add(c.data.id); if (n.firstBomb === 0) n.firstBomb = t; }
      n.worstHarvest = Math.min(n.worstHarvest, c.harvest);
      hungry += c.food.shortage * people(c);
    }
    n.worstHunger = Math.max(n.worstHunger, hungry / g.countries.reduce((a, c) => a + people(c), 0));
    const have = g.countries.filter((c) => c.atomicBombs > 0).length;
    if (t === job.turns >> 1) n.owners50 = have;
    if (t === (3 * job.turns) >> 2) n.owners75 = have;
    n.owners = have;
    for (const e of g.calcLog.entries) {
      if (e.turn !== g.turn - 1) continue;
      if (e.rule === 'atomicStrike') {
        if (e.result.answer === 1) n.answers++; else { n.strikes++; const pair = [e.subject, (e.note as string).slice(3)].sort().join('|'); if (!struck.has(pair)) struck.set(pair, e.subject); }
        n.bombsFell += e.result.arrived;
      } else if (e.rule === 'atomicDamage') { n.bombDead += e.result.dead; n.bombDestroyed += e.result.destroyed; }
    }
    for (const [loser, x] of Object.entries(g.conquered)) if (x.turn === g.turn - 1 && struck.get([loser, x.conqueror].sort().join('|')) === x.conqueror) n.bombWarsWon++;
    const rising = g.countries.map((c) => risingIn(g, c.data.id).length);
    n.mostRising = Math.max(n.mostRising, ...rising);
    n.risingShare += rising.reduce((a, x) => a + x, 0) / Math.max(1, Object.keys(g.conquered).length) / job.turns;
    if (t === job.turns >> 2) n.left25 = g.countries.length;
    if (t === job.turns >> 1) n.left50 = g.countries.length;
    if (t === (3 * job.turns) >> 2) n.left75 = g.countries.length;
    const ranks = trialRanking(g);
    const byScore = ids.map(() => 0);
    for (const x of ranks) byScore[ids.indexOf(x.id)] = x.place;
    const byGdp = ids.map(() => 0); // 0 = conquered
    placesOf(g.countries.map((c) => c.gdp)).forEach((place, i) => { byGdp[ids.indexOf(g.countries[i].data.id)] = place; });
    const now = { score: byScore, gdp: byGdp };
    for (const k of ['score', 'gdp'] as const) {
      const l = lists[k];
      l.leaders.add(now[k].indexOf(1));
      if (t > 1) {
        if (l.before.indexOf(1) !== now[k].indexOf(1)) l.changes++;
        g.countries.forEach((c) => {
          const i = ids.indexOf(c.data.id);
          if (l.before[i] !== now[k][i]) return;
          l.kept++;
          if (c.science === science[i] && c.revolt === 0 && c.food.shortage < s.happiness.foodCapFrom) l.empty++;
        });
      }
      l.before = now[k];
    }
    for (const c of g.countries) science[ids.indexOf(c.data.id)] = c.science;
  }
  Object.assign(n, {
    wars: history.accepted, refusedWars: history.refused, attempts: history.accepted + history.refused,
    longest: history.longest, ended: history.ended, warYears: history.years, longWars: history.overFive,
    lost: history.losses(job.turns), smallLost: history.losses(job.turns, small),
    lost49: history.losses(49), smallLost49: history.losses(49, small),
    lost50: history.losses(50), smallLost50: history.losses(50, small),
  });
  if (blocks) {
    const gdpOf = new Map(g.countries.map((c) => [c.data.id, c.gdp]));
    const all = g.countries.reduce((a, c) => a + c.gdp, 0);
    n.pair = Math.max(...g.countries.map((c) => c.gdp + (gdpOf.get(allyOf(g, c.data.id, 'military') ?? '') ?? 0))) / all;
    n.allies = g.countries.filter((c) => allyOf(g, c.data.id, 'military') !== null).length / g.countries.length;
    n.smallLeft = g.countries.filter((c) => small.has(c.data.id)).length;
    n.averageWar = n.warYears / Math.max(1, n.ended);
    n.bloc = Math.max(...g.countries.map((c) => c.gdp + vassalsOf(g, c.data.id).reduce((a, v) => a + (gdpOf.get(v) ?? 0), 0))) / all;
    n.vassalsEnd = vassalages(g).length / g.countries.length;
    n.feeShare = n.fees / Math.max(1, n.vassalIncome);
    n.lostSales = (n.surplusWorth - n.surplusPaid) / Math.max(1, n.vassalIncome);
    n.lostFood = (n.foodWorth - n.foodPaid) / Math.max(1, n.vassalGdp);
    n.savedSales = (n.surplusWorth - n.surplusPaid) / Math.max(1, n.bossIncome);
    for (const i of [0, 1, 2]) Object.assign(n, { [`lived${i}`]: lived[i] / Math.max(1, lived[0] + lived[1] + lived[2]), [`attacked${i}`]: (100 * attacked[i]) / Math.max(1, lived[i]), [`fell${i}`]: fell[i] / Math.max(1, defended[i]), [`lost${i}`]: (100 * fell[i]) / Math.max(1, lived[i]) });
  }
  if (all) {
    const at = new Map(trialRanking(g).map((x) => [x.id, x.place]));
    const here = (list: readonly string[]): number => list.filter((id) => at.has(id)).length;
    Object.assign(n, { lost100large: (100 * taken[0]) / Math.max(1, age[0]), lost100small: (100 * taken[1]) / Math.max(1, age[1]), smallHere: here([...small]), smallShare: shareOf([...small]), largeHere: here(large10), largeShare: shareOf(large10),
      unionHere: here(union), unionShare: shareOf(union), unionByOthers: union.filter((id) => g.conquered[id] !== undefined && !union.includes(g.conquered[id].by)).length,
      civilOwners: g.countries.filter((c) => c.civilSatellites > 0).length, militaryOwners: g.countries.filter((c) => c.milSatellites > 0).length, otherAllies: g.countries.filter((c) => allyOf(g, c.data.id, 'research') !== null || allyOf(g, c.data.id, 'trade') !== null).length / g.countries.length });
    systemKeys.forEach((k, i) => {
      const mine = ids.filter((_, j) => j % 6 === i);
      const left = mine.filter((id) => at.has(id));
      n[`left${k}`] = left.length / mine.length;
      n[`place${k}`] = relativePlace(left, at);
    });
  }
  n.everOwners = owners.size;
  n.bombWars = struck.size;
  const left = g.countries.map((c) => ids.indexOf(c.data.id));
  const sizes = placesOf(left.map((i) => people(start[i])));
  for (const k of ['score', 'gdp'] as const) {
    const l = lists[k];
    Object.assign(n, { [`${k}Kept`]: l.kept / years, [`${k}Empty`]: l.empty / years, [`${k}Changes`]: l.changes, [`${k}Leaders`]: l.leaders.size,
      [`${k}Small`]: ids.filter((id, i) => small.has(id) && l.before[i] > 0 && l.before[i] <= 10).length, [`${k}Link`]: link(sizes, left.map((i) => l.before[i])) });
  }
  const gdp = g.countries.map((c) => c.gdp);
  const world = gdp.reduce((a, b) => a + b, 0);
  const mood = g.countries.map((c) => c.happiness).sort((a, b) => a - b);
  const fought = [...inWar].flat().map((id) => heirOf(g, id));
  const conquerors = g.countries.filter((c) => regionsOf(g, c.data.id).length > 0);
  Object.assign(n, { world, population: g.countries.reduce((a, c) => a + people(c), 0), largest: Math.max(...gdp) / world, happy: mood.filter((h) => h > 20).length, lowest: mood[0], middle: (mood[(mood.length - 1) >> 1] + mood[mood.length >> 1]) / 2, highest: mood[mood.length - 1],
    conquerors: conquerors.length, mostRegions: Math.max(0, ...conquerors.map((c) => regionsOf(g, c.data.id).length)), conquerorMood: conquerors.reduce((a, c) => a + c.happiness, 0) / Math.max(1, conquerors.length),
    overshadowed: g.countries.filter((c) => [...c.landNeighbours, ...c.seaNeighbours].some((x) => (g.countries.find((o) => o.data.id === x.id) as CountryState).gdp >= 2 * c.gdp)).length,
    left: g.countries.length, people: Math.max(...g.countries.map(people)) / g.countries.reduce((a, c) => a + people(c), 0), stillFighting: Object.keys(g.wars).length, foughtGdp: g.countries.filter((c) => fought.includes(c.data.id)).reduce((a, c) => a + c.gdp, 0) / world });
  if (job.kind === 'normal') for (const ratio of [1, 1.5, 2]) n[`single${ratio}`] = singleWars(g, ratio);
  return { numbers: n, places: Object.fromEntries(ids.map((id, i) => [id, lists.score.before[i]])) };
}

if (process.send !== undefined) {
  process.once('message', (job: Job) => {
    (process.send as NonNullable<typeof process.send>)(measure(job), () => process.exit(0));
  });
} else {
  const words = process.argv.slice(2);
  const option = (name: string, normal: string): string => words.find((w) => w.startsWith(`--${name}=`))?.split('=')[1] ?? normal;
  const versions = words.filter((w) => !w.startsWith('--'));
  if (versions.length === 0) versions.push('now');
  versions.forEach(changed); // stops at a wrong setting before anything is played
  const [turns, runs] = [Number(option('turns', '40')), Number(option('runs', '2'))];
  const only = option('only', 'normal,good,mixed,wars').split(',') as Kind[];
  const jobs: Job[] = versions.flatMap((version) => only.flatMap((kind) => Array.from({ length: runs }, (_, run) => ({ version, kind, run, turns }))));
  const results = new Map<Job, Result>();
  const waiting = [...jobs];
  const play = (job: Job): Promise<void> => new Promise((done, failed) => {
    const child = fork(fileURLToPath(import.meta.url));
    child.once('message', (r: Result) => { results.set(job, r); });
    child.once('exit', () => (results.has(job) ? done() : failed(new Error(`${job.version} ${job.kind} ${job.run} stopped`))));
    child.send(job);
  });
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
    for (let job = waiting.shift(); job !== undefined; job = waiting.shift()) await play(job);
  }));
  const share = (x: number): string => `${(100 * x).toFixed(1)}%`;
  const whole = (x: number): string => String(Math.round(x));
  const one = (x: number): string => x.toFixed(1);
  const rows: [Kind, string, string, (x: number) => string][] = [
    ['normal', 'scoreKept', 'keeps its place', share], ['normal', 'scoreEmpty', 'empty years', share], ['normal', 'scoreChanges', 'lead changes', whole], ['normal', 'scoreLeaders', 'different leaders', whole],
    ['normal', 'scoreSmall', 'small countries in the top 10', whole], ['normal', 'scoreLink', 'link population and place', (x) => x.toFixed(2)], ['good', 'gains', 'places gained by good play', one],
    ['normal', 'gdpKept', 'by GDP: keeps its place', share], ['normal', 'gdpEmpty', 'by GDP: empty years', share], ['normal', 'gdpChanges', 'by GDP: lead changes', whole], ['normal', 'gdpLink', 'by GDP: link population and place', (x) => x.toFixed(2)],
    ['normal', 'world', 'world GDP, billion', (x) => whole(x / 1e9)], ['normal', 'population', 'population, million', (x) => whole(x / 1e6)], ['normal', 'largest', 'largest country, share of GDP', share], ['normal', 'overshadowed', 'with a neighbour of twice their GDP', whole],
    ['normal', 'lowest', 'happiness, lowest', one], ['normal', 'middle', 'happiness, middle', one], ['normal', 'highest', 'happiness, highest', one], ['normal', 'happy', 'countries above +20', whole], ['normal', 'revolts', 'revolts', whole],
    ['normal', 'single1', 'single wars won, equal money', share], ['normal', 'single1.5', 'single wars won, 1.5 times', share], ['normal', 'single2', 'single wars won, twice', share],
    ['mixed', 'migrants', 'mixed: migrants, million', (x) => one(x / 1e6)], ['mixed', 'turnedAway', 'mixed: found no place, million', (x) => one(x / 1e6)], ['mixed', 'highestArrivals', 'mixed: most arrivals in a year', share], ['mixed', 'revolts', 'mixed: revolts', whole], ['mixed', 'happy', 'mixed: countries above +20', whole],
    ['mixed', 'scoreEmpty', 'mixed: empty years', share], ['mixed', 'scoreChanges', 'mixed: lead changes', whole], ['mixed', 'world', 'mixed: world GDP, billion', (x) => whole(x / 1e9)],
    ['wars', 'scoreEmpty', 'wars: empty years', share], ['wars', 'scoreChanges', 'wars: lead changes', whole], ['wars', 'scoreLeaders', 'wars: different leaders', whole], ['wars', 'scoreSmall', 'wars: small countries in the top 10', whole], ['wars', 'scoreLink', 'wars: link population and place', (x) => x.toFixed(2)],
    ['wars', 'largest', 'wars: largest country, share of GDP', share], ['wars', 'mostRegions', 'wars: most regions of one country', whole], ['wars', 'conquerorMood', 'wars: happiness of conquerors at the end', one], ['wars', 'revolts', 'wars: revolts', whole], ['wars', 'conquerorRevolts', 'wars: revolts of conquerors', whole], ['wars', 'slowest', 'wars: slowest turn, ms', whole],
    ['wars', 'wars', 'wars: declared', whole], ['wars', 'byCapital', 'wars: ended by a capital', whole], ['wars', 'tribute', 'wars: with tribute', whole], ['wars', 'ended', 'wars: ended', whole], ['wars', 'stillFighting', 'wars: still fighting', whole], ['wars', 'warYears', 'wars: years, all together', whole], ['wars', 'foughtGdp', 'wars: GDP share of those that fought', share], ['wars', 'world', 'wars: world GDP, billion', (x) => whole(x / 1e9)],
    ['rounds', 'wars', 'rounds: wars declared', whole], ['rounds', 'byCapital', 'rounds: conquered', whole], ['rounds', 'tribute', 'rounds: peace with tribute', whole], ['rounds', 'missedInstalments', 'rounds: missed instalments', whole], ['rounds', 'absorbed', 'rounds: absorbed', whole],
    ['rounds', 'debts', 'rounds: debts taken over, billion', (x) => one(x / 1e9)], ['rounds', 'left25', 'rounds: countries left after a quarter', whole], ['rounds', 'left50', 'rounds: after half', whole], ['rounds', 'left75', 'rounds: after three quarters', whole], ['rounds', 'left', 'rounds: at the end', whole],
    ['rounds', 'largest', 'rounds: largest country, share of GDP', share], ['rounds', 'people', 'rounds: largest country, share of people', share], ['rounds', 'mostRegions', 'rounds: most regions of one country', whole], ['rounds', 'conquerors', 'rounds: conquerors at the end', whole],
    ['rounds', 'conquerorMood', 'rounds: happiness of conquerors at the end', one], ['rounds', 'revolts', 'rounds: revolts', whole], ['rounds', 'conquerorRevolts', 'rounds: revolts of conquerors', whole], ['rounds', 'scoreEmpty', 'rounds: empty years', share],
    ['rounds', 'scoreChanges', 'rounds: lead changes', whole], ['rounds', 'scoreLeaders', 'rounds: different leaders', whole], ['rounds', 'scoreSmall', 'rounds: small countries in the top 10', whole], ['rounds', 'scoreLink', 'rounds: link population and place', (x) => x.toFixed(2)],
    ['rounds', 'world', 'rounds: world GDP, billion', (x) => whole(x / 1e9)], ['rounds', 'population', 'rounds: population, million', (x) => whole(x / 1e6)],
  ];
  const bombRows: [string, string, (x: number) => string][] = [
    ['firstBomb', 'first bomb in turn (0 = never)', whole], ['owners50', 'countries with bombs at half', whole], ['owners75', 'at three quarters', whole], ['owners', 'at the end', whole], ['everOwners', 'countries that ever had one', whole],
    ['strikes', 'first strikes', whole], ['answers', 'answers', whole], ['bombsFell', 'bombs that arrived', whole], ['bombWars', 'wars with a strike', whole], ['bombWarsWon', 'of them conquered by the first striker', whole],
    ['bombDead', 'killed by bombs, million', (x) => one(x / 1e6)], ['bombDestroyed', 'machines destroyed, billion', (x) => whole(x / 1e9)], ['worstHarvest', 'worst harvest of the world', share], ['worstHunger', 'most food missing in the world', (x) => `${(100 * x).toFixed(2)}%`],
  ];
  const defeatRows = (kind: 'wars' | 'rounds'): typeof rows => [[kind, 'defeats', `${kind}: lost by the attacker`, whole], [kind, 'lessons', `${kind}: attacked countries that learned`, whole], [kind, 'gaveUp', `${kind}: armies that gave up`, whole], [kind, 'longWars', `${kind}: ended after more than 5 years`, whole]];
  const uprisingRows = (kind: 'wars' | 'rounds'): typeof rows => [[kind, 'uprisings', `${kind}: uprisings`, whole], [kind, 'freed', `${kind}: of them won (a free country again)`, whole], [kind, 'uprisingsLost', `${kind}: of them lost`, whole], [kind, 'uprisingYears', `${kind}: years of all uprisings`, whole],
    [kind, 'risingShare', `${kind}: share of the regions that fight, average`, share], [kind, 'mostRising', `${kind}: most uprisings in one country at once`, whole], [kind, 'uprisingDead', `${kind}: killed in uprisings, million`, (x) => one(x / 1e6)]];
  rows.push(...defeatRows('wars'), ...defeatRows('rounds'), ...uprisingRows('wars'), ...uprisingRows('rounds'));
  for (const kind of ['wars', 'rounds'] as const) {
    rows.push([kind, 'attempts', `${kind}: declaration orders`, whole], [kind, 'refusedWars', `${kind}: declarations refused`, whole],
      [kind, 'lost', `${kind}: distinct countries ever conquered`, whole], [kind, 'smallLost', `${kind}: of them small`, whole]);
    for (const t of [49, 50]) if (turns >= t) rows.push([kind, `lost${t}`, `${kind}: distinct losses through turn ${t}`, whole],
      [kind, `smallLost${t}`, `${kind}: small losses through turn ${t}`, whole]);
  }
  const forRounds = rows.filter(([kind]) => kind === 'rounds');
  const blockRows: [string, string, (x: number) => string][] = [
    ['together', 'attacks on a country that another one attacks', whole], ['landless', 'conquered by one that holds no land', whole],
    ['allies50', 'countries with a Military alliance at half', share], ['allies', 'at the end', share], ['helpers', 'wars that a helper joined', whole], ['lived1', 'years of small countries with an ally', share],
    ['attacked0', 'attacks in 100 years, small, no ally', one], ['attacked1', 'the same, with an ally', one], ['fell0', 'small with no protection at start: conquered', share], ['fell1', 'small with ally at start: conquered', share], ['lost0', 'conquered in 100 years, small, no ally', (x) => x.toFixed(2)], ['lost1', 'the same, with an ally', (x) => x.toFixed(2)],
    ['vassals50', 'countries with a protector at half', share], ['vassalsEnd', 'countries with a protector at the end', share], ['vassalsBegun', 'vassalages begun', whole], ['vassalYears', 'years of all vassalages', whole], ['vassalsUnpaid', 'ended because of the fee', whole], ['vassalsMost', 'most vassals of one country', whole], ['bloc', 'largest country with its vassals, share of GDP', share],
    ['lived2', 'years of small countries with a protector', share], ['attacked2', 'attacks in 100 years, small, with a protector', one], ['fell2', 'small with protector at start: conquered', share], ['lost2', 'conquered in 100 years, small, with a protector', (x) => x.toFixed(2)], ['vassalAttacks', 'attacks of a protector with a vassal', whole], ['fees', 'fees, billion', (x) => one(x / 1e9)], ['feeShare', 'fees, share of the national income of the vassals', share],
    ['surplusWorth', 'surplus bought by protectors, at the world price, billion', (x) => one(x / 1e9)], ['lostSales', 'half price: cost of the vassals, share of their national income', share], ['savedSales', 'the same, share of the national income of the protectors', share], ['lostFood', 'half price for food: share of the GDP of the vassals', share],
    ['asked', 'questions to an ally answered', whole], ['saidNo', 'of them with no', whole], ['supported', 'attacks of two allies', whole], ['supportedWon', 'of them conquered the country', whole], ['smallWith', 'attacks of two allies on a small country', whole], ['smallWithWon', 'of them conquered it', whole],
    ['small50', 'small countries left at half', whole], ['smallLeft', 'small countries left (of 70)', whole], ['averageWar', 'years of a war, average', one], ['longest', 'longest war', whole], ['atWar', 'countries at war, average', share], ['biggest', 'most countries in connected wars', whole], ['mostEnemies', 'most wars of one country', whole], ['pair', 'largest country with its ally, share of GDP', share],
  ];
  for (const kind of ['blocks', 'resale', 'all'] as const) rows.push(...blockRows.map(([key, name, text]): (typeof rows)[number] => [kind, key, `${kind}: ${name}`, text]), ...forRounds.map(([, key, name, text]): (typeof rows)[number] => [kind, key, name.replace('rounds', kind), text]));
  for (const kind of ['deter', 'strike'] as const) {
    rows.push(...bombRows.map(([key, name, text]): (typeof rows)[number] => [kind, key, `${kind}: ${name}`, text]), ...forRounds.map(([, key, name, text]): (typeof rows)[number] => [kind, key, name.replace('rounds', kind), text]));
  }
  const allRows: [string, string, (x: number) => string][] = [
    ['byWar', 'conquests by war', whole], ['byTwice', 'of them by a country with at least twice the GDP', whole], ['byFive', 'at least five times', whole], ['bySmaller', 'by a country with less GDP', whole], ['bigGotSmall', 'small countries conquered by one of the 10 largest', whole],
    ['lost100large', 'conquered by war in 100 years, larger half', (x) => x.toFixed(2)], ['lost100small', 'the same, smaller half', (x) => x.toFixed(2)], ['smallHere', 'small countries left (of 70)', whole], ['small10', 'smaller half, share of GDP on turn 10', share], ['smallShare', 'the same at the end', share],
    ['largeHere', 'the 10 largest: left', whole], ['large10', 'their share of GDP on turn 10', share], ['largeShare', 'the same at the end', share],
    ['unionHere', 'European Union: left (of 24)', whole], ['unionByOthers', 'part of a country outside it', whole], ['union10', 'its share of GDP on turn 10', share], ['unionShare', 'the same at the end', share],
    ['thefts', 'levels stolen by spies', whole], ['otherAllies', 'countries with a Research or Trade alliance at the end', share], ['militaryOwners', 'countries with military satellites', whole], ['civilOwners', 'with civil satellites', whole], ['survivalStrikes', 'strikes as a last stand', whole],
    ...systemKeys.flatMap((k): [string, string, (x: number) => string][] => [[`left${k}`, `${k}: countries left`, share], [`place${k}`, `${k}: average place, 0% = first`, share]]),
  ];
  rows.push(...allRows.map(([key, name, text]): (typeof rows)[number] => ['all', key, `all: ${name}`, text]), ...bombRows.map(([key, name, text]): (typeof rows)[number] => ['all', key, `all: ${name}`, text]));
  const mean = words.includes('--mean');
  const wellPlaced = Object.keys(jobs.length > 0 ? results.get(jobs[0])?.places ?? {} : {});
  const bySize = newGame(testSeed).countries.slice().sort((a, b) => people(b) - people(a)).map((c) => c.data.id).filter((_, i) => i % 10 === 5);
  if (only.includes('good') && only.includes('normal') && wellPlaced.length > 0) {
    for (const j of jobs) {
      if (j.kind !== 'good') continue;
      const plain = results.get(jobs.find((x) => x.version === j.version && x.kind === 'normal' && x.run === j.run) as Job) as Result;
      const well = results.get(j) as Result;
      well.numbers.gains = bySize.reduce((n, id) => n + plain.places[id] - well.places[id], 0) / bySize.length;
    }
  }
  console.log(`| ${turns} turns, ${mean ? `average of ${runs} runs (lowest to highest)` : 'every run'} | ${versions.map((v) => v.split(':')[0]).join(' | ')} |`);
  console.log(`|---|${versions.map(() => '---|').join('')}`);
  for (const [kind, key, name, text] of rows) {
    if (!only.includes(kind) || (key === 'gains' && !only.includes('normal'))) continue;
    const cells = versions.map((v) => jobs.filter((j) => j.version === v && j.kind === kind).map((j) => (results.get(j) as Result).numbers[key])).map((list) => (list.some((x) => !Number.isFinite(x)) && mean ? 'n/a' : mean && list.length > 1 ? `${text(list.reduce((a, b) => a + b, 0) / list.length)} (${text(Math.min(...list))} to ${text(Math.max(...list))})` : list.map((x) => Number.isFinite(x) ? text(x) : 'n/a').join(' / ')));
    console.log(`| ${name} | ${cells.join(' | ')} |`);
  }
}
