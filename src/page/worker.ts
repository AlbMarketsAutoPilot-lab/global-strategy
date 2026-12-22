// The game beside the test page (a web worker), so that the page does not freeze while a turn is played (Phase 8b).
import { fingerprint } from '../dev/fingerprint.ts';
import { playedGame, testSeed, type PlayedGame } from '../dev/planned-turn.ts';
import type { GameState } from '../game/state.ts';
import type { FromGame, ToGame, WorldView } from './messages.ts';

let game: PlayedGame | null = null;

function worldView(g: GameState): WorldView {
  const w: WorldView = { gdp: 0, population: 0, reserve: 0 };
  for (const c of g.countries) {
    w.gdp += c.gdp;
    w.reserve += c.money;
    for (const n of Object.values(c.people)) w.population += n;
  }
  return w;
}

const send = (m: FromGame): void => { self.postMessage(m); };

self.onmessage = (event: MessageEvent<ToGame>): void => {
  try {
    const m = event.data;
    let ms = 0;
    if (m.type === 'start') game = playedGame(testSeed, m.withPlan);
    else {
      if (game === null) throw new Error('No game has been started');
      const before = performance.now();
      game.play();
      ms = performance.now() - before;
    }
    const { state } = game;
    send({ type: 'position', turn: state.turn, ms, fingerprint: fingerprint(state), world: worldView(state) });
  } catch (e) {
    game = null; // a turn that failed halfway must not go on
    send({ type: 'problem', text: e instanceof Error ? e.message : String(e) });
  }
};
