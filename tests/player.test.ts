// The orders of the person at the test page and the test opponent (Phase 12 step 5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint } from '../src/dev/fingerprint.ts';
import { playedGame, testSeed, turnsToKeep } from '../src/dev/planned-turn.ts';
import { armedShare, playerOrders, type Player, type PlayerOrders } from '../src/dev/player.ts';
import { countryViews, playerView, warViews } from '../src/page/view.ts';

test('a played country without orders changes nothing in the game', () => {
  const plain = playedGame(testSeed, true);
  const mine = playedGame(testSeed, true, turnsToKeep, playerOrders({ id: 'france', orders: {}, refused: [] }, false));
  for (let i = 0; i < 3; i++) { plain.play(); mine.play(); }
  assert.equal(fingerprint(mine.state), fingerprint(plain.state));
});

test('a war from the page: orders, what the page may know, the opponent and the peace', () => {
  const player: Player = { id: 'germany', orders: {}, refused: [] };
  const game = playedGame(testSeed, true, turnsToKeep, playerOrders(player, true));
  const { state } = game;
  const turn = (orders: PlayerOrders): NonNullable<ReturnType<typeof playerView>> => {
    player.orders = orders;
    player.refused = [];
    game.play();
    return playerView(state, player) as NonNullable<ReturnType<typeof playerView>>;
  };
  const poland = () => state.countries.find((c) => c.data.id === 'poland') as (typeof state.countries)[number];

  let v = turn({ defence: 0.05, forces: { ground: 60, bombers: 30, airDefence: 10 }, declare: 'poland' });
  assert.match(v.refused.join(), /before turn 11/);
  assert.match(v.declare.poland, /before turn 11/);
  assert.equal(v.declare.japan, undefined, 'only neighbours are listed');
  assert.equal(v.defenceShare, 0.05);
  assert.deepEqual(v.forceSplit, { ground: 0.6, bombers: 0.3, airDefence: 0.1 });
  assert.equal(poland().departmentShares.defence, armedShare);

  for (let i = 0; i < 9; i++) v = turn({});
  assert.equal(v.declare.poland, '');
  v = turn({ declare: 'poland', spying: { counterSpying: 0.5, poland: 0.5 } });
  assert.deepEqual([v.war, v.spiesOn], [{ enemy: 'poland', bySea: false, offer: null, abroad: null }, ['poland']]);
  assert.deepEqual(warViews(state).map(({ armies: _a, ...w }) => w), [{ attacker: 'germany', defender: 'poland', sinceTurn: 11, front: 0, bySea: false, battle: null }]);

  // Others show only public data, except where a spy report is valid.
  const views = countryViews(state, 'germany');
  for (const c of views) assert.equal(c.own !== null, c.id === 'germany', c.id);
  assert.deepEqual(views.filter((c) => c.report !== null).map((c) => c.id), v.year?.spying.reports.map((r) => r.target));
  for (const c of views.filter((x) => x.id !== 'germany' && x.report === null)) {
    assert.deepEqual(Object.keys(c), ['id', 'name', 'population', 'gdp', 'gdpPerPerson', 'taxRate', 'system', 'known', 'own', 'report', 'seen']);
    assert.equal(c.seen, null, 'no satellites');
    assert.deepEqual(Object.keys(c.known), ['alliances', 'sanctions', 'sanctionedBy', 'tradeAgreements', 'wars', 'peaces']);
  }
  assert.ok(countryViews(state).every((c) => c.own !== null), 'all numbers when nobody plays');

  assert.match(v.missiles, /Space level/);
  let offered = false;
  for (let year = 0; year < 5 && state.wars['germany|poland'] && !offered; year++) {
    v = turn({ war: { plan: 'fastAttack' } });
    assert.equal(v.year?.warOrder.plan, 'fastAttack');
    offered = v.war?.offer?.by === 'poland';
  }
  assert.ok(offered, 'the opponent offers tribute after two lost waves');
  assert.ok(state.wars['germany|poland'].front >= 0.5);
  assert.equal(v.war?.offer?.payer, 'poland');

  v = turn({ peace: { refuse: ['poland'] } });
  assert.ok(v.war !== null, 'the war goes on after a refusal');
  if (v.war.offer === null) v = turn({});
  assert.equal(v.war?.offer?.by, 'poland');
  v = turn({ peace: { accept: ['poland'] } });
  assert.equal(v.war, null);
  const germany = countryViews(state, 'germany').find((c) => c.id === 'germany');
  assert.deepEqual(germany?.known.peaces.map((p) => [p.with, p.payer]), [['poland', 'poland']]);
  assert.match(turn({ peace: { offer: [{ to: 'poland', tribute: false }] } }).refused.join(), /no war with poland/);
});

test('satellite view from the page: gifts are taken, a rich test opponent buys, others say no, and only the view of the giver is shown', () => {
  const player: Player = { id: 'germany', orders: {}, refused: [] };
  const game = playedGame(testSeed, true, turnsToKeep, playerOrders(player, true));
  const { state } = game;
  const country = (id: string) => state.countries.find((c) => c.data.id === id) as (typeof state.countries)[number];
  const turn = (orders: PlayerOrders): NonNullable<ReturnType<typeof playerView>> => {
    player.orders = orders;
    player.refused = [];
    country('germany').milSatellites = 4; // without paying for them here
    game.play();
    return playerView(state, player) as NonNullable<ReturnType<typeof playerView>>;
  };
  turn({});
  const million = 1e6;
  let v = turn({ sharing: { offer: [{ to: 'poland', price: 0 }, { to: 'india', price: 300 * million }, { to: 'china', price: 301 * million }, { to: 'albania', price: 100 * million }] } });
  const got = (): string => v.satellites.shares.map((x) => `${x.with} ${x.price / million} ${x.open ? 'offered' : 'on'}`).sort().join(', ');
  assert.equal(got(), 'albania 100 offered, china 301 offered, india 300 offered, poland 0 on');
  assert.equal(v.satellites.highestPrice, 600 * million);
  v = turn({ sharing: { cancel: ['poland'] } });
  assert.equal(got(), 'india 300 on');
  assert.deepEqual(v.refused.map((x) => x.split(' ')[0]).sort(), ['Albania', 'China']);
  assert.equal(v.year?.satellites.sold, 300 * million);
  assert.deepEqual(v.year?.satellites.ended.map((x) => `${x.with}: ${x.why}`).sort(), ['albania: not accepted', 'china: not accepted', 'poland: cancelled']);
  const seen = countryViews(state, 'germany').find((c) => c.id === 'poland')?.seen;
  assert.equal(seen?.by, 'germany');
});
