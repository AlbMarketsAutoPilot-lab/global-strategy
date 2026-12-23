// The game beside the test page (a web worker), so that the page does not freeze while a turn is played (Phase 8b).
import { fingerprint } from '../dev/fingerprint.ts';
import { playedGame, testSeed, type PlayedGame } from '../dev/planned-turn.ts';
import type { FromGame, ToGame } from './messages.ts';
import { countryViews, warViews, worldView } from './view.ts';

let game: PlayedGame | null = null;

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
    const countries = countryViews(state);
    send({ type: 'position', played: state.turn - 1, ms, fingerprint: fingerprint(state), world: worldView(countries), countries, wars: warViews(state), relations: state.relations });
  } catch (e) {
    game = null; // a turn that failed halfway must not go on
    send({ type: 'problem', text: e instanceof Error ? e.message : String(e) });
  }
};
