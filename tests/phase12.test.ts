// Phase 12 step 13: the acceptance check of the military phase (Part XIII; sections 8, 11, 13, 17, 21 to 29, 47 to 49).
// - No starting military: whatever the system, nobody begins with an army, and without orders nobody ever has one; no war before turn 11.
// - Every action has a measurable cost: the same year is played twice, with and without one action; the difference must be the cost of the rules, worked
//   out here with the numbers of the concept. Every rule that the military files can log belongs to one of these actions, or to what only follows from them.
// All tools in one game with its own books of every army: phase12-game.test.ts. Each rule in detail: the tests of each step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';
import type { AllianceType } from '../src/game/alliance-terms.ts';
import { allianceStage, type AllianceOrdersOf } from '../src/game/alliances.ts';
import { borderStage } from '../src/game/borders.ts';
import { retaliationStage, type RetaliationOrdersOf } from '../src/game/bombs.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import type { CalcEntry } from '../src/game/calclog.ts';
import { civilSatelliteStage } from '../src/game/civil-satellites.ts';
import { agreementStage } from '../src/game/agreements.ts';
import { dealStage } from '../src/game/deals.ts';
import { departmentStage, type ShareOrder } from '../src/game/departments.ts';
import { diplomacyShareStage, diplomacyStage } from '../src/game/diplomacy.ts';
import { forceShareStage, upkeepStage, type ForceOrdersOf } from '../src/game/forces.ts';
import { loanPaymentStage, loanStage } from '../src/game/loans.ts';
import { peaceStage, tributeStage, type PeaceOrdersOf } from '../src/game/peace.ts';
import { sanctionStage } from '../src/game/sanctions.ts';
import { satelliteStage, satelliteUpkeepStage, type SatelliteOrdersOf } from '../src/game/satellites.ts';
import { scienceShareStage, type ScienceOrdersOf } from '../src/game/science.ts';
import { settings } from '../src/game/settings.ts';
import { sharesLeft, sharingStage, type SharingOrdersOf } from '../src/game/sharing.ts';
import { spyActionStage } from '../src/game/spy-actions.ts';
import { spyingShareStage, spyingStage } from '../src/game/spying.ts';
import { newGame, type GameState, type War } from '../src/game/state.ts';
import { systemStage } from '../src/game/systems.ts';
import { nextTurn, stages, type Stage, type StageName } from '../src/game/turn.ts';
import { garrisons, uprisingBattleStage, uprisingOrderStage, type UprisingOrdersOf } from '../src/game/uprisings.ts';
import { feeStage, vassalStage, type VassalOrdersOf } from '../src/game/vassals.ts';
import { questionStage, type QuestionOrdersOf } from '../src/game/war-questions.ts';
import { battleStage, declareStage, warOrderStage, type DeclareOrdersOf, type WarOrdersOf } from '../src/game/wars.ts';
import { forceKeys, militarySubBranches, systemKeys, type CountryState, type ForceKey, type ResourceKey, type SubBranchKey } from '../src/game/world-turn1.ts';

const get = (g: GameState, id: string): CountryState => { const c = g.countries.find((x) => x.data.id === id); assert.ok(c, id); return c; };
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const soldiers = (c: CountryState): number => c.jobs.unskilled.military + c.jobs.skilled.military + c.jobs.expert.military;
const close = (x: number, y: number, what: string, by = 1e-6): void => assert.ok(Math.abs(x - y) <= by * Math.max(1, Math.abs(y)), `${what}: ${x}, expected ${y}`);

/** Everything military that a country or the world can have, with the names of what is above 0. */
function military(g: GameState): string[] {
  const out: string[] = [];
  for (const c of g.countries) {
    const own: Record<string, number> = { ...c.forces, power: c.military, soldiers: soldiers(c), satellites: c.milSatellites, satellitesWanted: c.milSatelliteGoal, bombs: c.atomicBombs, bombsWanted: c.atomicBombGoal,
      defenceShare: c.departmentShares.defence, defenceBudget: c.budget.defence, plan: c.warPlan, warYears: c.warYears, defeatYears: c.defeatYears, retaliation: c.retaliation, split: Object.keys(c.forceShares).length,
      ...Object.fromEntries(militarySubBranches.map((k) => [`science ${k}`, (c.research.level[k] ?? 0) + (c.research.points[k] ?? 0) + (c.research.share[k] ?? 0)])) };
    for (const [k, n] of Object.entries(own)) if (n !== 0) out.push(`${c.data.id} ${k} ${n}`);
  }
  for (const k of ['wars', 'peaces', 'conquered', 'uprisings', 'vassals', 'warQuestions', 'alliances', 'satelliteShares', 'bombings'] as const) if (Object.keys(g[k]).length > 0) out.push(k);
  return out;
}

test('no starting military: under no system does anybody begin with an army, a military science, a war or a tie', () => {
  for (const system of systemKeys) for (const seed of [1, testSeed]) {
    const g = newGame(seed, settings, Object.fromEntries(newGame(1).countries.map((c) => [c.data.id, system])));
    assert.equal(g.countries.length, 140);
    assert.ok(g.countries.every((c) => c.system === system));
    assert.deepEqual(military(g), []);
  }
});

