import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loanGame } from './loans-game.ts';

test('20 turns with random loans, with the test alliances: two games are the same, and every loan follows its terms', () => {
  const used = loanGame(true);
  for (const [rule, least] of [['loanPayout', 40], ['loanInstalment', 200], ['loanRepayment', 5], ['loanAnswer', 50], ['loanOrder', 50], ['loanLapse', 5], ['fromAlliances', 5], ['interestShared', 10]] as const) assert.ok(used[rule] >= least, `${rule}: ${used[rule]}`);
});
