// The game beside the test page (a web worker), so that the page does not freeze while a turn is played (Phase 8b).
import { fingerprint } from '../dev/fingerprint.ts';
import { playedGame, testSeed, turnsToKeep, type PlayedGame } from '../dev/planned-turn.ts';
import type { Emergency } from '../game/generals.ts';
import { loanPlan } from '../dev/loan-plan.ts';
import { ministerAsks, newEmergencies, playerOrders, type Player } from '../dev/player.ts';
import type { FromGame, PositionView, ToGame } from './messages.ts';
import { conqueredView, countryViews, playerView, rankingView, warViews, worldView } from './view.ts';

let game: PlayedGame | null = null;
let player: Player = { id: null, orders: {}, refused: [] };
let comparable = true;
let lost: PositionView['lost'] = null;

const send = (m: FromGame): void => { self.postMessage(m); };

self.onmessage = (event: MessageEvent<ToGame>): void => {
  try {
    const m = event.data;
    let ms = 0;
    let ask = false;
    let emergencies: Emergency[] = [];
    if (m.type === 'start') {
      player = { id: m.game === 'none' ? null : m.player, orders: {}, refused: [] };
      comparable = m.game === 'plan' || m.game === 'none';
      lost = null;
      game = playedGame(testSeed, m.game !== 'none', turnsToKeep, m.game === 'none' ? false : playerOrders(player, m.game === 'armies', m.game === 'loans' ? loanPlan(testSeed) : null));
    } else if (game === null) throw new Error('No game has been started');
    else if (m.type === 'player') {
      if (lost !== null) throw new Error('This game is lost');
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
      const end = player.id === null ? undefined : game.state.conquered[player.id];
      if (end !== undefined) { // conquered: from now on the person only watches
        lost = { id: player.id as string, by: end.by, turn: end.turn, byWar: end.byWar === 1 };
        Object.assign(player, { id: null, orders: {} }); // the same object: the orders of the game read it
        delete player.asked;
        delete player.emergencies;
      }
      ask = ministerAsks(game.state, player);
      emergencies = newEmergencies(game.state, player);
    }
    const { state } = game;
    send({ type: 'position', played: state.turn - 1, ms, fingerprint: fingerprint(state), world: worldView(state), countries: countryViews(state, player.id),
      wars: warViews(state, player.id), conquered: conqueredView(state), lost, player: playerView(state, player, ask, emergencies), ranking: rankingView(state, player.id), comparable, relations: state.relations });
  } catch (e) {
    game = null; // a turn that failed halfway must not go on
    send({ type: 'problem', text: e instanceof Error ? e.message : String(e) });
  }
};
