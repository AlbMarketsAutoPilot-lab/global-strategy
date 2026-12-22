// Science of alliances (Phase 9 step 4): common research towards one shared level, members that catch up, who keeps what, the top-up of
// members' science money, and what calculate refuses. Expected points are worked out here by a separate, simpler method.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type AllianceState, type GameState } from '../src/game/state.ts';
import { subBranchKeys, type CountryState, type SubBranchKey } from '../src/game/world-turn1.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { alliancePayoutStage } from '../src/game/alliance-budget.ts';
import { allianceResearch, allianceScienceShareStage, topUpStage, type AllianceScienceOrder } from '../src/game/alliance-science.ts';
import { allianceStage, type AllianceOrder } from '../src/game/alliances.ts';
import { pairKey } from '../src/game/diplomacy.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { metalsMoney } from '../src/game/metals.ts';
import { yearlyReport } from '../src/game/report.ts';
import { closedSubBranches, levelCost, scienceStage, scientistsPrice, topSpeed } from '../src/game/science.ts';
import { nextTurn } from '../src/game/turn.ts';
import { playedGame, testSeed } from '../src/dev/planned-turn.ts';

const open = subBranchKeys.filter((k) => !['land', 'sea', 'air', 'space'].includes(k));
const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const only = (g: GameState): AllianceState => { assert.equal(g.alliances.length, 1); return g.alliances[0]; };
const entries = (g: GameState, rule: string, turn = g.turn): CalcEntry[] => g.calcLog.entries.filter((e) => e.rule === rule && e.turn === turn);
const near = (a: number, b: number, by = 1e-6): void => assert.ok(Math.abs(a - b) <= by, `${a}, expected ${b}`);
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
function checked<T>(g: GameState, f: () => T): T {
  const [l, v] = [snapshot(g), calcSnapshot(g)];
  const out = f();
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return out;
}
const sets = (g: GameState, address: string, value: number): void => {
  calculate(g, { rule: 'testSet', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address, value }] });
};
const pay = (g: GameState, to: string, amount: number): void => {
  calculate(g, { rule: 'testPay', section: 'test', subject: 'world', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to, amount, reason: 'test' }] });
};
const meet = (g: GameState, orders: Record<string, AllianceOrder>): void => { checked(g, () => allianceStage(g, (id) => orders[id] ?? null)); };

/** Spain leads France, Portugal and Morocco (or the named ones); efficiency 1, no money; turn 2. */
function world(others: string[] = ['france', 'portugal', 'morocco']): GameState {
  const g = newGame(1);
  for (const c of g.countries) c.budgetEfficiency = 1;
  for (const o of others) {
    sets(g, `world.relations.${pairKey('spain', o)}`, 100);
    meet(g, { spain: { invite: [o] } });
  }
  g.turn = 2;
  assert.equal(only(g).members.length, others.length + 1);
  return g;
}
function size(g: GameState, id: string, n: number): void { get(g, id).people = { children: 0, workingAge: n, elderly: 0 }; }
function know(g: GameState, id: string, k: SubBranchKey, level: number, points = 0): void {
  const c = get(g, id);
  c.science += level - (c.research.level[k] ?? 0);
  if (level > 0) c.research.level[k] = level; else delete c.research.level[k];
  if (points > 0) c.research.points[k] = points; else delete c.research.points[k];
}
const share = (g: GameState, id: string, s: Partial<Record<SubBranchKey, number>>): void => { get(g, id).research.share = s; };
const research = (g: GameState, points: Record<string, number>): CalcEntry | undefined => {
  checked(g, () => allianceResearch(g, only(g), new Map(Object.entries(points))));
  return entries(g, 'allianceResearch').at(-1);
};
const has = (g: GameState, id: string, k: SubBranchKey): [number, number] => [get(g, id).research.level[k] ?? 0, get(g, id).research.points[k] ?? 0];

