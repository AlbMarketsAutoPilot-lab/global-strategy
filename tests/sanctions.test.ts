// Sanctions (Phase 8 step 5): who orders them, how they end, and what they do to relations, diplomacy, deals, agreements and trade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, noParts, type GameState } from '../src/game/state.ts';
import type { CountryState, GoodKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { tradeStage, type TradeOrder } from '../src/game/trade.ts';
import { dealStage, offerRefusal, surplusLeft, type DealOrder } from '../src/game/deals.ts';
import { agreementRefusal, agreementStage } from '../src/game/agreements.ts';
import { defaultTargets, diplomacyStage, setDiplomacyShares } from '../src/game/diplomacy.ts';
import { relation, relationsStage } from '../src/game/relations.ts';
import { blocked, blockedPairs, sanctionStage, type SanctionOrder, type SanctionResult, type SanctionTarget } from '../src/game/sanctions.ts';
import { yearlyReport } from '../src/game/report.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { openEconomy } from './open-budget.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
/** Runs one part of a turn and checks the accounts and the log. */
function checked<T>(g: GameState, run: () => T): T {
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const res = run();
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return res;
}
/** An alliance; the first member leads it. */
function ally(g: GameState, id: string, ...members: string[]): void {
  g.alliances.push({ id, name: id, leaderId: members[0], budget: 0, shares: noParts(), split: noParts(), diplomacyShares: {}, scienceShares: {}, topUp: {}, independence: {}, growth: {}, members: members.map((countryId) => ({ countryId, type: 'voluntary' as const })) });
  for (const m of members) get(g, m).allianceId = id;
}
const like = (g: GameState, a: string, b: string, value: number): void => {
  calculate(g, { rule: 'testRelation', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address: `world.relations.${[a, b].sort().join('|')}`, value }] });
};
const give = (g: GameState, id: string, r: GoodKey, amount: number): void => {
  calculate(g, { rule: 'extraction', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'test' }] });
};
const pay = (g: GameState, id: string, amount: number): void => {
  calculate(g, { rule: 'testMoney', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount, reason: 'test' }] });
  openEconomy(g, id);
};
const country = (id: string): SanctionTarget => ({ against: 'country', id });
const alliance = (id: string): SanctionTarget => ({ against: 'alliance', id });
const order = (g: GameState, orders: Record<string, SanctionOrder> = {}): SanctionResult[] => checked(g, () => sanctionStage(g, (id) => orders[id] ?? null));
const talk = (g: GameState, orders: Record<string, DealOrder> = {}): ReturnType<typeof dealStage> => checked(g, () => dealStage(g, (id) => orders[id] ?? null));
const market = (g: GameState, orders: TradeOrder[] = []): ReturnType<typeof tradeStage> => checked(g, () => tradeStage(g, orders));
const isBlocked = (g: GameState, a: string, b: string): boolean => {
  assert.equal(blocked(g, get(g, a), get(g, b)), blocked(g, get(g, b), get(g, a)));
  return blocked(g, get(g, a), get(g, b));
};
/** Spain and Italy (x, led by Spain), Japan and Chile (y, led by Japan). */
function twoAlliances(): GameState {
  const g = newGame(1);
  ally(g, 'x', 'spain', 'italy');
  ally(g, 'y', 'japan', 'chile');
  return g;
}

test('a leader sanctions a country: every member is bound, nobody else; it is stored, logged and in the report', () => {
  const g = twoAlliances();
  const [r] = order(g, { spain: { impose: [country('peru')] } });
  assert.equal(r.refusal, '');
  assert.deepEqual(g.sanctions, { 'x|country:peru': { allianceId: 'x', against: 'country', target: 'peru', sinceTurn: 1, status: 1 } });
  const e = g.calcLog.entries[r.calcId - 1];
  assert.deepEqual([e.rule, e.section, e.subject, e.result, e.note], ['sanction', '17', 'spain', { status: 1, refused: 0 }, 'started: sanction of the alliance x against peru']);
  assert.deepEqual([...blockedPairs(g)].sort(), ['italy|peru', 'peru|spain']);
  for (const [a, b] of [['spain', 'japan'], ['japan', 'peru'], ['peru', 'france'], ['spain', 'italy']]) assert.equal(isBlocked(g, a, b), false);
  for (const id of ['spain', 'italy', 'peru']) {
    assert.ok(yearlyReport(g, 1, id).significant.some((x) => x.address === 'world.sanctions.x|country:peru'), id);
  }
  for (const id of ['japan', 'france']) assert.ok(!yearlyReport(g, 1, id).significant.some((x) => x.address.startsWith('world.sanctions')), id);
});

