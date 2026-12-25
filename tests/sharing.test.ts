// Sharing and selling what military satellites see (Phase 12 step 5e-2, sections 48 and 49).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { satelliteView } from '../src/game/knowledge.ts';
import { relation, relationsStage } from '../src/game/relations.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { sanctionStage } from '../src/game/sanctions.ts';
import { sharesLeft, sharingStage, type SharingOrder } from '../src/game/sharing.ts';
import { nextTurn, stages } from '../src/game/turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const run = (g: GameState, orders: Record<string, SharingOrder>) => sharingStage(g, (id) => orders[id] ?? null).map((r) => r.refusal);
const running = (g: GameState): string[] => Object.entries(g.satelliteShares).filter(([, x]) => x.status === 2).map(([k]) => k).sort();
const million = 1_000_000;

/** Peru with satellites; the buyers have this much for spying. */
function start(satellites: number, spying = 1000 * million): GameState {
  const g = newGame(1);
  get(g, 'peru').milSatellites = satellites;
  for (const id of ['chile', 'france', 'spain', 'italy']) {
    const c = get(g, id);
    c.money = 5000 * million;
    c.budget.spying = spying;
  }
  return g;
}

test('a country without orders accepts a gift at once, never buys and never offers', () => {
  const g = start(3);
  assert.deepEqual(run(g, { peru: { offer: [{ to: 'chile', price: 0 }, { to: 'france', price: 90 * million }] } }), ['', '', '', '']);
  assert.deepEqual(running(g), ['peru|chile']);
  assert.deepEqual(Object.keys(g.satelliteShares), ['peru|chile']);
  assert.equal(get(g, 'france').money, 5000 * million);
  assert.equal(run(g, { peru: { offer: [{ to: 'spain', price: 1 }] } }).length, 2);
  assert.deepEqual(Object.keys(g.satelliteShares), ['peru|chile']);
  get(g, 'chile').milSatellites = 5;
  run(g, {});
  assert.deepEqual(running(g), ['peru|chile']);
});

test('what an offer needs', () => {
  const g = start(2);
  const why = (to: string, price: number): string => run(g, { peru: { offer: [{ to, price }] }, france: {}, spain: {}, italy: {} })[0];
  assert.match(why('peru', 0), /with itself/);
  assert.match(why('atlantis', 0), /unknown country/);
  for (const bad of [-1, 0.5, NaN, 100 * million + 1]) assert.match(why('france', bad), /price must be a whole number from 0 to 100000000/);
  assert.equal(why('france', 100 * million), '');
  assert.match(why('france', 0), /still open/); // the offer of this turn; nobody has to answer before the next turn
  assert.equal(why('spain', 1), '');
  assert.match(why('italy', 0), /every satellite already serves/); // open offers count
  sanctionStage(g, (id) => (id === 'italy' ? { impose: ['peru'] } : null));
  assert.match(why('italy', 0), /sanction/);
  assert.match(run(g, { chile: { offer: [{ to: 'peru', price: 0 }] }, france: {}, spain: {} })[0], /no satellite/);
  assert.match(run(g, { peru: { offer: [{ to: 'france', price: 0 }] }, france: { accept: ['peru'] }, spain: {} })[1], /already gets/);
});

test('a sale is paid at the yes and every year from the spying money; without the full price it ends', () => {
  const g = start(1, 100 * million);
  const [peru, france] = [get(g, 'peru'), get(g, 'france')];
  const before = peru.money;
  run(g, { peru: { offer: [{ to: 'france', price: 80 * million }] }, france: {} });
  assert.equal(satelliteView(g, 'france', 'chile'), null);
  g.turn++;
  france.budget.spying = 79 * million;
  assert.match(run(g, { france: { accept: ['peru'] } })[0], /has 79000000 left, not 80000000/);
  assert.deepEqual(g.satelliteShares, {}); // the turn to answer is over
  run(g, { peru: { offer: [{ to: 'france', price: 80 * million }] }, france: {} });
  g.turn++;
  france.budget.spying = 100 * million;
  assert.deepEqual(run(g, { france: { accept: ['peru'] } }), ['']);
  assert.equal(france.budget.spying, 20 * million);
  assert.equal(france.money, 4920 * million);
  assert.equal(peru.money, before + 80 * million);
  assert.equal(satelliteView(g, 'france', 'chile')?.by, 'peru');
  g.turn++;
  france.budget.spying = 80 * million;
  run(g, { france: {} });
  assert.equal(france.budget.spying, 0);
  assert.equal(france.money, 4840 * million);
  g.turn++;
  france.budget.spying = 80 * million - 1;
  run(g, { france: {} });
  assert.deepEqual(running(g), []);
  assert.equal(france.money, 4840 * million); // no part payment
});