test('points are pooled per sub-branch and divided by the population of the largest member; all members hold the same progress', () => {
  const g = world();
  size(g, 'spain', 50e6); size(g, 'france', 100e6); size(g, 'portugal', 10e6); size(g, 'morocco', 25e6);
  share(g, 'spain', { mining: 1 }); share(g, 'france', { mining: 0.5, energy: 0.5 }); share(g, 'portugal', { energy: 1 });
  const e = research(g, { spain: 40, france: 60, portugal: 20 }) as CalcEntry; // 40 points of 50 million people are 20 of 100 million
  assert.deepEqual([e.subject, e.inputs], ['alliance.spain-1', { largestPopulation: 100e6, 'points.spain': 40, 'points.france': 60, 'points.portugal': 20 }]);
  near(e.result.mining, 40 * 0.5 + 30);
  near(e.result.energy, 30 + 20 * 0.1);
  assert.deepEqual([e.result.pooled, e.result.wasted], [82, 0]);
  for (const id of ['spain', 'france', 'portugal', 'morocco']) assert.deepEqual([has(g, id, 'mining'), has(g, id, 'energy')], [[0, 50], [0, 32]], id);
  assert.deepEqual(Object.keys(get(g, 'morocco').research.points).sort(), ['energy', 'mining']);
});

test('a sub-branch never gets less than its best member would give it alone, and the two are not added', () => {
  const g = world(['france', 'portugal']);
  size(g, 'spain', 100e6); size(g, 'france', 100e6); size(g, 'portugal', 1e6);
  share(g, 'spain', { mining: 1 }); share(g, 'portugal', { mining: 0.5, transport: 0.5 });
  const e = research(g, { spain: 10, portugal: 200 }) as CalcEntry;
  assert.deepEqual([e.result.mining, e.result.transport], [100, 100]); // pooled 11 and 1
  // alone, what is above Portugal's top speed goes to the sub-branches without a share, and that counts too
  share(g, 'portugal', { transport: 1 });
  const more = research(g, { portugal: 200 }) as CalcEntry;
  near(more.result.transport, topSpeed(1, g.settings));
  near(more.result.medicine, (200 - topSpeed(1, g.settings)) / 18);
});

test('the top speed holds once for the whole alliance, so a level never comes early; all members reach it together', () => {
  const g = world();
  for (const id of ['spain', 'france', 'portugal', 'morocco']) size(g, id, 50e6);
  for (let t = 2; t <= 4; t++) {
    g.turn = t;
    const e = research(g, { spain: 1e6, france: 1e6, portugal: 1e6 }) as CalcEntry;
    for (const k of open) near(e.result[k], topSpeed(1, g.settings));
    near(e.result.wasted, 3e6 - 19 * topSpeed(1, g.settings));
    assert.equal(get(g, 'morocco').science, t === 4 ? 19 : 0);
  }
  assert.equal(entries(g, 'discovery').length, 4 * 19);
  for (const c of g.countries) {
    assert.equal(c.science, c.allianceId === null ? 0 : 19);
    for (const k of Object.keys(closedSubBranches)) assert.equal(c.research.level[k as SubBranchKey], undefined);
  }
  const d = entries(g, 'discovery').find((x) => x.subject === 'morocco') as CalcEntry;
  assert.match(d.note as string, /^agriculture level 1: .+, with the alliance spain-1$/);
  assert.ok(yearlyReport(g, 4, 'morocco').significant.some((x) => x.address === 'morocco.research.level.agriculture'));
});

test('members behind gain one level per sub-branch and turn without scientists; their points go to the shared level', () => {
  const g = world();
  for (const id of ['spain', 'france', 'portugal', 'morocco']) { size(g, id, 50e6); share(g, id, { mining: 1 }); }
  sets(g, 'morocco.membership.spain-1', 2); // a forced member gets the same
  know(g, 'spain', 'mining', 3, 100);
  know(g, 'france', 'mining', 3, 40);
  know(g, 'portugal', 'mining', 1, 600);
  assert.equal(research(g, { portugal: 30 })?.result.mining, 30);
  assert.deepEqual(['spain', 'france', 'portugal', 'morocco'].map((id) => has(g, id, 'mining')), [[3, 130], [3, 130], [2, 0], [1, 0]]);
  assert.deepEqual(entries(g, 'discovery').map((e) => [e.subject, e.inputs, e.result]), [['portugal', { sharedLevel: 3 }, { level: 2 }], ['morocco', { sharedLevel: 3 }, { level: 1 }]]);
  g.turn = 3;
  assert.equal(research(g, {}), undefined, 'nobody researched and the progress is already shared');
  assert.deepEqual(['portugal', 'morocco'].map((id) => has(g, id, 'mining')), [[3, 130], [2, 0]], 'who has caught up holds the progress');
  assert.equal(get(g, 'morocco').science, 2);
  // a turn in which the alliance itself rises: who is behind still gains only one level
  know(g, 'spain', 'mining', 3, levelCost(4, g.settings) - 1);
  g.turn = 4;
  research(g, { spain: 5 });
  assert.deepEqual(['spain', 'france', 'portugal', 'morocco'].map((id) => has(g, id, 'mining')), [[4, 0], [4, 0], [4, 0], [3, 0]]);
});

