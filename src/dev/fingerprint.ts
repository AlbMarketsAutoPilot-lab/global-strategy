// A short number for a whole game position, to check that a browser plays exactly the same game as Node (Phase 8b).

import type { GameState } from '../game/state.ts';

/** Everything of the game except the entries of its two logs; numbers are written in full, so the smallest difference shows. */
export const position = (g: GameState): string =>
  JSON.stringify({ ...g, ledger: [g.ledger.nextId, g.ledger.outside], calcLog: g.calcLog.nextId });

/** 16 letters and digits made from the position; two different positions practically never give the same. */
export function fingerprint(g: GameState): string {
  const text = position(g);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  const hex = (n: number): string => (n >>> 0).toString(16).padStart(8, '0');
  return hex(a) + hex(b);
}