test('a sanction against an alliance hits every pair of the two; two sanctions both ways hit each pair once', () => {
  const g = twoAlliances();
  order(g, { spain: { impose: [alliance('y')] }, japan: { impose: [alliance('x')] } });
  assert.equal(Object.keys(g.sanctions).length, 2);
  assert.deepEqual([...blockedPairs(g)].sort(), ['chile|italy', 'chile|spain', 'italy|japan', 'japan|spain']);
  checked(g, () => relationsStage(g));
  assert.equal(relation(g, 'japan', 'spain'), -10);
  order(g, { spain: { lift: [alliance('y')] } });
  assert.equal(blockedPairs(g).size, 4); // the other side's sanction still lasts
  order(g, { japan: { lift: [alliance('x')] } });
  assert.equal(blockedPairs(g).size, 0);
});

test('a sanction against a member is one against its whole alliance; a country under a sanction brings it into an alliance', () => {
  const g = twoAlliances();
  const [r] = order(g, { spain: { impose: [country('chile')] } });
  assert.deepEqual(Object.keys(g.sanctions), ['x|alliance:y']);
  assert.equal(g.calcLog.entries[r.calcId - 1].note, 'started: sanction of the alliance x against the alliance y, because of its member chile');
  assert.equal(blockedPairs(g).size, 4);
  assert.match(order(g, { spain: { impose: [country('japan')] } })[0].refusal, /already/);
  assert.equal(order(g, { spain: { lift: [country('japan')] } })[0].refusal, '');
  assert.equal(blockedPairs(g).size, 0);
  order(g, { spain: { impose: [country('peru')] } });
  get(g, 'peru').allianceId = 'y';
  assert.equal(blockedPairs(g).size, 6); // Peru, Japan and Chile with Spain and Italy
  assert.ok(yearlyReport(g, 1, 'japan').significant.some((x) => x.address === 'world.sanctions.x|country:peru'));
  assert.match(order(g, { spain: { impose: [country('peru')] } })[0].refusal, /already/);
  get(g, 'peru').allianceId = null; // it leaves: the sanction goes with it
  assert.deepEqual([...blockedPairs(g)].sort(), ['italy|peru', 'peru|spain']);
  assert.equal(order(g, { spain: { lift: [country('peru')] } })[0].refusal, '');
  assert.deepEqual(g.sanctions, {});
});

test('impossible orders are refused with a reason and change nothing', () => {
  const g = twoAlliances();
  order(g, { spain: { impose: [country('france')] } });
  const before = structuredClone(g.sanctions);
  const cases: [string, SanctionOrder, RegExp][] = [
    ['france', { impose: [country('spain')] }, /in none/],
    ['italy', { impose: [country('chile')] }, /only the leader/],
    ['italy', { lift: [country('france')] }, /only the leader/],
    ['spain', { impose: [country('atlantis')] }, /unknown country/],
    ['spain', { impose: [alliance('z')] }, /unknown alliance/],
    ['spain', { impose: [alliance('x')] }, /cannot sanction itself/],
    ['spain', { impose: [country('italy')] }, /own member/],
    ['spain', { impose: [country('spain')] }, /own member/],
    ['spain', { impose: [country('france')] }, /already/],
    ['spain', { impose: [{ against: 'planet', id: 'mars' } as unknown as SanctionTarget] }, /a country or an alliance/],
    ['spain', { lift: [country('chile')] }, /no such sanction/],
    ['japan', { lift: [country('france')] }, /no such sanction/],
  ];
  for (const [id, o, why] of cases) {
    const [r] = order(g, { [id]: o });
    assert.match(r.refusal, why);
    const e = g.calcLog.entries[r.calcId - 1];
    assert.deepEqual([e.rule, e.subject, e.result, e.changes], ['sanction', id, { refused: 1 }, []]);
    assert.deepEqual(g.sanctions, before);
  }
  const real = newGame(1); // no alliances until Phase 9
  for (const r of order(real, Object.fromEntries(real.countries.map((c) => [c.data.id, { impose: [country('france')] }])))) assert.match(r.refusal, /in none/);
  assert.deepEqual(real.sanctions, {});
});