test('level 20 is the end for the alliance too, and members behind still reach it', () => {
  const g = world(['france']);
  know(g, 'spain', 'mining', 20);
  know(g, 'france', 'mining', 19, 500);
  share(g, 'spain', { mining: 1 });
  const e = research(g, { spain: 38 }) as CalcEntry;
  assert.equal(e.result.mining, undefined);
  near(e.result.energy, (38 * people(get(g, 'spain'))) / Math.max(people(get(g, 'spain')), people(get(g, 'france'))) / 18, 40);
  assert.deepEqual([has(g, 'spain', 'mining'), has(g, 'france', 'mining')], [[20, 0], [20, 0]]);
});

test('who leaves or is expelled keeps its levels and the shared progress; a newcomer brings its own from the next turn', () => {
  const g = world();
  know(g, 'spain', 'mining', 2, 100);
  research(g, {});
  research(g, {}); // the others are at level 2 as well
  meet(g, { france: { leave: true }, spain: { expel: ['portugal'] } });
  assert.deepEqual([has(g, 'france', 'mining'), has(g, 'portugal', 'mining')], [[2, 100], [2, 100]]);
  sets(g, 'world.relations.italy|spain', 100);
  know(g, 'italy', 'mining', 2, 300);
  meet(g, { spain: { invite: ['italy'] } });
  assert.deepEqual(has(g, 'morocco', 'mining'), [2, 100]);
  g.turn = 3;
  research(g, {});
  assert.deepEqual(['spain', 'morocco', 'italy', 'france'].map((id) => has(g, id, 'mining')), [[2, 300], [2, 300], [2, 300], [2, 100]]);
});

/** Turn 2 with 1,000 GDP per worker, scientists at work and science money; `split` is the alliance's money for science. */
function funded(scientists: Record<string, number>, money: Record<string, number>, split: number): GameState {
  const g = world();
  for (const c of g.countries) c.gdp = 1000 * c.workforce;
  for (const [id, n] of Object.entries(scientists)) {
    const c = get(g, id);
    c.jobs.expert.services -= n;
    c.jobs.expert.research += n;
  }
  for (const [id, n] of Object.entries(money)) { pay(g, `${id}.money`, n); sets(g, `${id}.budget.science`, n); }
  if (split > 0) pay(g, 'alliance.spain-1.budget', split);
  sets(g, 'alliance.spain-1.split.science', split);
  return g;
}
const own = new Map<string, number>(); // every country gave its own order for scientists, so only those at work count

test('by default the alliance pays what the science money of members is short of, the member first, at its own efficiency', () => {
  const g = funded({ france: 1000, portugal: 1000 }, { france: 600_000, portugal: 50_000_000 }, 5_000_000);
  get(g, 'france').budgetEfficiency = 0.8;
  const [france, portugal] = [get(g, 'france'), get(g, 'portugal')];
  const price = scientistsPrice(g, france, 1000);
  near(price, 1_250_000, 2);
  const metals = metalsMoney(g, france, 1000);
  assert.ok(metals > 0 && metals < 600_000);
  const income = [france.nationalIncome, france.gdp];
  checked(g, () => topUpStage(g, () => Infinity, own));
  assert.deepEqual(only(g).topUp, { france: price + metals - 600_000 }, 'Portugal has enough');
  checked(g, () => scienceStage(g, () => Infinity));
  const e = entries(g, 'sciencePayment').find((x) => x.subject === 'france') as CalcEntry;
  assert.deepEqual([e.result.funding, e.result.byAlliance, e.result.effective + e.result.lost], [1, price + metals - 600_000, price]);
  const mine = 600_000 - metals;
  const arrives = Math.floor(mine * 0.8);
  assert.deepEqual(g.ledger.moves.filter((m) => m.calcId === e.id).map((m) => [m.from, m.amount, m.reason, m.department]), [
    ['france.money', arrives, 'scientists', 'science'], ['france.money', mine - arrives, 'lost to budget efficiency', 'science'],
    ['alliance.spain-1.budget', e.result.effective - arrives, 'scientists', undefined], ['alliance.spain-1.budget', e.result.byAlliance - e.result.effective + arrives, 'lost to budget efficiency', undefined]]);
  assert.deepEqual([france.money, france.budget.science], [metals, metals], 'the metals stay its own business');
  assert.equal(entries(g, 'sciencePayment').find((x) => x.subject === 'portugal')?.result.byAlliance, undefined);
  assert.ok(portugal.money < 50_000_000);
  assert.deepEqual([france.nationalIncome, france.gdp], income, 'a top-up is no income');
  const left = 5_000_000 - e.result.byAlliance;
  assert.deepEqual([only(g).budget, only(g).split.science, only(g).topUp], [left, left, {}]);
  assert.ok(entries(g, 'allianceResearch').length === 1);
});