test('a refused offer ends, an offer lapses after the next turn, and each side can end an agreement', () => {
  const g = start(3);
  run(g, { peru: { offer: [{ to: 'france', price: 0 }, { to: 'spain', price: 0 }, { to: 'chile', price: 0 }] }, france: {}, spain: {}, chile: {} });
  assert.equal(Object.keys(g.satelliteShares).length, 3);
  assert.match(run(g, { france: { leave: ['peru'] }, spain: {}, chile: {} })[0], /no agreement to leave/);
  g.turn++;
  assert.deepEqual(run(g, { france: { refuse: ['peru'] }, spain: {}, chile: { accept: ['peru'] } }), ['', '']);
  assert.deepEqual(Object.keys(g.satelliteShares), ['peru|chile']);
  assert.match(run(g, { chile: { cancel: ['peru'] } })[0], /no agreement or own offer/);
  assert.match(run(g, { peru: { leave: ['chile'] } })[0], /no agreement to leave/);
  assert.match(run(g, { chile: { refuse: ['peru'] } })[0], /no open offer/);
  assert.deepEqual(run(g, { chile: { leave: ['peru'] } }), ['']);
  assert.deepEqual(running(g), []);
  // In one turn the giver can end a gift and offer the same for money.
  run(g, { peru: { offer: [{ to: 'chile', price: 0 }] } });
  assert.deepEqual(run(g, { peru: { cancel: ['chile'], offer: [{ to: 'chile', price: 5 }] }, chile: {} }), ['', '']);
  assert.equal(g.satelliteShares['peru|chile'].status, 1);
});

test('with fewer satellites the offers end first, then the newest agreement', () => {
  const g = start(4);
  run(g, { peru: { offer: [{ to: 'spain', price: 0 }] } });
  g.turn++;
  run(g, { peru: { offer: [{ to: 'chile', price: 0 }] } });
  g.turn++;
  run(g, { peru: { offer: [{ to: 'france', price: 0 }] } });
  run(g, { peru: { offer: [{ to: 'italy', price: 0 }] }, italy: {} });
  const left = (n: number): string => { get(g, 'peru').milSatellites = n; sharesLeft(g); return Object.keys(g.satelliteShares).map((k) => k.split('|')[1]).sort().join(' '); };
  assert.equal(left(4), 'chile france italy spain');
  assert.equal(left(3), 'chile france spain');
  assert.equal(left(2), 'chile spain');
  assert.equal(left(1), 'spain');
  assert.equal(left(0), '');
  // An agreement stays before an offer of the same year.
  get(g, 'peru').milSatellites = 2;
  run(g, { peru: { offer: [{ to: 'bolivia', price: 0 }, { to: 'chile', price: 0 }] }, bolivia: {} });
  assert.equal(left(1), 'chile');
});

test('a sanction or a war between the two ends it, and nothing more is paid', () => {
  for (const how of ['sanction', 'war']) {
    const g = start(2);
    run(g, { peru: { offer: [{ to: 'chile', price: 7 }] }, chile: {} });
    g.turn++;
    run(g, { chile: { accept: ['peru'] } });
    const { money } = get(g, 'chile');
    if (how === 'sanction') sanctionStage(g, (id) => (id === 'chile' ? { impose: ['peru'] } : null));
    else g.wars['chile|peru'] = { attacker: 'chile', defender: 'peru', sinceTurn: g.turn, status: 1, front: 0, winner: 0, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0 };
    run(g, { chile: {} });
    assert.deepEqual(g.satelliteShares, {});
    assert.equal(get(g, 'chile').money, money);
  }
});

