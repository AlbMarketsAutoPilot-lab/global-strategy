import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loanGame } from './loans-game.ts';

test('20 turns with alliances, random loans and random defaults: two games are the same, every default and every withheld payment follows the rules', () => {
  const used = loanGame(true, 'defaults');
  for (const [what, least] of [['loanDefault', 25], ['freeOwesFree', 10], ['freeOwesAlliance', 3], ['freeOwesMember', 1], ['memberDefaults', 2], ['leaderDefaults', 1],
    ['loanWithheldToCountry', 20], ['loanWithheldToAlliance', 5], ['loanRepaymentToCountry', 2], ['defaultsPaid', 15], ['payoutsChecked', 40]] as const) assert.ok(used[what] >= least, `${what}: ${used[what]}`);
});