test('too little money: every top-up is cut alike; nothing is added without science money of the alliance', () => {
  const g = funded({ france: 1000, portugal: 3000 }, { france: 400_000, portugal: 1_200_000 }, 900_000);
  checked(g, () => topUpStage(g, () => Infinity, own));
  const e = entries(g, 'allianceTopUp')[0];
  const [f, p] = [e.inputs['missing.france'], e.inputs['missing.portugal']];
  assert.ok(f + p > 900_000);
  assert.deepEqual(only(g).topUp, { france: Math.floor((900_000 * f) / (f + p)), portugal: Math.floor((900_000 * p) / (f + p)) });
  checked(g, () => scienceStage(g, () => Infinity));
  for (const id of ['france', 'portugal']) {
    const x = entries(g, 'sciencePayment').find((y) => y.subject === id) as CalcEntry;
    assert.ok(x.result.funding > 0.6 && x.result.funding < 1);
  }
  assert.ok(only(g).budget <= 1);
  const none = funded({ france: 1000 }, { france: 400_000 }, 0);
  checked(none, () => topUpStage(none, () => Infinity, own));
  assert.deepEqual([only(none).topUp, entries(none, 'allianceTopUp')], [{}, []]);
});

test('default scientists: the top-up counts those a member could still place, within metals, half of its experts and its services', () => {
  const g = funded({}, { france: 400_000 }, 1e9);
  const free = new Map([['france', 700], ['portugal', 700]]);
  checked(g, () => topUpStage(g, (id) => (id === 'france' ? 900 : 0), free));
  const want = (n: number): number => scientistsPrice(g, get(g, 'france'), n) + metalsMoney(g, get(g, 'france'), n) - 400_000;
  assert.deepEqual(only(g).topUp, { france: want(700) });
  sets(g, 'alliance.spain-1.topUp.france', 0);
  checked(g, () => topUpStage(g, (id) => (id === 'france' ? 500.5 : 0), free));
  assert.deepEqual(only(g).topUp, { france: want(500) });
});

test('a member without science money: the alliance pays all its scientists, but not its metals', () => {
  const g = funded({ france: 1000 }, {}, 5_000_000);
  checked(g, () => topUpStage(g, () => Infinity, own));
  assert.deepEqual(only(g).topUp, { france: scientistsPrice(g, get(g, 'france'), 1000) });
  checked(g, () => scienceStage(g, () => Infinity));
  const e = entries(g, 'sciencePayment')[0];
  assert.deepEqual([e.result.funding, e.result.byAlliance, get(g, 'france').money], [1, scientistsPrice(g, get(g, 'france'), 1000), 0]);
});