test('the receiver sees what the giver sees, but not the giver, does not pass it on, and views do not add up', () => {
  const g = start(1);
  const [peru, chile, france] = ['peru', 'chile', 'france'].map((id) => get(g, id));
  for (const c of [peru, chile, france]) c.forces.ground = 6240;
  run(g, { peru: { offer: [{ to: 'spain', price: 0 }] } });
  const sees = (who: string, whom: string): number | null => satelliteView(g, who, whom)?.forces.ground ?? null;
  assert.equal(sees('spain', 'chile'), 6000); // a neighbour of Peru, not of Spain
  assert.equal(sees('spain', 'france'), null);
  assert.equal(sees('spain', 'peru'), null);
  get(g, 'spain').milSatellites = 2; // 2 own and 1 shared do not make 3
  assert.equal(sees('spain', 'france'), 6240);
  assert.equal(sees('spain', 'peru'), null);
  assert.equal(sees('spain', 'chile'), 6000);
  assert.equal(satelliteView(g, 'spain', 'france')?.by, 'spain');
  assert.equal(satelliteView(g, 'spain', 'chile')?.by, 'peru');
  run(g, { spain: { offer: [{ to: 'italy', price: 0 }] } });
  assert.equal(sees('italy', 'chile'), null); // not passed on
  assert.equal(sees('peru', 'france'), null); // the giver gets nothing back
  get(g, 'spain').milSatellites = 3;
  assert.equal(sees('peru', 'france'), null);
  get(g, 'spain').milSatellites = 2;
  peru.milSatellites = 5;
  assert.equal(sees('spain', 'chile'), 6240);
  assert.equal(sees('spain', 'peru'), null);
  assert.equal(sees('italy', 'chile'), null);
  // The best view counts: an exact one from another country is better than an own rounded one.
  get(g, 'spain').milSatellites = 3;
  assert.equal(satelliteView(g, 'spain', 'chile')?.by, 'peru');
  assert.equal(satelliteView(g, 'spain', 'peru')?.by, 'spain');
});

test('a gift adds 10 to the relation target, once per pair and only while it lasts; a sale adds nothing', () => {
  const g = start(3);
  get(g, 'chile').milSatellites = 1;
  run(g, { peru: { offer: [{ to: 'chile', price: 0 }, { to: 'france', price: 9 }] }, chile: { offer: [{ to: 'peru', price: 0 }] }, france: {} });
  run(g, { france: { accept: ['peru'] }, peru: { accept: ['chile'] }, chile: { accept: ['peru'] } });
  assert.deepEqual(running(g), ['chile|peru', 'peru|chile', 'peru|france']);
  relationsStage(g);
  assert.equal(relation(g, 'peru', 'chile'), 2);
  assert.equal(relation(g, 'peru', 'france'), 0);
  run(g, { peru: { cancel: ['chile'] }, chile: {}, france: {} });
  relationsStage(g);
  assert.ok(Math.abs(relation(g, 'peru', 'chile') - 3.6) < 1e-9);
  run(g, { peru: { leave: ['chile'] }, chile: {}, france: {} });
  relationsStage(g);
  assert.ok(Math.abs(relation(g, 'peru', 'chile') - 2.88) < 1e-9);
});

test('in a whole turn the buyer pays before its spies and the money is income of the seller next turn; the yearly report says so', () => {
  const play = (sale: boolean): GameState => {
    const g = newGame(1);
    get(g, 'peru').milSatellites = 1;
    get(g, 'peru').money = 1000 * million;
    get(g, 'usa').departmentShares.spying = 0.02;
    get(g, 'usa').departmentShares.health -= 0.01;
    if (sale) g.satelliteShares['peru|usa'] = { giver: 'peru', receiver: 'usa', price: 100 * million, offeredTurn: 1, status: 2 };
    nextTurn(g, { stages });
    return g;
  };
  const [a, b] = [play(false), play(true)];
  const counter = (g: GameState): number => g.calcLog.entries.find((e) => e.rule === 'spyingPayment' && e.subject === 'usa')?.inputs.spyingBudget as number;
  assert.equal(counter(a) - counter(b), 100 * million);
  assert.equal(get(b, 'peru').money - get(a, 'peru').money, 100 * million);
  for (const id of ['peru', 'usa']) assert.equal(get(a, id).gdp, get(b, id).gdp); // not in GDP
  const [seller, buyer] = ['peru', 'usa'].map((id) => yearlyReport(b, 1, id));
  assert.deepEqual(seller.satellites.shares, [{ with: 'usa', gives: true, price: 100 * million, open: false }]);
  assert.deepEqual([seller.satellites.sold, seller.satellites.bought, buyer.satellites.sold, buyer.satellites.bought], [100 * million, 0, 0, 100 * million]);
  assert.match(reportText(seller).join('\n'), /what our satellites see goes to usa/);
  assert.match(reportText(buyer).join('\n'), /we see what the satellites see of peru/);
  for (const g of [a, b]) nextTurn(g, { stages });
  assert.equal(get(b, 'peru').nationalIncome - get(a, 'peru').nationalIncome, 100 * million);
});
