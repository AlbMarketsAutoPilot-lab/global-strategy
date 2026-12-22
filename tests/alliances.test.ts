// Alliances (Phase 9 step 1): found, join, ask, leave, expel, dissolve, waits, the chance, refusals, the test plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, noParts, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog, newCalcLog, valueAt } from '../src/game/calclog.ts';
import { acceptanceChance, allianceStage, type AllianceOrder, type AllianceResult } from '../src/game/alliances.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { newRandomState } from '../src/game/random.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { sanctionStage } from '../src/game/sanctions.ts';
import { allied } from '../src/game/trade.ts';
import { stages } from '../src/game/turn.ts';
import { position } from '../src/dev/fingerprint.ts';
import { playedGame, testSeed } from '../src/dev/planned-turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const like = (g: GameState, a: string, b: string, value: number): void => {
  calculate(g, { rule: 'testRelation', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address: `world.relations.${[a, b].sort().join('|')}`, value }] });
};
/** The stage with these orders; every other country has none. Checks the accounts and the log. */
function meet(g: GameState, orders: Record<string, AllianceOrder> = {}): AllianceResult[] {
  const [l, v] = [snapshot(g), calcSnapshot(g)];
  const res = allianceStage(g, (id) => orders[id] ?? null);
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  for (const c of g.countries) { // the country and the alliance always say the same
    const inside = g.alliances.filter((a) => a.members.some((m) => m.countryId === c.data.id)).map((a) => a.id);
    assert.deepEqual(inside, c.allianceId === null ? [] : [c.allianceId]);
  }
  for (const a of g.alliances) assert.ok(a.members.length >= 2 && a.members.some((m) => m.countryId === a.leaderId), a.id);
  return res;
}
const short = (res: AllianceResult[]): string[] => res.map((r) => `${r.countryId} ${r.what}${r.with === '' ? '' : ` ${r.with}`}${r.refusal === '' ? '' : `: ${r.refusal}`}`);
const members = (g: GameState, leader: string): string[] => g.alliances.find((a) => a.leaderId === leader)?.members.map((m) => m.countryId) ?? [];
const withRules = (g: GameState, change: Record<string, number>): GameState['settings'] => ({ ...g.settings, alliances: { ...g.settings.alliances, ...change } }) as unknown as GameState['settings'];
const next = (g: GameState): void => { g.turn += 1; };
/** Spain leads these countries; everyone involved likes Spain fully, so the chance is 1. */
function spainWith(...others: string[]): GameState {
  const g = newGame(1);
  for (const o of others) {
    like(g, 'spain', o, 100);
    meet(g, { spain: { invite: [o] } });
  }
  assert.deepEqual(members(g, 'spain'), ['spain', ...others]);
  return g;
}

test('an accepted invitation founds an alliance: the inviter leads, both are members, and it is logged and reported', () => {
  const g = newGame(1);
  like(g, 'spain', 'portugal', 100);
  assert.deepEqual(short(meet(g, { spain: { invite: ['portugal'] } })), ['spain invite portugal', 'portugal accept spain']);
  assert.deepEqual(g.alliances, [{ id: 'spain-1', name: 'Alliance of Spain', leaderId: 'spain', budget: 0, shares: settings.allianceShares, split: noParts(), diplomacyShares: {}, scienceShares: {}, topUp: {}, independence: {}, growth: {}, members: [{ countryId: 'spain', type: 'voluntary' }, { countryId: 'portugal', type: 'voluntary' }] }]);
  assert.ok(allied(get(g, 'spain'), get(g, 'portugal')));
  assert.deepEqual([g.invitations, g.allianceWaits], [{}, {}]);
  const e = g.calcLog.entries.at(-1);
  assert.deepEqual([e?.rule, e?.subject, e?.inputs, e?.note], ['allianceMember', 'portugal', { relation: 100, chance: 1 }, 'accepted the invitation of spain: member of the alliance spain-1']);
  for (const id of ['spain', 'portugal']) {
    const r = yearlyReport(g, 1, id);
    const changed = r.significant.map((x) => x.address);
    assert.ok(changed.includes('spain.membership.spain-1') && changed.includes('portugal.membership.spain-1'), id);
    assert.ok(reportText(r).some((x) => x.startsWith('membership.spain-1: 0 → 1')), id);
  }
  assert.ok(!yearlyReport(g, 1, 'italy').significant.some((x) => x.address.includes('membership')));
});