test('without military orders nobody has an army after 20 turns, and nothing military was logged or paid', () => {
  for (const plan of [true, false]) {
    const game = playedGame(testSeed, plan, 1);
    for (let t = 1; t <= 20; t++) {
      game.play();
      assert.deepEqual(military(game.state), [], `turn ${t}`);
      assert.deepEqual([...new Set(game.state.calcLog.entries.map((e) => e.rule))].filter((r) => files.has(r)), [], `turn ${t}`);
    }
  }
});

/** Orders of one year, by country. */
interface Year {
  shares?: Record<string, ShareOrder>; forces?: Record<string, Partial<Record<ForceKey, number>>>; satellites?: Record<string, number>; bombs?: Record<string, number>; retaliation?: Record<string, number>;
  science?: Record<string, Partial<Record<SubBranchKey, number>>>; war?: Record<string, ReturnType<WarOrdersOf>>; uprisings?: Record<string, ReturnType<UprisingOrdersOf>>; peace?: Record<string, ReturnType<PeaceOrdersOf>>;
  questions?: Record<string, ReturnType<QuestionOrdersOf>>; declare?: Record<string, string>; vassals?: Record<string, ReturnType<VassalOrdersOf>>; alliances?: Record<string, ReturnType<AllianceOrdersOf>>; sharing?: Record<string, ReturnType<SharingOrdersOf>>;
}

/** The normal stages of turn.ts with these orders. */
function withOrders(y: Year): Record<StageName, Stage> {
  const by = <T>(list: Record<string, T> | undefined) => (id: string): T | null => list?.[id] ?? null;
  return { ...stages,
    taxesAndBudget: (s) => {
      inflationStage(s); systemStage(s); borderStage(s); taxStage(s); loanPaymentStage(s); tributeStage(s); feeStage(s); upkeepStage(s); satelliteUpkeepStage(s);
      departmentStage(s, by(y.shares)); civilSatelliteStage(s); scienceShareStage(s, by(y.science) as ScienceOrdersOf); diplomacyShareStage(s); spyingShareStage(s);
      forceShareStage(s, by(y.forces) as ForceOrdersOf); satelliteStage(s, by(y.satellites) as SatelliteOrdersOf); satelliteStage(s, undefined, 'civil'); satelliteStage(s, by(y.bombs) as SatelliteOrdersOf, 'atomic');
      retaliationStage(s, by(y.retaliation) as RetaliationOrdersOf); warOrderStage(s, by(y.war)); uprisingOrderStage(s, by(y.uprisings));
    },
    internationalActions: (s) => {
      sanctionStage(s); peaceStage(s, by(y.peace)); questionStage(s, by(y.questions)); declareStage(s, by(y.declare) as DeclareOrdersOf); diplomacyStage(s); vassalStage(s, by(y.vassals)); allianceStage(s, by(y.alliances));
      sharingStage(s, by(y.sharing)); sharingStage(s, undefined, 'civil'); spyingStage(s); spyActionStage(s);
      const troops = garrisons(s);
      battleStage(s); uprisingBattleStage(s, troops); sharesLeft(s); agreementStage(s); dealStage(s); loanStage(s);
    } };
}

const A = 'france', B = 'spain', D = 'switzerland', E = 'germany';
/** The world of turn 13 after 12 years with the test plan, without any army. */
const early = playedGame(testSeed, true, 2);
for (let t = 1; t <= 12; t++) early.play();
const world = JSON.stringify(early.state);

/** Puts material into a country's stock before the first year. */
function store(g: GameState, id: string, r: ResourceKey, n: number): void {
  get(g, id).stocks[r] += n;
  g.ledger.outside[`outside.nature.${r}`] = (g.ledger.outside[`outside.nature.${r}`] ?? 0) - n;
}
function give(g: GameState, id: string, money: number): void {
  get(g, id).money += money;
  g.ledger.outside['outside.economy.money'] = (g.ledger.outside['outside.economy.money'] ?? 0) - money;
}
function level(g: GameState, id: string, add: Partial<Record<SubBranchKey, number>>): void {
  const c = get(g, id);
  for (const [k, n] of Object.entries(add) as [SubBranchKey, number][]) { c.science += n - (c.research.level[k] ?? 0); c.research.level[k] = n; }
}
/** An army with its soldiers, taken from services. */
function arm(g: GameState, id: string, forces: Partial<Record<ForceKey, number>>): void {
  const c = get(g, id);
  Object.assign(c.forces, forces);
  c.military = forceKeys.reduce((n, k) => n + c.forces[k], 0);
  const need = forceKeys.reduce((n, k) => n + c.forces[k] * SOLDIERS[k], 0) - c.jobs.unskilled.military;
  c.jobs.unskilled.military += need;
  c.jobs.unskilled.services -= need;
  assert.ok(c.jobs.unskilled.services > 0, `${id} has too few people for this army`);
}
function war(g: GameState, attacker: string, defender: string, more: Partial<War> = {}): void {
  g.wars[`${attacker}|${defender}`] = { attacker, defender, sinceTurn: g.turn - 1, status: 1, front: 0, winner: 0, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0, ...more };
}
function ally(g: GameState, a: string, b: string, type: AllianceType = 'military'): void {
  g.alliances[[a, b].sort().join('|')] = { type, proposedBy: a, proposedTurn: g.turn - 1, status: 2, ends: g.turn + 9, renewal: 0 };
  g.relations[[a, b].sort().join('|')] = 60;
}
function region(g: GameState, id: string, by: string, share: number, turn = g.turn - 1): void {
  g.conquered[id] = { by, conqueror: by, turn, byWar: 1, share } as GameState['conquered'][string];
}

