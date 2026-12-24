import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loanGame } from './loans-game.ts';

test('20 turns with random loans: two games are the same, and every loan follows its terms', () => {
  const used = loanGame(true, [8503, 319]);
  assert.equal(used.loanMissed, undefined);
  for (const [rule, least] of [['loanPayout', 40], ['loanInstalment', 200], ['loanRepayment', 5], ['loanAnswer', 50], ['loanOrder', 50], ['loanLapse', 5]] as const) assert.ok(used[rule] >= least, `${rule}: ${used[rule]}`);
});
