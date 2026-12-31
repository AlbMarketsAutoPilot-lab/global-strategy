// What a vassalage is and what it costs (Phase 12 step 10, sections 20, 23, 25 and 26; owner, 25 December 2026). Only calculations: vassals.ts changes
// it, calclog.ts checks every fee, and war, trade and relations read it.
import { manned, totalPower } from './force-terms.ts';
import { roundDown } from './ledger.ts';
import type { GameState, Vassalage } from './state.ts';
import type { CountryState } from './world-turn1.ts';

export const feeRule = 'vassalFee';
export const feeReason = 'vassal fee';

export const vassalKey = (v: Pick<Vassalage, 'protector' | 'vassal'>): string => `${v.protector}|${v.vassal}`;

/** Every vassalage in force; proposals and those that are over are none. */
export const vassalages = (state: GameState): Vassalage[] => Object.values(state.vassals).filter((v) => v.status === 2);

/** The vassalage in which this country is the vassal, or null. */
export const vassalageOf = (state: GameState, vassal: string): Vassalage | null => vassalages(state).find((v) => v.vassal === vassal) ?? null;

/** The protector of a country, or null. */
export const protectorOf = (state: GameState, vassal: string): string | null => vassalageOf(state, vassal)?.protector ?? null;

/** The vassals of a country, the oldest first. */
export const vassalsOf = (state: GameState, protector: string): string[] => vassalages(state).filter((v) => v.protector === protector).map((v) => v.vassal);

/** The vassalage between these two, whichever is the protector, or null. */
export const vassalageBetween = (state: GameState, a: string, b: string): Vassalage | null => vassalages(state).find((v) => (v.protector === a && v.vassal === b) || (v.protector === b && v.vassal === a)) ?? null;

/** Whether this buyer is the protector of this seller: it buys the surplus first, at half price and without transport (step 11, trade.ts). */
export const hasFirstRight = (state: GameState, buyer: string, seller: string): boolean => state.vassals[`${buyer}|${seller}`]?.status === 2;

/** The share of the world price that a buyer pays a seller, deals at an own price apart. */
export function priceShareOf(state: GameState, buyer: string, seller: string): number {
  const { surplusPrice } = state.settings.vassals;
  if (!(surplusPrice > 0 && surplusPrice <= 1)) throw new Error(`vassals.surplusPrice must be above 0 and at most 1: ${surplusPrice}`);
  return hasFirstRight(state, buyer, seller) ? surplusPrice : 1;
}

/** Whether their vassalage ended so short ago that one full turn has not passed yet: neither can attack the other. */
export const restsAfter = (state: GameState, a: string, b: string): boolean =>
  [`${a}|${b}`, `${b}|${a}`].some((k) => { const v = state.vassals[k]; return v !== undefined && v.endedTurn > 0 && state.turn <= v.endedTurn + state.settings.vassals.restTurns; });

/** The military strength that counts for protection: all units that have their soldiers. */
export const strengthOf = (state: GameState, c: CountryState): number => totalPower(manned(c, c.forces, state.settings));

/** What a vassal owes its protector this turn, and what it pays: all of it, or nothing when its money is not enough. Then the protection ends. */
export function feePlan(state: GameState, c: CountryState): { v: Vassalage; due: number; paid: number } | null {
  const v = vassalageOf(state, c.data.id);
  if (v === null) return null;
  const { fee } = state.settings.vassals;
  const due = roundDown(c.nationalIncome * fee, state.settings.roundingUnit.money);
  return { v, due, paid: c.money >= due ? due : 0 };
}

export const feeMoves = (plan: NonNullable<ReturnType<typeof feePlan>>): { from: string; to: string; amount: number; reason: string }[] =>
  plan.paid > 0 ? [{ from: `${plan.v.vassal}.money`, to: `${plan.v.protector}.money`, amount: plan.paid, reason: feeReason }] : [];
