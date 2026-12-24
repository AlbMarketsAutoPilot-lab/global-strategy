// What a loan costs and how it moves (Phase 10 step 1, sections 35 and 35.4; owner, 23 December 2026). Only calculations: calclog.ts
// uses them to check every loan payment, loans.ts to make it.
// - Every year costs settings.loans.rate of what is still owed, rounded down.
// - The instalment is the same every year: amount × rate × g ÷ (g − 1), with g = (1 + rate) multiplied by itself settings.loans.turns
//   times, rounded up (exactly, unlike roundUp in use.ts, which lets go of small parts of large amounts: that would leave a rest
//   after the last turn). Repeated multiplication and not **, so a browser and Node always agree.
// - A payment is the instalment, or all that is still owed with this year's interest if that is less: so the last one settles the rest.
// - A borrower without the money for the full payment pays everything it has (owner, 23 December 2026). What it does not pay stays owed:
//   unpaid interest joins the debt and costs interest too. A later payment covers interest first. Not in the concept: the instalment
//   stays the same, so the loan runs longer; it is never less than the year's interest.
// A loan goes on when its borrower or lender is conquered (Phase 12 step 7, section 35.3; conquest-terms.ts): the new owner of the country
// takes its place, so a conqueror can have several debts. The key "<lender>|<borrower>" stays: it names the two that made the loan.
import type { GameState, Loan } from './state.ts';
import type { Settings } from './settings.ts';
import { roundDown } from './ledger.ts';

/** The reasons of the money moves. Interest is income of the lender (budget.ts); a loan and what is repaid are not. */
export const loanReason = 'loan';
export const interestReason = 'loan interest';
export const repaidReason = 'loan repaid';
export const unpaidInterestReason = 'loan interest not paid';

export const loanKey = (lenderId: string, borrowerId: string): string => `${lenderId}|${borrowerId}`;
/** The key of a loan in state.loans. */
export function keyOf(state: GameState, l: Loan): string {
  for (const [key, x] of Object.entries(state.loans)) if (x === l) return key;
  throw new Error(`No such loan: ${l.lender} to ${l.borrower}`);
}
/** The value address of a loan: its status; .owed, .interest and .missed below it. */
export const loanAddress = (state: GameState, l: Loan): string => `world.loans.${keyOf(state, l)}`;

/** The loans this country has to repay, agreed or paid out, the oldest first. More than one only after a conquest (section 35.3). */
export const loansOf = (state: GameState, borrowerId: string): Loan[] => Object.values(state.loans).filter((l) => l.borrower === borrowerId && l.status >= 2).sort((a, b) => a.offeredTurn - b.offeredTurn);

/** The oldest of them, or null. */
export const openLoanOf = (state: GameState, borrowerId: string): Loan | null => loansOf(state, borrowerId)[0] ?? null;

/** One year's interest on what is still owed. */
export const interestOf = (owed: number, s: Settings): number => roundDown(owed * s.loans.rate, s.roundingUnit.money);

/** The yearly instalment of a loan of this amount. */
export function instalmentOf(amount: number, s: Settings): number {
  const { rate, turns } = s.loans;
  let growth = 1;
  for (let i = 0; i < turns; i++) growth *= 1 + rate;
  const exact = (amount * rate * growth) / (growth - 1);
  const down = roundDown(exact, s.roundingUnit.money);
  return exact - down <= 4 * Number.EPSILON * exact ? down : down + s.roundingUnit.money;
}

/** One payment. due = the full payment of this year; accrued = this year's interest; interest and repaid = what is paid, on interest (of
 *  earlier years too) and on the loan itself. */
export interface Payment { due: number; accrued: number; interest: number; repaid: number }

/** This year's payment on a running loan by a borrower with this much money. */
export function paymentOf(l: Loan, s: Settings, money: number): Payment {
  const accrued = interestOf(l.owed, s);
  const due = Math.min(Math.max(instalmentOf(l.amount, s), accrued), l.owed + accrued);
  const paid = Math.min(due, money);
  const interest = Math.min(paid, l.interest + accrued);
  return { due, accrued, interest, repaid: paid - interest };
}

/** An early repayment of this amount: no new interest, but what is unpaid comes first. */
export function earlyPayment(l: Loan, amount: number): Payment {
  const interest = Math.min(amount, l.interest);
  return { due: amount, accrued: 0, interest, repaid: amount - interest };
}

export interface LoanMove { from: string; to: string; amount: number; reason: string }

/** The moves that pay out a loan: the money, and the debt it makes. */
export function payoutMoves(l: Loan): LoanMove[] {
  return [{ from: `${l.lender}.money`, to: `${l.borrower}.money`, amount: l.amount, reason: loanReason },
    { from: 'outside.credit.debt', to: `${l.borrower}.debt`, amount: l.amount, reason: loanReason }];
}

/** The moves of a payment: the money, and what it changes in the debt (this year's interest is added, everything paid comes off). */
export function repayMoves(l: Loan, p: Payment): LoanMove[] {
  const less = p.interest + p.repaid - p.accrued;
  return [{ from: `${l.borrower}.money`, to: `${l.lender}.money`, amount: p.interest, reason: interestReason },
    { from: `${l.borrower}.money`, to: `${l.lender}.money`, amount: p.repaid, reason: repaidReason },
    { from: `${l.borrower}.debt`, to: 'outside.credit.debt', amount: less, reason: repaidReason },
    { from: 'outside.credit.debt', to: `${l.borrower}.debt`, amount: -less, reason: unpaidInterestReason }].filter((m) => m.amount > 0);
}