test("the leader's order: weights by member stand, who has left is skipped, and what is not used goes back to the members", () => {
  const g = funded({ france: 1000, portugal: 1000 }, { france: 100_000, portugal: 100_000 }, 6_000_000);
  const order = (orders: Record<string, AllianceScienceOrder>): string[] => checked(g, () => allianceScienceShareStage(g, (id) => orders[id] ?? null)).map((x) => x.refusal);
  assert.deepEqual(order({ france: { france: 1 } }), ['only the leader decides on the science money of the alliance']);
  assert.deepEqual(order({ peru: { france: 1 } }), ['it is in no alliance']);
  assert.deepEqual(order({ spain: { france: 1, peru: 1 } }), ['peru is not a member']);
  assert.deepEqual(order({ spain: { france: -1 } }), ['the weight of france must be 0 or more: -1']);
  assert.deepEqual(order({ spain: { france: NaN } }), ['the weight of france must be 0 or more: NaN']);
  assert.deepEqual(order({ spain: { france: 1e308, portugal: 1e308 } }), ['the weights are too large']);
  assert.deepEqual(order({ spain: {} }), ['the order gives no member any weight']);
  assert.deepEqual([only(g).scienceShares, entries(g, 'allianceScienceShares').every((e) => e.result.refused === 1)], [{}, true]);
  assert.deepEqual(order({ spain: { france: 3, portugal: 1 } }), ['']);
  assert.deepEqual(only(g).scienceShares, { france: 0.75, portugal: 0.25 });
  assert.ok(yearlyReport(g, 2, 'morocco').significant.some((x) => x.address === 'alliance.spain-1.scienceShares.france'));
  checked(g, () => topUpStage(g, () => Infinity, own));
  assert.deepEqual(only(g).topUp, { france: 4_500_000, portugal: 1_500_000 });
  checked(g, () => scienceStage(g, () => Infinity));
  const used = entries(g, 'sciencePayment').reduce((n, e) => n + (e.result.byAlliance ?? 0), 0);
  assert.ok(used > 1_800_000 && used < 2_100_000);
  assert.deepEqual([only(g).budget, only(g).topUp], [6_000_000 - used, {}]);
  const before = g.countries.reduce((n, c) => n + c.money, 0);
  checked(g, () => alliancePayoutStage(g));
  assert.deepEqual([only(g).budget, g.countries.reduce((n, c) => n + c.money, 0)], [0, before + 6_000_000 - used]);
  meet(g, { france: { leave: true } });
  g.turn = 3;
  pay(g, 'alliance.spain-1.budget', 1000);
  sets(g, 'alliance.spain-1.split.science', 1000);
  checked(g, () => topUpStage(g, () => Infinity, own));
  assert.deepEqual(only(g).topUp, { portugal: 1000 });
  meet(g, { spain: { dissolve: true } });
  assert.deepEqual(g.alliances, []);
});

test("calculate lets an alliance pay only its own member's scientists, within the top-up and the science part", () => {
  const g = funded({}, {}, 1000);
  sets(g, 'alliance.spain-1.topUp.france', 500);
  sets(g, 'alliance.spain-1.topUp.portugal', 2000);
  pay(g, 'alliance.spain-1.budget', 5000);
  const before = JSON.stringify([g.alliances, g.ledger, g.calcLog]);
  const good = { from: 'alliance.spain-1.budget', to: 'outside.economy.money', amount: 10, reason: 'scientists' };
  const attempt = (move: Partial<typeof good>, rule = 'sciencePayment', subject = 'france') =>
    () => calculate(g, { rule, section: '47', subject, inputs: {}, result: {}, moves: [{ ...good, ...move }] });
  assert.throws(attempt({ amount: 501 }), /topUp\.france would go below 0/);
  assert.throws(attempt({ amount: 1001 }, 'sciencePayment', 'portugal'), /split\.science would go below 0/);
  assert.throws(attempt({}, 'sciencePayment', 'morocco'), /topUp\.morocco would go below 0/);
  assert.throws(attempt({}, 'sciencePayment', 'peru'), /No rule allows/);
  assert.throws(attempt({}, 'sciencePayment', 'alliance.spain-1'), /No rule allows/);
  assert.throws(attempt({ to: 'france.money' }), /No rule allows/);
  assert.throws(attempt({ reason: 'gift' }), /No rule allows/);
  assert.throws(attempt({}, 'other'), /No rule allows/);
  assert.equal(JSON.stringify([g.alliances, g.ledger, g.calcLog]), before);
  attempt({})();
  assert.deepEqual([only(g).split.science, only(g).topUp.france, only(g).budget], [990, 490, 5990]);
});

/** What each sub-branch gets from these points, worked out turn-free: give by weight, cap, and give the rest again until nothing moves. */
function spread(want: Record<string, number>, room: Record<string, number>): Record<string, number> {
  const got: Record<string, number> = Object.fromEntries(open.map((k) => [k, 0]));
  let left = Object.values(want).reduce((a, b) => a + b, 0);
  for (const weight of [(k: string) => want[k] ?? 0, (k: string) => ((want[k] ?? 0) > 0 ? 0 : 1)]) for (let i = 0; i < 60 && left > 1e-9; i++) {
    const takers = open.filter((k) => weight(k) > 0 && got[k] < room[k] - 1e-12);
    const total = takers.reduce((a, k) => a + weight(k), 0);
    const now = left;
    for (const k of takers) { const n = Math.min((now * weight(k)) / total, room[k] - got[k]); got[k] += n; left -= n; }
  }
  return got;
}