// The numbers of the concept (sections 48 and 53), written here again.
const PRICE = { ground: 100_000, bombers: 100_000, drones: 50_000, airDefence: 50_000, destroyers: 100_000, battleships: 200_000, carriers: 200_000 };
const SOLDIERS = { ground: 10, bombers: 3, drones: 3, airDefence: 3, destroyers: 3, battleships: 6, carriers: 6 };
const MATERIALS: Record<ForceKey, Partial<Record<ResourceKey, number>>> = {
  ground: { ironOreKt: 2, oilKbd: 1 }, bombers: { bauxiteKt: 1, oilKbd: 1 }, drones: { rareEarthsT: 0.5, bauxiteKt: 0.5 }, airDefence: { bauxiteKt: 1, oilKbd: 1 },
  destroyers: { ironOreKt: 2, oilKbd: 1 }, battleships: { ironOreKt: 4, oilKbd: 2 }, carriers: { ironOreKt: 4, oilKbd: 2 } };

/** One of the two runs: the state after the last year, and the log and moves of all years. */
interface Run { first: number; g: GameState; log: CalcEntry[]; moves: GameState['ledger']['moves'] }
const entry = (r: Run, rule: string, subject: string, year = 1): CalcEntry => { const e = r.log.find((x) => x.rule === rule && x.subject === subject && x.turn === r.first + year - 1); assert.ok(e, `${rule} of ${subject}`); return e; };
const has = (r: Run, rule: string): boolean => r.log.some((e) => e.rule === rule);
const paid = (r: Run, id: string, reason: string, year = 1): number => r.moves.filter((m) => m.turn === r.first + year - 1 && m.reason === reason && m.from === `${id}.money`).reduce((n, m) => n + m.amount, 0);
const used = (r: Run, id: string, k: ResourceKey, reason: string): number => r.moves.filter((m) => m.reason === reason && m.from === `${id}.stocks.${k}`).reduce((n, m) => n + m.amount, 0);

interface Action {
  /** What both runs begin with. */
  prepare?(g: GameState): void;
  /** Orders of both runs, and those that only the run with the action has, by year. */
  both?: Year[]; action: Year[];
  /** The rules that it logs. */
  rules: string[];
  cost(w: Run, o: Run): void;
}
const run = (x: Action, act: boolean, years: number): Run => {
  const g = JSON.parse(world) as GameState;
  x.prepare?.(g);
  const out: Run = { first: g.turn, g, log: [], moves: [] };
  for (let y = 0; y < years; y++) {
    nextTurn(g, { stages: withOrders({ ...x.both?.[y], ...(act ? x.action[y] : {}) }) });
    out.log.push(...g.calcLog.entries.filter((e) => e.turn === g.turn - 1));
    out.moves.push(...g.ledger.moves.filter((m) => m.turn === g.turn - 1));
  }
  return out;
};
const DEFENCE = (share: number): ShareOrder => ({ economy: 0.05, health: 0.2, infrastructure: 0.2, education: 0.15, science: 0.05, diplomacy: 0.03, spying: 0.01, defence: share });
const only = (f: ForceKey): Partial<Record<ForceKey, number>> => ({ [f]: 1 });
const army = { ground: 20_000, bombers: 6_000, drones: 2_000, airDefence: 2_000 };
/** Both have the same army and are at war since last year; the attacker has oil. */
const atWar = (g: GameState): void => { for (const id of [A, B]) arm(g, id, army); war(g, A, B); store(g, A, 'oilKbd', 5_000_000); };
const attack = { plan: 'fastAttack' as const };
const forAll = <T>(f: (k: ForceKey) => T): Record<string, T> => Object.fromEntries(forceKeys.map((k) => [`build ${k}`, f(k)]));
const oil = (g: GameState): void => { store(g, A, 'oilKbd', 50_000_000); };
const relationOf = (r: Run, a: string, b: string, year = 1): CalcEntry => { const e = r.log.find((x) => x.rule === 'relation' && x.turn === r.first + year - 1 && x.note === `${[a, b].sort()[0]} and ${[a, b].sort()[1]}`); assert.ok(e, `${a} and ${b}`); return e; };
const mood = (r: Run, id: string): number => get(r.g, id).happiness;
const stands = (r: Run, id: string, key: string): number => entry(r, 'happiness', id, r.g.turn - r.first).inputs[key] ?? 0;

