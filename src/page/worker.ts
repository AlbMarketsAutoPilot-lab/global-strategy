// The game beside the test page (a web worker), so that the page does not freeze while a turn is played (Phase 8b).
import { fingerprint } from '../dev/fingerprint.ts';
import { playedGame, testSeed, turnsToKeep, type PlayedGame } from '../dev/planned-turn.ts';
import type { Emergency } from '../game/generals.ts';
import { ministerAsks, newEmergencies, playerOrders, type Player } from '../dev/player.ts';
import type { FromGame, ToGame } from './messages.ts';
import { countryViews, playerView, rankingView, warViews, worldView } from './view.ts';

let game: PlayedGame | null = null;
let player: Player = { id: null, orders: {}, refused: [] };
let comparable = true;

const send = (m: FromGame): void => { self.postMessage(m); };

self.onmessage = (event: MessageEvent<ToGame>): void => {
  try {
    const m = event.data;
    let ms = 0;
    let ask = false;
    let emergencies: Emergency[] = [];
    if (m.type === 'start') {
      player = { id: m.game === 'none' ? null : m.player, orders: {}, refused: [] };
      comparable = m.game !== 'armies';
      game = playedGame(testSeed, m.game !== 'none', turnsToKeep, m.game === 'none' ? false : playerOrders(player, m.game === 'armies'));
    } else if (game === null) throw new Error('No game has been started');
    else if (m.type === 'player') {
      player.id = m.player;
      player.refused = [];
      delete player.asked;
      delete player.emergencies;
    } else {
      player.orders = m.orders;
      player.refused = [];
      if (Object.keys(m.orders).length > 0) comparable = false;
      const before = performance.now();
      game.play();
      ms = performance.now() - before;
      ask = ministerAsks(game.state, player);
      emergencies = newEmergencies(game.state, player);
    }
    const { state } = game;
    send({ type: 'position', played: state.turn - 1, ms, fingerprint: fingerprint(state), world: worldView(state), countries: countryViews(state, player.id),
      wars: warViews(state, player.id), player: playerView(state, player, ask, emergencies), ranking: rankingView(state, player.id), comparable, relations: state.relations });
  } catch (e) {
    game = null; // a turn that failed halfway must not go on
    send({ type: 'problem', text: e instanceof Error ? e.message : String(e) });
  }
};