test('a newcomer must border any member, by land or sea, not only the leader', () => {
  const g = spainWith('france');
  like(g, 'spain', 'germany', 100);
  assert.ok(![...get(g, 'spain').landNeighbours, ...get(g, 'spain').seaNeighbours].some((n) => n.id === 'germany'));
  assert.deepEqual(short(meet(g, { spain: { invite: ['germany'] } })), ['spain invite germany', 'germany accept spain']);
  next(g);
  assert.deepEqual(short(meet(g, { france: { leave: true } })), ['france leave']);
  assert.deepEqual(members(g, 'spain'), ['spain', 'germany']); // no longer connected, but still members
  const alone = newGame(1);
  like(alone, 'spain', 'germany', 100);
  assert.deepEqual(short(meet(alone, { spain: { invite: ['germany'] } })), ['spain invite germany: germany borders no member']);
});

test('relations: 20 to invite and to accept, 50 without own orders', () => {
  const g = newGame(1);
  like(g, 'spain', 'portugal', 19.999);
  assert.match(short(meet(g, { spain: { invite: ['portugal'] } }))[0], /the relation is 19.999, below 20$/);
  like(g, 'spain', 'portugal', 20);
  meet(g, { spain: { invite: ['portugal'] }, portugal: {} });
  assert.equal(g.invitations['spain|portugal'].status, 1);
  next(g);
  like(g, 'spain', 'portugal', 19);
  const low = structuredClone(g);
  assert.match(short(meet(low, { portugal: { accept: ['spain'] } }))[0], /below 20$/);
  assert.deepEqual([low.alliances, low.invitations, low.allianceWaits], [[], {}, { 'spain|portugal': 7 }]); // it was the last turn for an answer
  like(g, 'spain', 'portugal', 20);
  assert.deepEqual(short(meet(g, { portugal: { accept: ['spain'] } })), ['portugal accept spain']);
  const auto = newGame(1);
  like(auto, 'spain', 'portugal', 49.999);
  const before = JSON.stringify(auto.random);
  assert.deepEqual(short(meet(auto, { spain: { invite: ['portugal'] } })), ['spain invite portugal', 'portugal refuse spain']);
  assert.match(auto.calcLog.entries.at(-1)?.note ?? '', /below 50$/);
  assert.equal(JSON.stringify(auto.random), before); // nothing drawn
});

test('the chance is (relation − 20) ÷ 80 and follows the seed', () => {
  for (const [r, odds] of [[-50, 0], [20, 0], [50, 0.375], [70, 0.625], [90, 0.875], [100, 1]]) assert.equal(acceptanceChance(r, settings), odds);
  const start = newGame(1);
  const one = (seed: number, r: number): boolean => { // the same world, only the random numbers of another seed; without the slow account checks
    const g: GameState = { ...start, countries: start.countries.map((c) => ({ ...c })), alliances: [], invitations: {}, allianceWaits: {}, relations: {}, calcLog: newCalcLog(), random: newRandomState(seed) };
    like(g, 'spain', 'portugal', r);
    const res = allianceStage(g, (id) => (id === 'spain' ? { invite: ['portugal'] } : null));
    assert.equal(g.calcLog.entries[(res[1].calcId) - 1].inputs.chance, (r - 20) / 80);
    assert.equal(g.alliances.length, res[1].what === 'accept' ? 1 : 0);
    return res[1].what === 'accept';
  };
  const count = (r: number): number => Array.from({ length: 200 }, (_, i) => one(i, r)).filter(Boolean).length / 200;
  assert.ok(Math.abs(count(50) - 0.375) < 0.1);
  assert.ok(Math.abs(count(70) - 0.625) < 0.1);
  assert.equal(one(7, 60), one(7, 60));
});

test('a country without orders takes the invitation with the highest relation', () => {
  const g = newGame(1);
  like(g, 'spain', 'portugal', 99);
  like(g, 'morocco', 'portugal', 100);
  const res = short(meet(g, { spain: { invite: ['portugal'] }, morocco: { invite: ['portugal'] } }));
  assert.equal(res.at(-1), 'portugal accept morocco');
  assert.deepEqual([g.invitations, g.allianceWaits], [{}, {}]); // Spain's invitation ended, without a wait
  assert.match(g.calcLog.entries.at(-1)?.note ?? '', /^portugal is in an alliance: invitation, spain and portugal$/);
});