test('a game with the test alliances and top-ups: every level and point follows from the payments, one level at most a turn', () => {
  const p = playedGame(testSeed, true, 2, true);
  const g = p.state;
  g.settings = structuredClone(g.settings);
  (g.settings.allianceShares as { science: number }).science = 0.3;
  (g.settings.defaultScientists as { highestExpertShare: number }).highestExpertShare = 1; // so that money is short for some members
  let [entriesSeen, caughtUp, together, toppedUp] = [0, 0, 0, 0];
  for (let t = 1; t <= 16; t++) {
    const old = new Map(g.countries.map((c) => [c.data.id, structuredClone(c.research)]));
    const members = g.alliances.map((a) => ({ id: a.id, ids: a.members.map((m) => m.countryId) }));
    const crowd = new Map(g.countries.map((c) => [c.data.id, people(c)]));
    p.play();
    const shares = (id: string): Record<string, number> => (Object.keys(old.get(id)?.share ?? {}).length > 0 ? (old.get(id)?.share as Record<string, number>) : Object.fromEntries(open.map((k) => [k, 1 / 19])));
    for (const a of members) {
      const points = new Map(entries(g, 'sciencePayment', t).filter((e) => a.ids.includes(e.subject)).map((e) => [e.subject, e.result.points]));
      const largest = Math.max(...a.ids.map((id) => crowd.get(id) as number));
      const level = (id: string, k: string): number => old.get(id)?.level[k as SubBranchKey] ?? 0;
      const top = Object.fromEntries(open.map((k) => [k, Math.max(...a.ids.map((id) => level(id, k)))]));
      const progress = Object.fromEntries(open.map((k) => [k, Math.max(...a.ids.filter((id) => level(id, k) === top[k]).map((id) => old.get(id)?.points[k] ?? 0))]));
      const cost = (k: string): number => 500 * 1.3 ** top[k];
      const room = Object.fromEntries(open.map((k) => [k, Math.min(cost(k) / (2 + Math.ceil((top[k] + 1) / 2)), cost(k) - progress[k])]));
      const wants = [...points].map(([id, n]) => Object.fromEntries(open.map((k) => [k, n * (shares(id)[k] ?? 0)])));
      const pool = Object.fromEntries(open.map((k) => [k, [...points].reduce((s, [id, n]) => s + (n * (shares(id)[k] ?? 0) * (crowd.get(id) as number)) / largest, 0)]));
      const all = [pool, ...wants].map((w) => spread(w, room));
      if (points.size > 1) together++;
      for (const k of open) {
        const n = Math.max(...all.map((x) => x[k]));
        const done = progress[k] + n >= cost(k) - 1e-6;
        for (const id of a.ids) {
          const c = get(g, id);
          const behind = level(id, k) < top[k];
          const want = level(id, k) + (behind || done ? 1 : 0);
          assert.equal(c.research.level[k] ?? 0, want, `turn ${t}, ${id}, ${k}`);
          near(c.research.points[k] ?? 0, done || want < top[k] ? 0 : progress[k] + n);
          if (behind) caughtUp++;
        }
        entriesSeen++;
      }
      assert.ok(g.alliances.every((x) => Object.keys(x.topUp).length === 0));
    }
    for (const e of entries(g, 'allianceTopUp', t)) for (const [k, n] of Object.entries(e.result)) if (k.startsWith('to.')) {
      const by = entries(g, 'sciencePayment', t).find((x) => x.subject === k.slice(3))?.result.byAlliance ?? 0;
      assert.ok(by <= n);
      if (by > 0) toppedUp++;
    }
    const inAlliance = new Set(members.flatMap((a) => a.ids));
    for (const e of entries(g, 'research', t)) assert.ok(!inAlliance.has(e.subject));
    for (const c of g.countries) {
      assert.equal(c.science, Object.values(c.research.level).reduce((x, y) => x + y, 0));
      for (const k of open) assert.ok((c.research.level[k] ?? 0) - (old.get(c.data.id)?.level[k] ?? 0) <= 1);
    }
  }
  assert.ok(entriesSeen > 500 && caughtUp > 50 && together > 10 && toppedUp > 0, `${entriesSeen}, ${caughtUp}, ${together}, ${toppedUp}`);
});

test('without alliances the new stages log nothing; nextTurn runs them in a normal turn', () => {
  const g = newGame(1);
  const n = g.calcLog.entries.length;
  allianceScienceShareStage(g);
  topUpStage(g, () => Infinity, own);
  assert.equal(g.calcLog.entries.length, n);
  const w = world();
  know(w, 'spain', 'mining', 2);
  nextTurn(w); // the checks of the accounts and the log run inside
  assert.deepEqual([has(w, 'france', 'mining'), has(w, 'peru', 'mining')], [[1, 0], [0, 0]]);
});
