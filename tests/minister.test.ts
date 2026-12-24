// The minister's question, the border order and the ranking on the test page (Phase 12 step 5e-4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playedGame, testSeed, turnsToKeep } from '../src/dev/planned-turn.ts';
import { ministerAsks, playerOrders, type Player } from '../src/dev/player.ts';
import { calculate } from '../src/game/calclog.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import { countryViews, playerView, rankingView } from '../src/page/view.ts';

/** The turn after one in which this share of people arrived in Iceland. */
function after(g: GameState, turn: number, share: number): void {
  g.turn = turn;
  if (share > 0) calculate(g, { rule: 'immigration', section: 'test', subject: 'iceland', inputs: { population: 1_000_000 }, result: { immigrants: share * 1_000_000 } });
  g.turn = turn + 1;
}

test('the minister asks above 1%, and again only if it goes on 5 years later', () => {
  const g = newGame(testSeed);
  const player: Player = { id: 'iceland', orders: {}, refused: [] };
  const asked: number[] = [];
  for (let turn = 1; turn <= 20; turn++) {
    after(g, turn, turn < 3 ? 0.01 : turn === 13 ? 0 : 0.02);
    if (ministerAsks(g, player)) asked.push(turn);
  }
  assert.deepEqual(asked, [3, 8, 14, 19]);
  const other: Player = { id: 'france', orders: {}, refused: [] };
  assert.equal(ministerAsks(g, other), false);
  assert.equal(ministerAsks(g, { id: null, orders: {}, refused: [] }), false);
  (g.countries.find((c) => c.data.id === 'iceland') as GameState['countries'][number]).bordersClosed = 1;
  assert.equal(ministerAsks(g, { id: 'iceland', orders: {}, refused: [] }), false, 'the doors are closed already');
});

test('a border order from the page counts, and the page tells only what is public', () => {
  const player: Player = { id: 'iceland', orders: { borders: 'closed' }, refused: [] };
  const game = playedGame(testSeed, true, turnsToKeep, playerOrders(player, false));
  assert.deepEqual(rankingView(game.state, 'iceland'), []);
  game.play();
  assert.equal(playerView(game.state, player)?.borders.closed, true);
  assert.equal(countryViews(game.state, 'france').find((c) => c.id === 'iceland')?.known.bordersClosed, true);
  player.orders = {};
  game.play();
  assert.equal(playerView(game.state, player, true)?.borders.ask, true);
  assert.equal(playerView(game.state, player)?.borders.closed, true, 'it stands until changed');
  const seen = rankingView(game.state, 'iceland');
  assert.equal(seen.length, 140);
  assert.deepEqual(seen.filter((x) => x.parts !== null).map((x) => x.id), ['iceland']);
  assert.ok(rankingView(game.state, null).every((x) => x.parts !== null));
});