test('members, leaders and alliances change while a sanction lasts', () => {
  const g = twoAlliances();
  order(g, { spain: { impose: [country('france'), alliance('y')] } });
  get(g, 'italy').allianceId = null; // leaves: free at once
  assert.equal(isBlocked(g, 'italy', 'france'), false);
  assert.equal(isBlocked(g, 'italy', 'chile'), false);
  get(g, 'greece').allianceId = 'x'; // joins: bound at once
  assert.equal(isBlocked(g, 'greece', 'france'), true);
  get(g, 'peru').allianceId = 'y'; // joins the target: hit at once
  assert.equal(isBlocked(g, 'peru', 'spain'), true);
  get(g, 'france').allianceId = 'y'; // the target joins another alliance and brings its sanction
  assert.equal(isBlocked(g, 'france', 'spain'), true);
  g.alliances[0].leaderId = 'greece'; // a new leader can lift it, the old one cannot
  const res = order(g, { spain: { lift: [alliance('y')] }, greece: { lift: [alliance('y')] } });
  assert.deepEqual(Object.fromEntries(res.map((r) => [r.countryId, r.refusal === ''])), { spain: false, greece: true });
  assert.equal(isBlocked(g, 'peru', 'spain'), true); // through France, its ally
  assert.equal(isBlocked(g, 'france', 'spain'), true);
  get(g, 'france').allianceId = 'x'; // joins the alliance that sanctions it
  assert.equal(isBlocked(g, 'france', 'spain'), false);
  order(g);
  assert.deepEqual(g.sanctions, {});
  const e = g.calcLog.entries.at(-1);
  assert.deepEqual([e?.rule, e?.note], ['sanctionEnd', 'the country has joined the alliance: sanction of the alliance x against france']);
});

test('a sanction ends when either alliance is gone', () => {
  for (const gone of ['x', 'y']) {
    const g = twoAlliances();
    order(g, { spain: { impose: [alliance('y')] } });
    g.alliances = g.alliances.filter((a) => a.id !== gone);
    for (const c of g.countries) if (c.allianceId === gone) c.allianceId = null;
    assert.equal(blockedPairs(g).size, 0);
    order(g);
    assert.deepEqual(g.sanctions, {});
    assert.match(g.calcLog.entries.at(-1)?.note ?? '', /gone/);
  }
});

test('relations: −50 in the target, also without a relation before, and recovery after it is lifted', () => {
  const g = newGame(1);
  ally(g, 'x', 'spain', 'italy');
  like(g, 'chile', 'italy', 40);
  order(g, { spain: { impose: [country('chile')] } });
  const first = g.calcLog.nextId;
  checked(g, () => relationsStage(g));
  assert.equal(relation(g, 'chile', 'spain'), -10);
  assert.equal(relation(g, 'chile', 'italy'), 22);
  assert.deepEqual(Object.keys(g.relations).sort(), ['chile|italy', 'chile|spain', 'italy|spain']); // the two allies like each other (Phase 9 step 3)
  const e = g.calcLog.entries.filter((x) => x.id >= first).find((x) => x.note === 'chile and spain');
  assert.deepEqual(e?.result, { diplomacy: 0, trade: 0, sanction: -50, target: -50, relation: -10 });
  checked(g, () => relationsStage(g));
  assert.equal(relation(g, 'chile', 'spain'), -18);
  order(g, { spain: { lift: [country('chile')] } });
  checked(g, () => relationsStage(g));
  assert.ok(Math.abs(relation(g, 'chile', 'spain') + 14.4) < 1e-9);
  assert.equal(g.calcLog.entries.filter((x) => x.note === 'chile and spain').at(-1)?.result.sanction, undefined);
  for (const relationPenalty of [-1, 101, NaN]) {
    assert.throws(() => relationsStage(newGame(1, { ...settings, sanctions: { relationPenalty } } as unknown as Settings)), /relationPenalty/);
  }
});

test('default diplomacy money avoids sanctioned countries in both directions; an own order may still pay them', () => {
  const g = newGame(1);
  ally(g, 'x', 'spain', 'italy');
  assert.ok(defaultTargets(g).get('spain')?.has('france') && defaultTargets(g).get('france')?.has('italy'));
  order(g, { spain: { impose: [country('france')] } });
  for (const [a, b] of [['spain', 'france'], ['france', 'spain'], ['italy', 'france'], ['france', 'italy']]) assert.equal(defaultTargets(g).get(a)?.has(b), false);
  assert.ok(defaultTargets(g).get('france')?.has('germany'));
  for (const id of ['spain', 'france']) {
    calculate(g, { rule: 'testMoney', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount: 1_000_000, reason: 'test' }],
      sets: [{ address: `${id}.budget.diplomacy`, value: 1_000_000 }, { address: `${id}.nationalIncome`, value: 1_000_000 }] });
  }
  checked(g, () => setDiplomacyShares(g, get(g, 'france'), { spain: 1 }));
  checked(g, () => diplomacyStage(g));
  const paid = (id: string): Record<string, number> => g.calcLog.entries.find((e) => e.rule === 'diplomacyPayment' && e.subject === id)?.result ?? {};
  assert.equal(paid('spain')['to.france'], undefined);
  assert.ok(paid('france')['to.x'] > 0); // Spain's whole alliance (Phase 9 step 3)
  checked(g, () => relationsStage(g));
  const e = g.calcLog.entries.find((x) => x.rule === 'relation' && x.note === 'france and spain');
  assert.deepEqual([e?.result.diplomacy, e?.result.sanction, e?.result.target], [40, -50, -10]);
});

