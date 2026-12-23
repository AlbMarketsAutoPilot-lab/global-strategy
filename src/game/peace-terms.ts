// The fixed terms of peace and tribute (Phase 12 step 4, sections 11 and 48; owner, 23 December 2026). Only calculations: calclog.ts uses
// them to check every tribute, peace.ts to pay it.
// - A tribute costs settings.war.peace.tributeShare of the payer's national income of this turn (budget.ts), rounded down.
// - A payer without the money pays what it has; what is missing is never asked for again, and the year does not count. A year without
//   any income counts as missed too, so nobody waits a tribute out. One full payment sets the count of missed years back to 0.
// - After breaksAfter missed years in a row the peace is over.
// - With several tributes the oldest is paid first.
import type { GameState, Peace } from './state.ts';
import type { Settings } from './settings.ts';
import type { CountryState } from './world-turn1.ts';
import { roundDown } from './ledger.ts';

export const tributeRule = 'tribute';
export const tributeReason = 'tribute';

/** The peace between these two that still holds, with or without tribute, or null. */
export const peaceBetween = (state: GameState, a: string, b: string): Peace | null => state.peaces[`${a}|${b}`] ?? state.peaces[`${b}|${a}`] ?? null;

/** The tributes a country pays, the oldest first. */
export const tributesOf = (state: GameState, payer: string): Peace[] => Object.values(state.peaces).filter((p) => p.tribute === 1 && p.first === payer);

export interface TributePayment {
  peace: Peace;
  due: number;
  paid: number;
  /** After this payment: full years still to pay, and years missed in a row; both 0 = the peace is over. */
  left: number;
  missed: number;
}

/** What a country pays this turn out of this much money. */
export function tributePlan(state: GameState, c: CountryState, money: number): TributePayment[] {
  const s: Settings = state.settings;
  const { tributeShare, breaksAfter } = s.war.peace;
  const due = roundDown(c.nationalIncome * tributeShare, s.roundingUnit.money);
  let has = money;
  return tributesOf(state, c.data.id).map((peace) => {
    const paid = Math.min(due, has);
    has -= paid;
    if (paid === due && due > 0) return { peace, due, paid, left: peace.left - 1, missed: 0 };
    const missed = peace.missed + 1;
    return missed >= breaksAfter ? { peace, due, paid, left: 0, missed: 0 } : { peace, due, paid, left: peace.left, missed };
  });
}

/** The money moves of these payments. */
export const tributeMoves = (plan: readonly TributePayment[]): { from: string; to: string; amount: number; reason: string }[] =>
  plan.filter((p) => p.paid > 0).map((p) => ({ from: `${p.peace.first}.money`, to: `${p.peace.second}.money`, amount: p.paid, reason: tributeReason }));
