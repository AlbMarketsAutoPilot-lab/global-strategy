// Trade agreements (Phase 8 step 4): start, end, answers, half the transport cost for every good, refusals.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState, GoodKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { tradeResources, tradeStage, transportRate } from '../src/game/trade.ts';
import { dealStage } from '../src/game/deals.ts';
import { agreementStage, type AgreementOrder, type AgreementResult } from '../src/game/agreements.ts';
import { diplomacyStage } from '../src/game/diplomacy.ts';
import { relation } from '../src/game/relations.ts';
import { yearlyReport } from '../src/game/report.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { distanceKm } from '../src/maps/distance.ts';
import { openEconomy } from './open-budget.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const pairOf = (a: string, b: string): string => [a, b].sort().join('|');
const like = (g: GameState, a: string, b: string, value: number): void => {
  calculate(g, { rule: 'testRelation', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address: `world.relations.${pairOf(a, b)}`, value }] });
};
const give = (g: GameState, id: string, r: GoodKey, amount: number): void => {
  calculate(g, { rule: 'extraction', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: `outside.nature.${r}`, to: `${id}.stocks.${r}`, amount, reason: 'test' }] });
};
const pay = (g: GameState, id: string, amount: number): void => {
  calculate(g, { rule: 'testMoney', section: 'test', subject: id, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount, reason: 'test' }] });
  openEconomy(g, id);
};
/** The agreements in stage 6 with these orders; every other country has none. Checks the accounts and the log. */
function talk(g: GameState, orders: Record<string, AgreementOrder> = {}): AgreementResult[] {
  const l = snapshot(g);
  const v = calcSnapshot(g);
  const res = agreementStage(g, (id) => orders[id] ?? null);
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return res;
}
const status = (g: GameState, a: string, b: string): number => g.agreements[pairOf(a, b)]?.status ?? 0;
/** A world where these two have an agreement. */
function agreed(a: string, b: string): GameState {
  const g = newGame(1);
  like(g, a, b, 20);
  talk(g, { [a]: { propose: [b] } });
  assert.equal(status(g, a, b), 2);
  return g;
}

test('a country without orders accepts from relation 20, in the same turn, and both steps are logged', () => {
  const g = newGame(1);
  like(g, 'spain', 'chile', 20);
  const res = talk(g, { spain: { propose: ['chile'] } });
  assert.deepEqual(res.map((r) => [r.countryId, r.what, r.with, r.refusal]), [['spain', 'propose', 'chile', ''], ['chile', 'accept', 'spain', '']]);
  assert.deepEqual(g.agreements, { 'chile|spain': { proposedBy: 'spain', proposedTurn: 1, status: 2 } });
  const logged = res.map((r) => g.calcLog.entries[r.calcId - 1]);
  assert.deepEqual(logged.map((e) => [e.rule, e.subject, e.inputs.relation, e.result.status, e.note]), [
    ['agreementOffer', 'spain', 20, 1, 'proposed: trade agreement with chile'], ['agreementAnswer', 'chile', 20, 2, 'accepted: trade agreement with spain']]);
  const changed = yearlyReport(g, 1, 'chile').significant.map((x) => x.address);
  assert.ok(changed.includes('world.agreements.chile|spain'));
  like(g, 'japan', 'chile', 19.999);
  const [no] = talk(g, { japan: { propose: ['chile'] } });
  assert.match(no.refusal, /below 20/);
  assert.equal(status(g, 'japan', 'chile'), 0);
});

test('a country with orders answers the next turn; the relation must still be 20; an unanswered proposal lapses', () => {
  const start = (): GameState => {
    const g = newGame(1);
    like(g, 'spain', 'chile', 25);
    talk(g, { spain: { propose: ['chile'] }, chile: {} });
    assert.equal(status(g, 'spain', 'chile'), 1);
    assert.equal(transportRate(g, get(g, 'spain'), get(g, 'chile')), transportRate(newGame(1), get(g, 'spain'), get(g, 'chile')));
    g.turn = 2;
    return g;
  };
  const yes = start();
  talk(yes, { spain: {}, chile: { accept: ['spain'] } });
  assert.equal(status(yes, 'spain', 'chile'), 2);
  const no = start();
  talk(no, { spain: {}, chile: { refuse: ['spain'] } });
  assert.equal(status(no, 'spain', 'chile'), 0);
  const back = start();
  talk(back, { spain: { cancel: ['chile'] }, chile: {} });
  assert.equal(status(back, 'spain', 'chile'), 0);
  const both = start();
  assert.equal(talk(both, { spain: {}, chile: { propose: ['spain'] } })[0].what, 'accept');
  assert.equal(status(both, 'spain', 'chile'), 2);
  const colder = start();
  like(colder, 'spain', 'chile', 19);
  assert.match(talk(colder, { spain: {}, chile: { accept: ['spain'] } })[0].refusal, /below 20/);
  assert.equal(status(colder, 'spain', 'chile'), 0);
  assert.deepEqual([colder.calcLog.entries.at(-1)?.rule, colder.calcLog.entries.at(-1)?.note], ['agreementEnd', 'nobody answered: trade agreement of chile and spain']);
  const auto = start(); // chile has no orders any more
  like(auto, 'spain', 'chile', 19);
  assert.equal(talk(auto)[0].what, 'refuse');
  assert.equal(status(auto, 'spain', 'chile'), 0);
  const cross = newGame(1);
  like(cross, 'spain', 'chile', 25);
  assert.deepEqual(talk(cross, { spain: { propose: ['chile'] }, chile: { propose: ['spain'] } }).map((r) => r.what).sort(), ['accept', 'propose']);
  assert.equal(status(cross, 'spain', 'chile'), 2);
});