test('an answer can come in the next turn; after that it counts as a refusal with 5 turns to wait', () => {
  const g = newGame(1);
  like(g, 'spain', 'portugal', 100);
  meet(g, { spain: { invite: ['portugal'] }, portugal: {} });
  assert.match(short(meet(g, { spain: { invite: ['portugal'] }, portugal: {} }))[0], /still open$/);
  next(g);
  meet(g, { portugal: {} });
  assert.deepEqual([g.invitations, g.allianceWaits], [{}, { 'spain|portugal': 7 }]);
  for (; g.turn < 7; next(g)) assert.match(short(meet(g, { spain: { invite: ['portugal'] } }))[0], /again from turn 7$/);
  assert.deepEqual(short(meet(g, { spain: { invite: ['portugal'] } })), ['spain invite portugal', 'portugal accept spain']);
  assert.deepEqual(g.allianceWaits, {});
});

test('the wait holds for one leader only, in one direction', () => {
  const g = newGame(1);
  for (const [a, b] of [['spain', 'portugal'], ['morocco', 'portugal']]) like(g, a, b, 100);
  meet(g, { spain: { invite: ['portugal'] }, portugal: {} });
  next(g);
  assert.deepEqual(short(meet(g, { portugal: { refuse: ['spain'] } })), ['portugal refuse spain']);
  assert.deepEqual(g.allianceWaits, { 'spain|portugal': 7 });
  assert.deepEqual(short(meet(g, { portugal: { invite: ['spain'] }, spain: {} })), ['portugal invite spain']);
  assert.deepEqual(short(meet(g, { morocco: { invite: ['portugal'] }, spain: {} })), ['morocco invite portugal', 'portugal accept morocco']);
});

test('two countries that invite each other: the older invitation, then the order of the countries', () => {
  const start = (): GameState => { const g = newGame(1); like(g, 'spain', 'portugal', 100); return g; };
  const g = start();
  meet(g, { portugal: { invite: ['spain'] }, spain: { invite: ['portugal'] } });
  next(g);
  assert.deepEqual(short(meet(g, { portugal: { accept: ['spain'] }, spain: { accept: ['portugal'] } })), ['spain accept portugal', 'portugal accept spain: spain does not lead its alliance']);
  assert.deepEqual([members(g, 'portugal'), g.invitations], [['portugal', 'spain'], {}]); // Spain comes first in the list, so its answer counts first
  const older = start();
  older.settings = withRules(older, { offerTurns: 2 });
  meet(older, { spain: { invite: ['portugal'] }, portugal: {} });
  next(older);
  meet(older, { spain: {}, portugal: { invite: ['spain'] } });
  next(older);
  assert.equal(short(meet(older, { spain: { accept: ['portugal'] }, portugal: { accept: ['spain'] } }))[0], 'portugal accept spain');
  assert.deepEqual(members(older, 'spain'), ['spain', 'portugal']);
});

test('asking to join: the leader decides; without orders it takes nobody', () => {
  const g = spainWith('france');
  like(g, 'spain', 'portugal', 20);
  const alone = structuredClone(g);
  assert.deepEqual(short(meet(alone, { portugal: { ask: ['spain'] } })), ['portugal ask spain', 'spain refuse portugal']);
  assert.deepEqual(alone.allianceWaits, { 'spain|portugal': 6 });
  meet(g, { portugal: { ask: ['spain'] }, spain: {} });
  assert.equal(g.invitations['spain|portugal'].status, 2);
  assert.match(short(meet(g, { spain: { invite: ['portugal'] }, portugal: { ask: ['spain'] } })).join(), /has asked to join: answer it,portugal ask spain: its request is still open/);
  next(g);
  assert.match(short(meet(structuredClone(g), { portugal: { accept: ['spain'] }, spain: {} }))[0], /no open invitation or request/); // it cannot answer its own request
  assert.deepEqual(short(meet(g, { spain: { accept: ['portugal'] } })), ['spain accept portugal']);
  assert.deepEqual(members(g, 'spain'), ['spain', 'france', 'portugal']);
});

test('leave, expel and the end of an alliance with only its leader', () => {
  const g = spainWith('france', 'portugal');
  assert.deepEqual(short(meet(g, { france: { leave: true } })), ['france leave']);
  assert.deepEqual([members(g, 'spain'), g.allianceWaits], [['spain', 'portugal'], { 'spain|france': 6 }]);
  next(g);
  assert.deepEqual(short(meet(g, { spain: { expel: ['portugal'] } })), ['spain expel portugal']);
  assert.deepEqual([g.alliances, get(g, 'spain').allianceId, g.allianceWaits], [[], null, { 'spain|france': 6, 'spain|portugal': 7 }]);
  assert.match(g.calcLog.entries.at(-1)?.note ?? '', /^only the leader was left: the alliance spain-1 has ended$/);
  assert.equal(valueAt(g, 'spain.membership.spain-1'), 0);
  assert.ok(yearlyReport(g, 2, 'portugal').significant.some((x) => x.address === 'portugal.membership.spain-1' && x.end === 0));
});

