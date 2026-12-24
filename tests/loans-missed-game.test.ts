import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loanGame } from './loans-game.ts';

test('20 turns in which random borrowers lose their money: they pay what they have, and every loan follows its terms', () => {
  const used = loanGame('disasters', [8404, 314]);
  for (const [rule, least] of [['loanPayout', 40], ['loanInstalment', 200], ['loanMissed', 60], ['longRows', 15], ['absorbed', 15], ['partlyPaid', 20]] as const) assert.ok(used[rule] >= least, `${rule}: ${used[rule]}`);
});
