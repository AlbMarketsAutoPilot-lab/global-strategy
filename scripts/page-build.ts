// Builds the test page into dist/ (Phase 8b): JavaScript for the browser, made by the TypeScript compiler, and the
// fingerprints of the first 20 turns, played here by Node, with which the page checks that it plays the same game.
//   npm run build:page
import { execFileSync } from 'node:child_process';
import { copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fingerprint } from '../src/dev/fingerprint.ts';
import { playedGame, testSeed, turnsToKeep } from '../src/dev/planned-turn.ts';
import type { KnownFingerprints } from '../src/page/messages.ts';

const TURNS = 20;
const root = fileURLToPath(new URL('..', import.meta.url));
const dist = `${root}dist/`;

rmSync(dist, { recursive: true, force: true });
execFileSync(process.execPath, [`${root}node_modules/typescript/bin/tsc`, '-p', `${root}tsconfig.page.json`], { stdio: 'inherit' });

copyFileSync(`${root}src/page/index.html`, `${dist}index.html`);

function played(withPlan: boolean, withAlliances = false): string[] {
  const game = playedGame(testSeed, withPlan, turnsToKeep, withAlliances);
  const list: string[] = [];
  for (let i = 0; i < TURNS; i++) {
    game.play();
    list.push(fingerprint(game.state));
  }
  return list;
}
const known: KnownFingerprints = { withPlan: played(true), withAlliances: played(true, true), withoutOrders: played(false) };
writeFileSync(`${dist}fingerprints.json`, JSON.stringify(known));
console.log(`dist/ is ready; turn ${TURNS}: ${known.withPlan[TURNS - 1]} with the plan, ${known.withAlliances[TURNS - 1]} with alliances, ${known.withoutOrders[TURNS - 1]} without orders`);