const actions: Record<string, Action> = {
  ...forAll((k): Action => ({
    prepare: (g) => { for (const r of ['ironOreKt', 'oilKbd', 'bauxiteKt', 'rareEarthsT'] as const) store(g, A, r, 1_000_000); },
    action: [{ shares: { [A]: DEFENCE(0.05) }, forces: { [A]: only(k) } }, { shares: { [A]: DEFENCE(0) } }],
    rules: ['forceShares', 'forcesBuilt', 'defaultSoldiers', 'forcesUpkeep'],
    cost: (w, o) => {
      const [c, e] = [get(w.g, A), entry(w, 'forcesBuilt', A)];
      const n = c.forces[k];
      assert.ok(n > 1000 && c.military === n, `${n} units`);
      const list = n * PRICE[k] / (1 + 0.05 + 0.05 * (c.research.level.transport ?? 0)); // cheaper by autocracy and Transport
      assert.ok(Math.abs(paid(w, A, 'new power of the forces') - list) <= 1, 'money');
      close(paid(w, A, 'new power of the forces') + e.result.lost, list / e.inputs.efficiency, 'with the loss');
      for (const [r, each] of Object.entries(MATERIALS[k]) as [ResourceKey, number][]) assert.equal(used(w, A, r, 'forces'), Math.ceil(n * each), r);
      assert.equal(paid(w, A, 'upkeep of the forces', 2), Math.round(n * PRICE[k] * 0.1), 'upkeep of the next year');
      assert.ok(e.inputs.soldiers >= n * SOLDIERS[k] && soldiers(c) > 0.9 * n * SOLDIERS[k], 'soldiers');
      assert.ok(c.jobs.unskilled.services < get(o.g, A).jobs.unskilled.services, 'they come from services');
      assert.ok(c.gdp < get(o.g, A).gdp, 'their work is lost');
      assert.ok(c.servicesPerPerson < get(o.g, A).servicesPerPerson, 'the money is missing elsewhere');
    },
  })),
  'a military satellite': {
    prepare: (g) => { level(g, A, { space: 3, semiconductors: 2 }); give(g, A, 10e9); for (const [r, n] of Object.entries({ rareEarthsT: 40_000, lithiumT: 20_000, bauxiteKt: 100_000, oilKbd: 100_000 })) store(g, A, r as ResourceKey, 3 * n); },
    both: [{ shares: { [A]: DEFENCE(0.3) } }, { shares: { [A]: DEFENCE(0) } }], action: [{ satellites: { [A]: 1 } }, {}], rules: ['satelliteGoal', 'satellitesBuilt', 'satelliteUpkeep'],
    cost: (w, o) => {
      assert.deepEqual([get(w.g, A).milSatellites, get(o.g, A).milSatellites], [1, 0]);
      assert.equal(paid(w, A, 'new satellites'), 2_000_000_000);
      assert.equal(paid(w, A, 'upkeep of the satellites', 2), 300_000_000);
      for (const [r, n] of Object.entries({ rareEarthsT: 40_000, lithiumT: 20_000, bauxiteKt: 100_000, oilKbd: 100_000 })) assert.equal(used(w, A, r as ResourceKey, 'satellites'), n, r);
    } },
  'an atomic bomb': {
    prepare: (g) => { level(g, A, { air: 8, space: 8 }); give(g, A, 20e9); store(g, A, 'uraniumTu', 10_000); },
    both: [{ shares: { [A]: DEFENCE(0.3) } }, { shares: { [A]: DEFENCE(0) } }], action: [{ bombs: { [A]: 1 } }, {}], rules: ['atomicBombGoal', 'atomicBombsBuilt', 'atomicBombUpkeep'],
    cost: (w, o) => {
      assert.deepEqual([get(w.g, A).atomicBombs, get(o.g, A).atomicBombs], [1, 0]);
      assert.equal(paid(w, A, 'new atomic bombs'), 5_000_000_000);
      assert.equal(paid(w, A, 'upkeep of the atomic bombs', 2), 500_000_000);
      assert.equal(used(w, A, 'uraniumTu', 'atomic bombs'), 2_000);
    } },
  'military science': {
    both: [{}, {}], action: [{ science: { [A]: { land: 1 } } }, {}], rules: [],
    cost: (w, o) => {
      const points = (r: Run, own: boolean): number => r.log.filter((e) => e.rule === 'research' && e.subject === A).reduce((n, e) => n + Object.entries(e.result).filter(([k]) => /land/.test(k) === own).reduce((m, [, x]) => m + x, 0), 0);
      assert.ok(points(w, true) > 0 && points(o, true) === 0);
      const civil = (r: Run): number => Object.entries(get(r.g, A).research.points).filter(([k]) => k !== 'land').reduce((n, [, x]) => n + x, 0) + 1e6 * (get(r.g, A).science - (get(r.g, A).research.level.land ?? 0));
      assert.ok(civil(w) < civil(o), 'the points are missing in the civil sciences');
    } },
  'a declaration of war': {
    prepare: (g) => { for (const id of [A, D]) arm(g, id, army); ally(g, A, E, 'research'); ally(g, D, E, 'trade'); }, action: [{ declare: { [A]: D } }, {}], rules: ['warDeclared', 'warPlan', 'warWeariness', 'allianceEnd', 'quietYear'],
    cost: (w, o) => {
      const [x, y] = [relationOf(w, A, D), relationOf(o, A, D)];
      assert.ok(y.inputs.traded > 0 && (x.inputs.traded ?? 0) === 0, 'no trade');
      close(x.result.relation, x.inputs.before + 0.2 * (x.result.diplomacy - 50 - x.inputs.before), 'relation');
      for (const id of [A, D]) { assert.deepEqual([stands(o, id, 'security'), stands(w, id, 'security')], [20, -50], id); assert.ok(mood(w, id) < mood(o, id) - 6, `${id} is less happy`); }
      assert.deepEqual([Object.keys(w.g.alliances), Object.keys(o.g.alliances).length], [['germany|switzerland'], 2], 'it loses the ally of the attacked country');
      assert.deepEqual([get(w.g, A).warYears, get(w.g, D).warYears, get(o.g, A).warYears], [1, 0, 0]);
      close(stands(w, A, 'warWeariness'), 1, 'weariness of the first year');
    } },
  'an attack': {
    prepare: atWar, action: [{ war: { [A]: attack } }], rules: ['warSupplies', 'battleLosses', 'battle'],
    cost: (w, o) => {
      const [c, idle, e] = [get(w.g, A), get(o.g, A), entry(w, 'battleLosses', A)];
      const men = forceKeys.reduce((n, k) => n + ((army as Partial<Record<ForceKey, number>>)[k] ?? 0) * SOLDIERS[k], 0);
      assert.deepEqual([entry(w, 'warSupplies', A).inputs.food, used(w, A, 'oilKbd', 'supplies of the attack'), used(o, A, 'oilKbd', 'supplies of the attack')], [men, 5 * men, 0], 'food and oil');
      assert.deepEqual([idle.military, has(o, 'battleLosses')], [30_000, false], 'who stays at home loses nothing');
      assert.ok(c.military < 30_000);
      const dead = forceKeys.reduce((n, k) => n + (e.result[`${k}Lost`] ?? 0) * SOLDIERS[k], 0);
      close(e.result.dead, dead, 'dead soldiers', 0.001);
      assert.ok(e.result.dead > 1000 && people(c) < people(idle), 'fewer people');
      const gone = e.changes.find((x) => x.address === `${A}.people.workingAge`);
      assert.equal((gone?.before ?? 0) - (gone?.after ?? 0), e.result.dead, 'the dead are gone from the people');
    } },
  'a bombing campaign': {
    prepare: atWar, both: [{ war: { [A]: attack } }], action: [{ war: { [A]: { plan: 'bombing' } } }], rules: ['bombingDamage'],
    cost: (w, o) => {
      assert.ok(entry(w, 'battleLosses', A).result.bombersLost > 0, 'bombers');
      close(w.g.wars[`${A}|${B}`].front, 4 * (entry(w, 'battle', 'world').result.attackerShare - 0.5) * 0.5, 'half of the land');
      assert.ok(entry(w, 'bombingDamage', B).result.destroyed > 0);
    } },
  missiles: {
    prepare: (g) => { atWar(g); level(g, A, { space: 3 }); }, both: [{ shares: { [A]: DEFENCE(0.05) }, war: { [A]: { plan: 'bombing' } } }], action: [{ war: { [A]: { plan: 'bombing', missiles: true } } }], rules: ['missiles'],
    cost: (w, o) => {
      const e = entry(w, 'missiles', A);
      assert.equal(e.result.bombersWithMissiles, 6_000);
      close(paid(w, A, 'missiles') + e.result.lost, (6_000 * 20_000) / e.inputs.efficiency, 'money', 1e-4);
      assert.ok(paid(w, A, 'new power of the forces') < paid(o, A, 'new power of the forces'), 'it is missing for new forces');
    } },
  'an attack in space': {
    prepare: (g) => { atWar(g); for (const id of [A, B]) { level(g, id, { space: 3, semiconductors: 2 }); get(g, id).milSatellites = 2; get(g, id).milSatelliteGoal = 2; } }, both: [{ war: { [A]: attack } }],
    action: [{ war: { [A]: { ...attack, spaceAttack: 1 } } }], rules: ['spaceBattle'],
    cost: (w, o) => { assert.deepEqual([A, B].map((id) => [get(w.g, id).milSatellites, get(o.g, id).milSatellites]), [[1, 2], [1, 2]], 'one own satellite for one of the enemy'); } },
  'peace with a tribute': {
    prepare: (g) => { for (const id of [A, B]) arm(g, id, army); war(g, B, A, { front: 0.6 }); }, action: [{ peace: { [A]: { offer: [{ to: B, tribute: true }] } } }, {}], rules: ['peaceOffer', 'peace', 'tribute'],
    cost: (w) => {
      assert.deepEqual(Object.keys(w.g.wars), []);
      assert.equal(paid(w, A, 'tribute', 2), Math.floor(entry(w, 'tribute', A, 2).inputs.nationalIncome * 0.1));
      assert.ok(paid(w, A, 'tribute', 2) > 1e9);
      assert.equal(w.g.peaces[`${A}|${B}`].left, 9);
      assert.equal(stands(w, A, 'security'), 20 - 30);
    } },
  'peace without a tribute, by the attacker': {
    prepare: (g) => { for (const id of [A, B]) arm(g, id, army); war(g, A, B); }, action: [{ peace: { [A]: { offer: [{ to: B, tribute: false }] } } }, { declare: { [A]: B } }, { declare: { [A]: D } }, { war: { [A]: attack } }], rules: ['warDefeat', 'truce'],
    cost: (w) => {
      assert.ok(w.log.some((e) => e.rule === 'warDeclared' && e.turn === w.first + 1 && e.result.refused === 1), 'no new war between the two');
      assert.equal(w.g.peaces[`${A}|${B}`].left, 7);
      close(-entry(w, 'battleLosses', A, 4).inputs.moraleDefeat, 0.1, 'morale in the next war');
      assert.equal(get(w.g, A).defeatYears, 7);
    } },
  'a conquest': {
    prepare: (g) => { atWar(g); arm(g, A, { ground: 60_000 }); g.wars[`${A}|${B}`].front = 0.95; }, action: [{ war: { [A]: attack } }, {}], rules: ['conquest'],
    cost: (w, o) => {
      assert.equal(w.g.countries.length, 139);
      const share = w.g.conquered[B].share;
      close(stands(w, A, 'regions'), 40 * share, 'the region is unhappy', 0.02);
      assert.ok(stands(w, A, 'regions') > 10);
      let pairs = 0;
      for (const c of w.g.countries) if (c.data.id !== A) { const e = relationOf(w, A, c.data.id, 2); assert.equal(e.result.conquest, -5, c.data.id); close(e.result.target, e.result.diplomacy + e.result.trade - 5, c.data.id); pairs++; }
      assert.equal(pairs, 138, 'every other country');
      assert.ok(mood(w, A) < mood(o, A));
      assert.equal(get(w.g, A).military, 70_000 - ['ground', 'bombers', 'drones'].reduce((n, k) => n + (entry(w, 'battleLosses', A).result[`${k}Lost`] ?? 0), 0), 'no army is won');
    } },
  'a first atomic strike': {
    prepare: (g) => { atWar(g); get(g, A).atomicBombs = 3; get(g, A).atomicBombGoal = 3; ally(g, A, D, 'research'); }, both: [{ war: { [A]: attack } }, {}], action: [{ war: { [A]: { ...attack, bombs: 3 } } }, {}], rules: ['atomicStrike', 'atomicDamage', 'harvest', 'allianceEnd'],
    cost: (w, o) => {
      const c = get(w.g, A);
      assert.deepEqual([c.atomicBombs, get(o.g, A).atomicBombs], [0, 3]);
      assert.equal(stands(w, A, 'atomicBombs'), 60);
      assert.ok(mood(w, A) < mood(o, A) - 50);
      for (const x of w.g.countries) if (x.data.id !== A) {
        const e = relationOf(w, A, x.data.id);
        assert.equal(e.inputs.traded ?? 0, 0, `${x.data.id} still trades with it`);
        close(e.result.target, e.result.diplomacy - 100 - (x.data.id === B ? 50 : 0), x.data.id);
      }
      assert.deepEqual([c.embargoUntil, c.uraniumBanSince, Object.keys(w.g.alliances).length, Object.keys(o.g.alliances).length], [w.first + 9, w.first, 0, 1]);
      close(c.harvest, 0.99, 'the third bomb costs every harvest 1%');
      assert.equal(new Set(w.g.countries.map((x) => x.harvest)).size, 1);
    } },
  'an answer to a strike': {
    prepare: (g) => { atWar(g); for (const id of [A, B]) { get(g, id).atomicBombs = 1; get(g, id).atomicBombGoal = 1; } arm(g, A, { airDefence: 0 }); }, both: [{ war: { [B]: { plan: 'strongDefence', bombs: 1 } } }], action: [{ retaliation: { [A]: 1 } }], rules: ['retaliation'],
    cost: (w, o) => { assert.deepEqual([get(w.g, A).atomicBombs, get(o.g, A).atomicBombs, get(w.g, A).embargoUntil], [0, 1, 0], 'its bomb, but no penalty of the world'); assert.ok(get(w.g, B).embargoUntil > 0);
      assert.deepEqual([stands(w, A, 'atomicBombs') || 0, stands(w, B, 'atomicBombs')], [0, 60], 'only the first user makes its people unhappy'); } },
  'a question to the ally, who says yes': {
    prepare: (g) => { for (const id of [A, B, D]) arm(g, id, id === D ? { ground: 5_000 } : army); ally(g, A, D); }, action: [{ questions: { [A]: { ask: B } }, declare: { [A]: B } }, { declare: { [A]: B } }], rules: ['warQuestion', 'warAnswer', 'warSupported'],
    cost: (w) => {
      assert.equal(w.g.wars[`${A}|${B}`].sinceTurn, w.first + 1, 'it costs a year');
      assert.deepEqual([w.g.wars[`${A}|${B}`].supporter, stands(w, D, 'security'), stands(w, A, 'security')], [D, -50, -50], 'the ally is at war too');
    } },
  'a question to the ally, who says no': {
    prepare: (g) => { for (const id of [A, B, D]) arm(g, id, id === D ? { ground: 5_000 } : army); ally(g, A, D); g.relations[[B, D].sort().join('|')] = 90; }, action: [{ questions: { [A]: { ask: B } } }], rules: ['warQuestion', 'warAnswer', 'allianceEnd'],
    cost: (w, o) => { assert.deepEqual([Object.keys(w.g.alliances).length, Object.keys(o.g.alliances).length], [0, 1], 'the alliance'); } },
  'a Military alliance': {
    prepare: (g) => { for (const id of [A, B, D, E]) arm(g, id, id === D ? { ground: 5_000 } : army); g.relations[`${A}|${D}`] = 60; store(g, E, 'oilKbd', 5_000_000); }, both: [{}, { declare: { [E]: D } }, { war: { [E]: attack } }],
    action: [{ alliances: { [A]: { propose: [{ with: D, type: 'military' }] } } }, { declare: { [E]: D } }, { war: { [E]: attack } }], rules: ['warJoined', 'battleLosses'],
    cost: (w, o) => {
      assert.deepEqual([stands(w, A, 'security'), stands(o, A, 'security')], [-50, 20], 'it is at war for its ally');
      assert.ok(entry(w, 'battleLosses', A, 3).inputs.ground >= 9_500, 'half of the army');
      assert.ok(get(w.g, A).military < get(o.g, A).military && !o.log.some((e) => e.rule === 'battleLosses' && e.subject === A), 'losses');
    } },
  'to become a vassal, and to protect one': {
    prepare: (g) => { for (const id of [A, D, E]) arm(g, id, id === D ? { ground: 5_000 } : army); g.relations[`${A}|${D}`] = 60; store(g, E, 'oilKbd', 5_000_000); }, both: [{}, {}, { declare: { [E]: D } }],
    action: [{ vassals: { [D]: { propose: [{ with: A, as: 'vassal' }] } } }, { vassals: { [A]: { accept: [D] } }, declare: { [D]: E } }, { declare: { [E]: D } }], rules: ['vassalOffer', 'vassalAnswer', 'vassalFee', 'warJoined'],
    cost: (w, o) => {
      const y = w.log.find((e) => e.rule === 'vassalFee') as CalcEntry;
      assert.equal(y.subject, D);
      assert.equal(paid(w, D, 'vassal fee', y.turn - w.first + 1), Math.floor(y.inputs.nationalIncome * 0.25));
      assert.ok(w.log.some((e) => e.rule === 'warDeclared' && e.subject === D && /vassal/.test(e.note ?? '')), 'it cannot declare war');
      assert.deepEqual([stands(w, A, 'security'), stands(o, A, 'security')], [-50, 20], 'its wars are those of the protector');
      const half = w.moves.filter((m) => m.from === `${A}.money` && m.to === `${D}.money`);
      assert.ok(half.length === 0 || w.log.some((e) => e.inputs.priceShare === 0.5));
    } },
  'troops against an uprising': {
    prepare: (g) => {
      atWar(g); arm(g, A, { ground: 60_000 }); g.wars[`${A}|${B}`].front = 0.95;
      nextTurn(g, { stages: withOrders({ war: { [A]: attack } }) });
      assert.equal(g.conquered[B].by, A);
      g.uprisings[B] = { angry: 0, fighters: 400_000, front: 0.5, years: 0, rest: 0, army: 0 };
    },
    both: [{ uprisings: { [A]: { [B]: 0 } } }], action: [{ uprisings: { [A]: { [B]: 1 } } }], rules: ['uprisingPlan', 'uprisingBattle'],
    cost: (w, o) => {
      const e = entry(w, 'uprisingBattle', A);
      assert.ok(e.result.unitsLost > 0);
      assert.equal(get(o.g, A).forces.ground - get(w.g, A).forces.ground, e.result.unitsLost, 'units');
      assert.equal(e.result.dead, e.result.unitsLost * 10, 'soldiers');
      assert.equal(w.moves.filter((m) => m.reason === 'soldiers killed in an uprising').reduce((n, m) => n + m.amount, 0), e.result.dead);
      assert.ok(has(o, 'freedom') && !has(w, 'freedom'), 'without troops the region is free');
    } },
  'to share a satellite, and to buy its images': {
    prepare: (g) => { for (const id of [A]) { level(g, id, { space: 3, semiconductors: 2 }); get(g, id).milSatellites = 1; get(g, id).milSatelliteGoal = 1; } },
    action: [{ sharing: { [A]: { offer: [{ to: D, price: 10_000_000 }, { to: E, price: 0 }] }, [D]: {} } }, { sharing: { [D]: { accept: [A] } } }, {}], rules: ['sharingOffer', 'sharingAnswer', 'sharingPayment', 'satelliteUpkeep'],
    cost: (w, o) => {
      assert.deepEqual(Object.keys(w.g.satelliteShares), [`${A}|${D}`], 'one satellite helps one other country');
      assert.equal(w.moves.filter((m) => m.from === `${D}.money` && m.to === `${A}.money` && m.reason === 'satellite images').length, 2);
      assert.equal(paid(w, D, 'satellite images', 3), 10_000_000);
      assert.equal(paid(w, A, 'upkeep of the satellites', 3), paid(o, A, 'upkeep of the satellites', 3), 'the owner still pays all of the upkeep');
    } },
};

