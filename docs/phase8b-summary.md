# Phase 8b summary: the test page

Owner, 22 December 2026: approved. A simple page on GitHub Pages with the map, a "next turn" button and each country's numbers. It is
not the real interface (Phase 15) and is not announced: a banner says so, and search engines are asked not to list it.
Address: https://albmarketsautopilot-lab.github.io/global-strategy/

## How it works

- **The game** runs in a web worker (`src/page/worker.ts`), so the page does not freeze. Seed 12345, with the test plan or without orders.
- **The test plan** moved from `tests/dev-plan.ts` to `src/dev/dev-plan.ts`; `src/dev/planned-turn.ts` plays a turn with it. The rules in
  `src/game` never import either.
- **The log** is cut to the last two turns after every turn. The game is then the same as with the full log: checked on 20 turns in
  `tests/planned-turn.test.ts`, with and without orders, and on 100 turns with the plan in a trial. For this, one line in `src/game/diplomacy.ts` finds a
  move by its number instead of its place in the full log.
- **Browser code** is made by the TypeScript compiler: `npm run build:page` writes `dist/` (not committed). Node and the tests run as before.
- **Shapes** (`src/page/shapes.ts`) come from Natural Earth 1:10m through `scripts/shapes-build.ts`, Equal Earth projection.
- **Publishing:** `.github/workflows/page.yml` builds and publishes on every push to `main`.

## Alliances on the map (Phase 9 step 6)

The game list has a third choice, "Game with the test plan and alliances" (`src/dev/alliance-plan.ts`); the default stays the test plan. It
starts a new game. The map then shows each alliance in one of 8 colours, a dot on its leader and stripes on forced members (none exist in a
real game yet); the panel shows a country's alliance and what it paid and got back this turn, and a list under the map all alliances. The
colours are only for display and are chosen in `src/page/view.ts`. On a phone, dots cover small countries in Europe until the map is zoomed in.

## The same game as the tests

The build plays 20 turns in Node and stores a fingerprint of every turn (countries, prices, relations, everything but the log entries). The page
compares its own and shows "same" or "different". Chromium matches on all 20 turns, with the plan and without orders.

At first no turn matched: Chromium and Node calculate sines and cosines differently in the last digit, so 18 distances differed.
Distances are now rounded to a millionth of a km (`src/maps/distance.ts`; owner, 22 December 2026). All known values stayed the same
(turn 20: 8,916 / 313 / 8,897 million), but 10 of the 8,584 made-up trades in `tests/deals.test.ts` changed, all in one market, so
that fingerprint was recorded again. Safari and Firefox are not tested.

## Measured (Chromium in the development container)

| What | Result |
|---|---|
| Download | 188 KB compressed, 58 files |
| Ready to play | 0.24 s from a local server; 2.2 s when every file waits 150 ms |
| A turn with the plan | 0.39 s on average over 100 turns, 0.67 s at most |
| A turn on a processor 4× / 6× slower (simulated, first 8 turns) | about 1.8 s / 2.2 s |
| Memory of the page | 371 MB after 100 turns, of which 132 MB before the first turn |
| Memory of the game in Node, after 100 turns | about 44 MB with two turns of log, 1,390 MB with all of it |

A full game of 100 turns therefore takes about 40 seconds of calculation on a computer, and by this estimate 3 to 4 minutes on a slow phone.
No real phone was measured.

## For later phases

- **Phase 13 (AI):** its decisions come on top of these times; a slow phone already needs about 2 seconds a turn.
- **Phase 15 (interface):** the yearly report needs only the last turns of the log, but a history of older turns must be stored apart. Natural
  Earth draws disputed areas by who controls them (Crimea with Russia): decide this before the real map. The 58 small files could become one.
- **Every phase:** a new rule that reads log entries older than the turn before breaks the short log; `tests/planned-turn.test.ts` shows it.