test('open offers, agreements and proposals end; new ones are refused; agreed deals pause and go on', () => {
  const g = newGame(1);
  ally(g, 'x', 'spain', 'italy');
  for (const [a, b] of [['spain', 'chile'], ['italy', 'chile'], ['spain', 'japan']]) like(g, a, b, 30);
  give(g, 'chile', 'copperKt', 100);
  for (const id of ['spain', 'italy', 'japan']) pay(g, id, 1e9);
  checked(g, () => agreementStage(g, (id) => (id === 'spain' ? { propose: ['chile', 'japan'] } : id === 'italy' ? { propose: ['chile'] } : id === 'chile' ? { accept: [] } : null)));
  assert.deepEqual(Object.entries(g.agreements).map(([k, a]) => [k, a.status]).sort(), [['chile|italy', 1], ['chile|spain', 1], ['japan|spain', 2]]);
  const [once, standing, open] = talk(g, {
    chile: { offers: [{ side: 'sell', with: 'spain', resource: 'copperKt', amount: 60 }, { side: 'sell', with: 'japan', resource: 'copperKt', amount: 30, standing: true }, { side: 'sell', with: 'italy', resource: 'copperKt', amount: 10 }] },
    spain: {}, japan: {}, italy: {} }).map((r) => r.deal);
  talk(g, { spain: { accept: [once] }, japan: { accept: [standing] }, italy: {}, chile: {} });
  assert.equal(surplusLeft(g, get(g, 'chile'), 'copperKt'), 0);
  order(g, { spain: { impose: [country('chile')] } });
  checked(g, () => agreementStage(g, () => ({})));
  assert.deepEqual(Object.keys(g.agreements), ['japan|spain']);
  assert.match(agreementRefusal(g, 'spain', 'propose', 'chile'), /sanction/);
  assert.match(agreementRefusal(g, 'chile', 'propose', 'italy'), /sanction/);
  talk(g, { spain: {}, japan: {}, italy: {}, chile: {} });
  assert.deepEqual(Object.values(g.deals).map((d) => [d.id, d.status]), [[once, 2], [standing, 2]]); // the open offer to Italy is over
  assert.ok(!(String(open) in g.deals));
  assert.match(offerRefusal(g, 'chile', { side: 'sell', with: 'italy', resource: 'copperKt', amount: 1 }), /sanction/);
  assert.match(offerRefusal(g, 'spain', { side: 'buy', with: 'chile', resource: 'copperKt', amount: 1 }), /sanction/);
  assert.equal(surplusLeft(g, get(g, 'chile'), 'copperKt'), 70); // the paused deal ties nothing up
  const paused = market(g);
  assert.deepEqual(paused.deals.map((d) => [d.deal.id, d.amount]), [[standing, 30]]);
  assert.equal(get(g, 'spain').stocks.copperKt, 0);
  const e = g.calcLog.entries.find((x) => x.rule === 'dealPaused');
  assert.deepEqual([e?.subject, e?.inputs, e?.result], ['spain', { deal: once, copperKtAgreed: 60 }, { copperKt: 0 }]);
  order(g, { spain: { lift: [country('chile')] } });
  const after = market(g);
  assert.deepEqual(after.deals.map((d) => [d.deal.id, d.amount]).sort(), [[once, 47], [standing, 23]].sort()); // 70 left for 60 + 30: the same share
  assert.deepEqual(Object.keys(g.deals), [String(standing)]);
});

test('a country without its own orders ends a paused deal once the relation is below −20', () => {
  const g = newGame(1);
  ally(g, 'x', 'spain');
  give(g, 'chile', 'copperKt', 100);
  pay(g, 'spain', 1e9);
  talk(g, { spain: { offers: [{ side: 'buy', with: 'chile', resource: 'copperKt', amount: 10, standing: true }] } });
  order(g, { spain: { impose: [country('chile')] } });
  const left: number[] = [];
  for (let k = 0; k < 4; k++) {
    talk(g, { spain: {} });
    left.push(Object.keys(g.deals).length);
    relationsStage(g);
  }
  assert.deepEqual(left, [1, 1, 1, 0]); // relation 0, −10, −18, −24.4
});