// Rules that nobody orders: they only follow from the actions above, say no to an order, or belong to civil tools (civil-satellites.test.ts, alliances.test.ts).
const follows = [
  'peaceOrder', 'peaceAnswer', // an order that is refused; a no to an offer: the war goes on
  'helpEnds', 'supportEnds', 'armyGivesUp', 'warQuestionEnds', 'vassalEnd', 'vassalRest', 'sharingEnd', // something ends
  'warLesson', // paid by the attacker with its defeat
  'uprising', 'freedom', // what an unhappy region does
  'civilSatelliteGoal', 'civilSatellitesBuilt', 'civilSatelliteUpkeep', 'civilSharingOffer', 'civilSharingAnswer', 'civilSharingEnd', 'civilSharingPayment'];
const files = new Set<string>();
for (const f of ['forces', 'force-terms', 'supplies', 'satellites', 'satellite-terms', 'sharing', 'bombs', 'bomb-terms', 'wars', 'war-terms', 'war-results', 'war-questions', 'peace', 'peace-terms', 'conquest', 'conquest-terms', 'uprisings', 'uprising-terms', 'vassals', 'vassal-terms']) {
  for (const m of readFileSync(new URL(`../src/game/${f}.ts`, import.meta.url), 'utf8').matchAll(/(?:\brule: |Rule = |Rule: )'([A-Za-z]+)'/g)) files.add(m[1]);
}
for (const what of ['Offer', 'Answer', 'End', 'Payment']) for (const kind of ['sharing', 'civilSharing']) files.add(kind + what);
for (const kind of ['sharing', 'civilSharing']) files.delete(kind);