test('a country can leave one alliance and join another in the same turn', () => {
  const g = spainWith('portugal', 'france');
  like(g, 'italy', 'greece', 100);
  like(g, 'italy', 'france', 100);
  meet(g, { italy: { invite: ['greece'] } });
  next(g);
  assert.deepEqual(short(meet(g, { france: { leave: true, ask: ['italy'] }, italy: {} })), ['france leave', 'france ask italy']);
  next(g);
  meet(g, { italy: { accept: ['france'] } });
  assert.deepEqual([members(g, 'spain'), members(g, 'italy')], [['spain', 'portugal'], ['italy', 'greece', 'france']]);
  const h = spainWith('portugal', 'france');
  like(h, 'italy', 'greece', 100);
  like(h, 'italy', 'france', 100);
  meet(h, { italy: { invite: ['greece'] } });
  const l = short(meet(h, { spain: { expel: ['france'] }, italy: { invite: ['france'] } }));
  assert.deepEqual(l, ['spain expel france', 'italy invite france', 'france accept italy']);
});

test('dissolving frees the voluntary members; forced members stay under the leader and cannot leave', () => {
  const g = spainWith('france', 'portugal');
  calculate(g, { rule: 'testForced', section: 'test', subject: 'france', inputs: {}, result: {}, sets: [{ address: 'france.membership.spain-1', value: 2 }] });
  assert.deepEqual(short(meet(g, { france: { leave: true } })), ['france leave: a forced member cannot leave before it was better than the leader for 10 turns in a row: 0 so far']);
  assert.deepEqual(short(meet(g, { spain: { dissolve: true } })), ['spain dissolve']);
  assert.deepEqual(g.alliances[0].members, [{ countryId: 'spain', type: 'voluntary' }, { countryId: 'france', type: 'forced' }]);
  const h = spainWith('france', 'portugal');
  meet(h, { spain: { dissolve: true } });
  assert.deepEqual([h.alliances, h.allianceWaits, get(h, 'france').allianceId], [[], {}, null]);
  assert.deepEqual(short(meet(h, { spain: { invite: ['france'] } })), ['spain invite france', 'france accept spain']); // no wait after dissolving
  const w = spainWith('france', 'portugal'); // dissolving does not end a wait
  meet(w, { france: { leave: true } });
  next(w);
  meet(w, { spain: { dissolve: true } });
  assert.match(short(meet(w, { spain: { invite: ['france'] } }))[0], /again from turn 6$/);
});

test('changes count in the same turn: a new member brings its sanction and is bound by those of the alliance', () => {
  const g = spainWith('france');
  sanctionStage(g, (id) => (id === 'spain' ? { impose: [{ against: 'country', id: 'portugal' }] } : null));
  assert.equal(Object.keys(g.sanctions).length, 1);
  like(g, 'spain', 'portugal', 100);
  const before = [snapshot(g), calcSnapshot(g)] as const;
  allianceStage(g, (id) => (id === 'spain' ? { invite: ['portugal'] } : null));
  sanctionStage(g);
  assert.deepEqual([...checkLedger(before[0], g), ...checkCalcLog(before[1], g)], []);
  assert.deepEqual(g.sanctions, {});
  assert.match(String(stages.internationalActions), /allianceStage\(state\); sanctionStage/);
});