test('it stays from relation 10, ends below 10, by either side, and between new allies', () => {
  const g = agreed('spain', 'chile');
  like(g, 'spain', 'chile', 10);
  assert.deepEqual(talk(g), []);
  assert.equal(status(g, 'spain', 'chile'), 2);
  like(g, 'spain', 'chile', 9.999);
  talk(g);
  assert.equal(status(g, 'spain', 'chile'), 0);
  assert.match(g.calcLog.entries.at(-1)?.note as string, /^the relation is below 10/);
  for (const side of ['spain', 'chile']) {
    const c = agreed('spain', 'chile');
    talk(c, { [side]: { cancel: [side === 'spain' ? 'chile' : 'spain'] } });
    assert.equal(status(c, 'spain', 'chile'), 0);
    assert.equal(relation(c, 'spain', 'chile'), 20); // no penalty
  }
  const a = agreed('spain', 'chile');
  get(a, 'spain').allianceId = get(a, 'chile').allianceId = 'x';
  assert.equal(transportRate(a, get(a, 'spain'), get(a, 'chile')), 0);
  talk(a);
  assert.equal(status(a, 'spain', 'chile'), 0);
});

test('the whole transport cost is halved, both ways, only between the two', () => {
  const plain = newGame(1);
  const inland = plain.countries.find((c) => !c.data.coastal && ![...c.landNeighbours, ...c.seaNeighbours].some((n) => n.id === 'chile'))?.data.id as string;
  const g = agreed(inland, 'chile');
  const half = 0.5 * (0.02 + 0.00001 * distanceKm(inland, 'chile') + 0.05);
  assert.ok(Math.abs(transportRate(g, get(g, inland), get(g, 'chile')) - half) < 1e-12);
  assert.ok(Math.abs(transportRate(g, get(g, 'chile'), get(g, inland)) - (half - 0.025)) < 1e-12);
  assert.equal(transportRate(g, get(g, 'japan'), get(g, 'chile')), transportRate(plain, get(g, 'japan'), get(g, 'chile')));
  const near = agreed('spain', 'portugal');
  assert.equal(transportRate(near, get(near, 'spain'), get(near, 'portugal')), 0.01);
});

test('resources, metals for science and deals all pay half; the price does not change', () => {
  const run = (withAgreement: boolean): number[][] => {
    const g = withAgreement ? agreed('japan', 'chile') : newGame(1);
    g.prices.copperKt = 1000;
    give(g, 'chile', 'copperKt', 300);
    pay(g, 'japan', 10_000_000);
    get(g, 'japan').budget.science = 1_000_000;
    get(g, 'japan').budget.economy = 9_000_000;
    dealStage(g, (id) => (id === 'japan' ? { offers: [{ side: 'buy', with: 'chile', resource: 'copperKt', amount: 100 }] } : null));
    const before = snapshot(g);
    const res = tradeResources(g, [{ countryId: 'japan', resource: 'copperKt', amount: 100 }], [{ countryId: 'japan', resource: 'copperKt', amount: 100 }], Object.values(g.deals));
    assert.deepEqual(checkLedger(before, g), []);
    const rows = res.trades.map((t) => [t.amount, t.paid, t.transport]);
    for (const d of res.deals) rows.push([d.amount, d.paid, d.transport]);
    return rows;
  };
  const full = run(false);
  const half = run(true);
  assert.equal(full.length, 3);
  for (const [i, [amount, paid, transport]] of full.entries()) {
    assert.deepEqual(half[i].slice(0, 2), [amount, paid]);
    assert.ok(transport > 0 && Math.abs(half[i][2] - transport / 2) <= 1, `${half[i][2]}, half of ${transport}`);
  }
});