for (const [name, x] of Object.entries(actions)) test(`${name}: its cost`, () => {
  const [w, o] = [run(x, true, x.action.length), run(x, false, x.action.length)];
  for (const r of x.rules) assert.ok(has(w, r), `${r} was not logged`);
  x.cost(w, o);
});

test('nothing military is without a cost: every rule that these files can log belongs to an action above or only follows from one', () => {
  const known = new Set([...Object.values(actions).flatMap((x) => x.rules), ...follows]);
  assert.deepEqual([...files].filter((r) => !known.has(r)).sort(), []);
});

test('no war before turn 11, and impossible orders are refused with a reason and change nothing', () => {
  const fresh = newGame(testSeed);
  for (const id of [A, B]) arm(fresh, id, { ground: 5_000 });
  for (let turn = 1; turn <= 10; turn++) {
    fresh.turn = turn;
    const all = declareStage(fresh, (id) => { const c = get(fresh, id); return (c.landNeighbours[0] ?? c.seaNeighbours[0])?.id ?? null; });
    assert.ok(all.length > 130 && all.every((x) => x.refusal === 'no war can be declared before turn 11'), `turn ${turn}`);
    assert.deepEqual(fresh.wars, {});
  }
  fresh.turn = 11;
  assert.deepEqual(declareStage(fresh, (id) => (id === A ? B : null)).map((x) => x.refusal), ['']);

  const g = JSON.parse(world) as GameState;
  for (const id of [A, B, D, E]) arm(g, id, { ground: 1_000, bombers: 1_000 });
  ally(g, A, E);
  war(g, B, 'portugal');
  const refused: [string, () => { refusal: string }[], RegExp][] = [
    ['ships without a coast', () => forceShareStage(g, (id) => (id === D ? { destroyers: 1 } : null)).map((x) => ({ refusal: x.reason })), /coast/],
    ['a satellite without science', () => satelliteStage(g, (id) => (id === A ? 1 : null)), /need/],
    ['a bomb without science', () => satelliteStage(g, (id) => (id === A ? 1 : null), 'atomic'), /need/],
    ['a war order at peace', () => warOrderStage(g, (id) => (id === A ? attack : null)).filter((x) => x.countryId === A), /./],
    ['missiles without science', () => warOrderStage(g, (id) => (id === B ? { plan: 'bombing', missiles: true } : null)).filter((x) => x.countryId === B), /./],
    ['bombs that do not exist', () => warOrderStage(g, (id) => (id === B ? { ...attack, bombs: 1 } : null)).filter((x) => x.countryId === B), /./],
    ['satellites that do not exist', () => warOrderStage(g, (id) => (id === B ? { ...attack, spaceAttack: 1 } : null)).filter((x) => x.countryId === B), /./],
    ['troops where nobody rises', () => uprisingOrderStage(g, (id) => (id === A ? { portugal: 1 } : null)), /./],
    ['a war on itself', () => declareStage(g, (id) => (id === A ? A : null)), /itself/],
    ['a war far away', () => declareStage(g, (id) => (id === A ? 'japan' : null)), /neighbour/],
    ['a war on an ally', () => declareStage(g, (id) => (id === A ? E : null)), /allies/],
    ['a war without asking the ally', () => declareStage(g, (id) => (id === A ? D : null)), /./],
    ['a second own war', () => declareStage(g, (id) => (id === B ? A : null)), /only 1 war/],
    ['peace without a war', () => peaceStage(g, (id) => (id === A ? { offer: [{ to: D, tribute: false }] } : null)), /./],
    ['a vassal without a good relation', () => vassalStage(g, (id) => (id === A ? { propose: [{ with: 'algeria', as: 'protector' }] } : null)), /./],
    ['images without a satellite', () => sharingStage(g, (id) => (id === A ? { offer: [{ to: D, price: 0 }] } : null)), /./],
  ];
  const position = (): string => JSON.stringify({ ...g, calcLog: 0, ledger: 0, countries: g.countries.map((c) => ({ ...c, warPlan: 0 })) });
  for (const [what, order, why] of refused) {
    const [before, moves] = [position(), g.ledger.moves.length];
    const bad = order().filter((x) => x.refusal !== '');
    assert.equal(bad.length, 1, what);
    assert.match(bad[0].refusal, why, what);
    assert.ok(position() === before && g.ledger.moves.length === moves, `${what} changed something`);
  }
});
