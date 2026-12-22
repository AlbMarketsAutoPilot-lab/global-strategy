// The game beside the test page (a web worker), so that the page does not freeze while a turn is played (Phase 8b).
import { fingerprint } from '../dev/fingerprint.ts';
import { playedGame, testSeed, turnsToKeep, type PlayedGame } from '../dev/planned-turn.ts';
import type { FromGame, ToGame } from './messages.ts';
import { allianceColours, allianceViews, countryViews, worldView } from './view.ts';

let game: PlayedGame | null = null;
/** The colour of each alliance; it keeps it until it ends. */
let colours: Record<string, number> = {};

const send = (m: FromGame): void => { self.postMessage(m); };

self.onmessage = (event: MessageEvent<ToGame>): void => {
  try {
    const m = event.data;
    let ms = 0;
    if (m.type === 'start') {
      game = playedGame(testSeed, m.game !== 'none', turnsToKeep, m.game === 'alliances');
      colours = {};
    } else {
      if (game === null) throw new Error('No game has been started');
      const before = performance.now();
      game.play();
      ms = performance.now() - before;
    }
    const { state } = game;
    const countries = countryViews(state);
    colours = allianceColours(state, colours);
    send({ type: 'position', played: state.turn - 1, ms, fingerprint: fingerprint(state), world: worldView(countries), countries, relations: state.relations, alliances: allianceViews(state, colours) });
  } catch (e) {
    game = null; // a turn that failed halfway must not go on
    send({ type: 'problem', text: e instanceof Error ? e.message : String(e) });
  }
};