test('an agreement partner sells before others that were closer', () => {
  const g = agreed('spain', 'chile');
  const other = g.countries.map((c) => c.data.id).find((id) => {
    const r = (x: GameState, s: string): number => transportRate(x, get(x, 'spain'), get(x, s));
    return id !== 'spain' && r(newGame(1), id) < r(newGame(1), 'chile') && r(g, id) > r(g, 'chile');
  }) as string;
  assert.ok(other);
  g.prices.copperKt = 100;
  give(g, 'chile', 'copperKt', 10);
  give(g, other, 'copperKt', 10);
  pay(g, 'spain', 1_000_000);
  assert.deepEqual(tradeStage(g, [{ countryId: 'spain', resource: 'copperKt', amount: 10 }]).trades.map((t) => t.seller), ['chile']);
});

test('impossible orders are refused with a logged reason and change nothing', () => {
  const g = agreed('spain', 'chile');
  like(g, 'spain', 'japan', 30);
  talk(g, { spain: { propose: ['japan'] }, japan: {} });
  get(g, 'france').allianceId = get(g, 'spain').allianceId = 'x';
  const before = JSON.stringify(g.agreements);
  const cases: [string, AgreementOrder, RegExp][] = [
    ['spain', { propose: ['spain'] }, /with itself/], ['spain', { propose: ['atlantis'] }, /unknown country/], ['spain', { propose: ['france'] }, /allies/],
    ['spain', { propose: ['portugal'] }, /the relation is 0, below 20/], ['spain', { propose: ['chile'] }, /already an agreement/], ['spain', { propose: ['japan'] }, /still open/],
    ['spain', { accept: ['japan'] }, /no open proposal/], ['spain', { refuse: ['portugal'] }, /no open proposal/], ['chile', { accept: ['spain'] }, /no open proposal/],
    ['spain', { cancel: ['portugal'] }, /no agreement or own proposal/], ['japan', { cancel: ['spain'] }, /refused, not cancelled/],
  ];
  for (const [id, order, why] of cases) {
    const [r] = talk(g, { spain: {}, japan: {}, [id]: order });
    assert.match(r.refusal, why);
    const e = g.calcLog.entries[r.calcId - 1];
    assert.deepEqual([e.result, e.changes.length], [{ refused: 1 }, 0]);
    assert.match(e.note as string, why);
    assert.equal(JSON.stringify(g.agreements), before);
  }
});

test('wrong settings are refused; without agreements and orders nothing is logged', () => {
  const g = newGame(1);
  const n = g.calcLog.entries.length;
  assert.deepEqual(agreementStage(g), []);
  assert.equal(g.calcLog.entries.length, n);
  for (const wrong of [{ startRelation: 101 }, { endRelation: 21 }, { offerTurns: 0.5 }]) {
    const bad = newGame(1, { ...settings, tradeAgreements: { ...settings.tradeAgreements, ...wrong } } as unknown as Settings);
    assert.throws(() => agreementStage(bad), /tradeAgreements/);
  }
  const a = agreed('spain', 'chile');
  a.settings = { ...settings, tradeAgreements: { ...settings.tradeAgreements, transportShare: 2 } } as unknown as Settings;
  assert.throws(() => transportRate(a, get(a, 'spain'), get(a, 'chile')), /transportShare/);
});

test('eight turns with agreements, twice with one seed, are identical; food pays the rate of its agreement', () => {
  const play = (): GameState => {
    const g = newGame(5);
    for (let turn = 1; turn <= 8; turn++) {
      nextTurn(g, { stages: { ...stages, internationalActions: (s) => {
        diplomacyStage(s);
        agreementStage(s, (id) => (id === 'egypt' || id === 'japan'
          ? { propose: s.countries.map((c) => c.data.id).filter((x) => x !== id && relation(s, id, x) >= 20 && status(s, id, x) === 0) } : null));
      } } });
    }
    return g;
  };
  const g = play();
  let checked = 0;
  for (const e of g.calcLog.entries) {
    if (e.rule !== 'foodTrade' || e.turn !== 8 || (e.subject !== 'egypt' && e.subject !== 'japan')) continue;
    const seller = (e.note as string).replace(/^bought from ([\w-]+).*$/, '$1');
    if (status(g, e.subject, seller) !== 2) continue;
    const without = transportRate({ ...g, agreements: {} }, get(g, e.subject), get(g, seller));
    assert.ok(Math.abs(e.inputs.transportRate - without / 2) < 1e-12);
    assert.ok(Math.abs(e.result.transport - (e.result.paid * without) / 2) <= 1);
    checked++;
  }
  assert.ok(checked > 0, 'food was bought from an agreement partner');
  assert.equal(JSON.stringify(g), JSON.stringify(play()));
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(g))), JSON.stringify(g));
});