test('impossible orders are refused with a reason and change nothing', () => {
  const g = spainWith('france', 'portugal');
  for (const [a, b, r] of [['italy', 'greece', 100], ['spain', 'morocco', 10], ['spain', 'italy', 100], ['france', 'italy', 100], ['egypt', 'libya', 100], ['spain', 'chile', 100], ['chile', 'argentina', 100]] as const) like(g, a, b, r);
  meet(g, { italy: { invite: ['greece'] } });
  meet(g, { egypt: { invite: ['libya'] }, libya: {} });
  const cases: [string, AllianceOrder, RegExp][] = [
    ['peru', { leave: true }, /in no alliance$/], ['spain', { leave: true }, /only dissolve it$/],
    ['peru', { dissolve: true }, /in no alliance$/], ['france', { dissolve: true }, /only the leader can dissolve/],
    ['peru', { expel: ['spain'] }, /in no alliance$/], ['france', { expel: ['portugal'] }, /only the leader can expel$/], ['spain', { expel: ['spain'] }, /cannot expel itself$/], ['spain', { expel: ['italy'] }, /italy is not a member$/], ['spain', { expel: ['atlantis'] }, /unknown country: atlantis$/],
    ['peru', { accept: ['spain'] }, /no open invitation or request from spain$/], ['peru', { refuse: ['spain'] }, /no open invitation/], ['egypt', { accept: ['libya'] }, /no open invitation/], ['peru', { accept: ['atlantis'] }, /unknown country/],
    ['peru', { invite: ['peru'] }, /cannot invite itself$/], ['peru', { invite: ['atlantis'] }, /unknown country/], ['france', { invite: ['italy'] }, /only the leader can invite$/], ['spain', { invite: ['france'] }, /already a member$/], ['spain', { invite: ['italy'] }, /another alliance and must leave it first$/], ['spain', { invite: ['chile'] }, /chile borders no member$/], ['spain', { invite: ['morocco'] }, /relation is 10, below 20$/], ['egypt', { invite: ['libya'] }, /still open$/],
    ['peru', { ask: ['peru'] }, /cannot ask itself$/], ['peru', { ask: ['atlantis'] }, /unknown country/], ['peru', { ask: ['chile'] }, /invite it instead$/], ['france', { ask: ['italy'] }, /must leave it first$/], ['chile', { ask: ['spain'] }, /chile borders no member$/], ['morocco', { ask: ['spain'] }, /below 20$/], ['italy', { ask: ['spain'] }, /must leave it first$/], ['morocco', { ask: ['france'] }, /france does not lead its alliance$/],
  ];
  for (const [id, order, reason] of cases) {
    const h = structuredClone(g);
    const before = JSON.stringify([h.alliances, h.invitations, h.allianceWaits, h.countries]);
    const res = meet(h, { egypt: {}, libya: {}, [id]: order });
    assert.equal(res.length, 1, `${id} ${JSON.stringify(order)}`);
    assert.match(res[0].refusal, reason);
    assert.equal(JSON.stringify([h.alliances, h.invitations, h.allianceWaits, h.countries]), before);
    const e = h.calcLog.entries[res[0].calcId - 1];
    assert.deepEqual([e.rule, e.subject, e.result.refused], ['allianceOrder', id, 1]);
    assert.ok(e.note?.endsWith(res[0].refusal));
  }
});

test('without orders nothing is logged or drawn; bad settings stop the game', () => {
  const g = newGame(1);
  const before = position(g);
  allianceStage(g);
  assert.equal(position(g), before);
  for (const bad of [{ lowestRelation: 101 }, { autoRelation: 10 }, { chanceRange: 0 }, { waitTurns: 1.5 }, { offerTurns: -1 }] as unknown as Record<string, number>[]) {
    const h = newGame(1);
    h.settings = withRules(h, bad);
    assert.throws(() => allianceStage(h), new RegExp(`alliances.${Object.keys(bad)[0]}`));
  }
});

test('the test plan: 15 turns twice are identical, alliances are founded, left and ended by the rules', () => {
  const run = () => {
    const p = playedGame(testSeed, true, null, true);
    for (let t = 1; t <= 15; t++) {
      p.play();
      for (const a of p.state.alliances) {
        assert.ok(a.members.length >= 2 && a.members.length <= 10);
        assert.equal(a.members.filter((m) => m.countryId === a.leaderId).length, 1);
      }
      const all = p.state.alliances.flatMap((a) => a.members.map((m) => m.countryId));
      assert.equal(new Set(all).size, all.length);
    }
    return p.state;
  };
  const [a, b] = [run(), run()];
  assert.ok(position(a) === position(b));
  const joined = a.calcLog.entries.filter((e) => e.note?.startsWith('accepted the invitation'));
  assert.ok(joined.length > 10);
  for (const e of joined) assert.ok(e.inputs.relation >= 50 && e.inputs.chance === (e.inputs.relation - 20) / 80);
  assert.ok(a.calcLog.entries.some((e) => e.note?.startsWith('left the alliance')));
  assert.ok(!a.calcLog.entries.some((e) => e.rule === 'allianceOrder')); // the plan gives no impossible orders
});
